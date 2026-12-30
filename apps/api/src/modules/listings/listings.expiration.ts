import { ListingStatus as PrismaListingStatus } from "@prisma/client";
import { NotificationType } from "@repo/shared";
import { prisma } from "../../config/prisma.js";
import { invalidatePublicDealersCache } from "../dealers/dealers.service.js";
import {
  createNotificationInTx,
  publishCreatedNotification,
} from "../notifications/index.js";

const DEFAULT_SWEEP_INTERVAL_MS = 60_000;

let schedulerTimer: NodeJS.Timeout | null = null;
let globalSweepInFlight: Promise<{
  expiredBoosts: number;
  expiredListings: number;
}> | null = null;

async function runExpirationSweep(options?: {
  sellerId?: string;
  listingId?: string;
}): Promise<{ expiredBoosts: number; expiredListings: number }> {
  const now = new Date();
  let expiredBoosts = 0;
  let expiredListings = 0;

  const scopeFilter = {
    ...(options?.sellerId ? { sellerId: options.sellerId } : {}),
    ...(options?.listingId ? { id: options.listingId } : {}),
  };

  // Step A: Expire 7-day Featured Boosts whose featuredUntil has elapsed
  const boostsToExpire = await prisma.listing.findMany({
    where: {
      ...scopeFilter,
      isFeatured: true,
      featuredUntil: { lte: now },
    },
    select: {
      id: true,
      sellerId: true,
      title: true,
      slug: true,
      status: true,
      expiresAt: true,
    },
  });

  for (const row of boostsToExpire) {
    const isStillLive =
      row.status === PrismaListingStatus.PUBLISHED &&
      (!row.expiresAt || row.expiresAt.getTime() > now.getTime());

    const notification = await prisma.$transaction(async (tx) => {
      const updated = await tx.listing.updateMany({
        where: {
          id: row.id,
          isFeatured: true,
          featuredUntil: { lte: now },
        },
        data: {
          isFeatured: false,
          featuredUntil: null,
        },
      });

      if (updated.count !== 1) {
        return null;
      }

      expiredBoosts += 1;

      if (!isStillLive) {
        return null;
      }

      return createNotificationInTx(tx, {
        userId: row.sellerId,
        type: NotificationType.LISTING_BOOST_EXPIRED,
        title: "Featured Boost ended",
        message: `Your 7-day Featured Boost for "${row.title}" has ended. Your advert is still live and you can boost it again anytime.`,
        actionUrl: "/dashboard?tab=listings",
        metadata: {
          listingId: row.id,
          listingSlug: row.slug,
          listingTitle: row.title,
        },
      });
    });

    if (notification) {
      void publishCreatedNotification(row.sellerId, notification);
    }
  }

  // Step B: Expire published listings whose expiresAt has elapsed
  const listingsToExpire = await prisma.listing.findMany({
    where: {
      ...scopeFilter,
      status: PrismaListingStatus.PUBLISHED,
      expiresAt: { lte: now },
    },
    select: {
      id: true,
      sellerId: true,
      title: true,
      slug: true,
    },
  });

  for (const row of listingsToExpire) {
    const notification = await prisma.$transaction(async (tx) => {
      const updated = await tx.listing.updateMany({
        where: {
          id: row.id,
          status: PrismaListingStatus.PUBLISHED,
          expiresAt: { lte: now },
        },
        data: {
          status: PrismaListingStatus.EXPIRED,
          isFeatured: false,
          featuredUntil: null,
          pendingFeaturedBoost: false,
        },
      });

      if (updated.count !== 1) {
        return null;
      }

      expiredListings += 1;

      return createNotificationInTx(tx, {
        userId: row.sellerId,
        type: NotificationType.LISTING_EXPIRED,
        title: "Advert expired",
        message: `Your advert "${row.title}" has expired and been removed from the marketplace. Use Refresh Advert in your dashboard to publish it again.`,
        actionUrl: "/dashboard?tab=listings",
        metadata: {
          listingId: row.id,
          listingSlug: row.slug,
          listingTitle: row.title,
        },
      });
    });

    if (notification) {
      void publishCreatedNotification(row.sellerId, notification);
    }
  }

  if (expiredListings > 0) {
    await invalidatePublicDealersCache();
  }

  return { expiredBoosts, expiredListings };
}

export async function syncExpiredBoostsAndListings(options?: {
  sellerId?: string;
  listingId?: string;
}): Promise<{ expiredBoosts: number; expiredListings: number }> {
  const isScoped = Boolean(options?.sellerId || options?.listingId);
  if (isScoped) {
    return runExpirationSweep(options);
  }

  if (!globalSweepInFlight) {
    globalSweepInFlight = runExpirationSweep().finally(() => {
      globalSweepInFlight = null;
    });
  }

  return globalSweepInFlight;
}

export function startListingExpirationScheduler(
  intervalMs = DEFAULT_SWEEP_INTERVAL_MS,
): void {
  if (schedulerTimer) {
    return;
  }

  void syncExpiredBoostsAndListings().catch((error: unknown) => {
    console.error("[listings-expiration] Initial sweep failed:", error);
  });

  schedulerTimer = setInterval(() => {
    void syncExpiredBoostsAndListings()
      .then((result) => {
        if (result.expiredBoosts > 0 || result.expiredListings > 0) {
          console.log("[listings-expiration] Sweep completed:", result);
        }
      })
      .catch((error: unknown) => {
        console.error("[listings-expiration] Scheduled sweep failed:", error);
      });
  }, intervalMs);
}

export function stopListingExpirationScheduler(): void {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
}
