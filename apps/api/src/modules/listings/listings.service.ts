import {
  ListingStatus as PrismaListingStatus,
  Prisma,
} from "@prisma/client";
import {
  NotificationType,
  UserRole,
  type CancelSubmissionResponseDto,
  type CreateListingInput,
  type ListingDto,
  type ListingFilterInput,
  type ListingImageDto,
  type PaginatedListingsResponse,
  type UpdateListingInput,
} from "@repo/shared";
import {
  destroyCloudinaryImage,
  uploadListingImageBuffer,
} from "../../config/cloudinary.js";
import { prisma } from "../../config/prisma.js";
import { redis } from "../../config/redis.js";
import { AppError } from "../../middlewares/error-handler.js";
import {
  createNotificationInTx,
  publishCreatedNotification,
} from "../notifications/index.js";
import { triggerListingEmbeddingSync } from "../ai/ai.embeddings.js";
import { invalidatePublicDealersCache } from "../dealers/dealers.service.js";
import {
  refundPaymentById,
  resolvePublishFeeEligibility,
} from "../payments/payments.service.js";
import { syncExpiredBoostsAndListings } from "./listings.expiration.js";
import {
  computeFeaturedBoostScore,
  isActivelyFeatured,
  rankFeaturedListings,
} from "./listings.featured.js";
import {
  generateUniqueListingSlug,
  listingInclude,
  syncListingEmbeddingInTx,
  toListingDto,
  toListingImageDto,
} from "./listings.utils.js";

const FEATURED_SEARCH_POOL_LIMIT = 250;
const SPOTLIGHT_POOL_LIMIT = 50;
const SPOTLIGHT_ITEMS_LIMIT = 3;
const SIMILAR_CANDIDATES_LIMIT = 36;

function buildActiveFeaturedWhere(now: Date): Prisma.ListingWhereInput {
  return {
    isFeatured: true,
    OR: [{ featuredUntil: null }, { featuredUntil: { gt: now } }],
  };
}

function buildNonFeaturedWhere(now: Date): Prisma.ListingWhereInput {
  return {
    OR: [{ isFeatured: false }, { featuredUntil: { lte: now } }],
  };
}

interface ActorContext {
  id: string;
  role: UserRole;
}

async function validateCatalogHierarchy(
  brandId: string,
  modelId: string,
  trimId: string | null | undefined,
): Promise<{ brandName: string; modelName: string }> {
  const brand = await prisma.brand.findUnique({
    where: { id: brandId },
    select: { id: true, name: true },
  });

  if (!brand) {
    throw new AppError("Selected brand does not exist", 400, "INVALID_BRAND");
  }

  const model = await prisma.model.findUnique({
    where: { id: modelId },
    select: { id: true, brandId: true, name: true },
  });

  if (!model || model.brandId !== brand.id) {
    throw new AppError(
      "Selected model does not belong to the chosen brand",
      400,
      "INVALID_MODEL",
    );
  }

  if (trimId) {
    const trim = await prisma.trim.findUnique({
      where: { id: trimId },
      select: { id: true, modelId: true },
    });

    if (!trim || trim.modelId !== model.id) {
      throw new AppError(
        "Selected trim does not belong to the chosen model",
        400,
        "INVALID_TRIM",
      );
    }
  }

  return { brandName: brand.name, modelName: model.name };
}

export async function searchListings(
  filters: ListingFilterInput,
): Promise<PaginatedListingsResponse> {
  const now = new Date();
  const where: Prisma.ListingWhereInput = {
    status: PrismaListingStatus.PUBLISHED,
    seller: { isActive: true },
    AND: [
      {
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
    ],
  };

  if (filters.q) {
    where.OR = [
      { title: { contains: filters.q, mode: "insensitive" } },
      { description: { contains: filters.q, mode: "insensitive" } },
      { city: { contains: filters.q, mode: "insensitive" } },
      { district: { contains: filters.q, mode: "insensitive" } },
      { brand: { name: { contains: filters.q, mode: "insensitive" } } },
      { model: { name: { contains: filters.q, mode: "insensitive" } } },
    ];
  }

  if (filters.brandId) {
    where.brandId = filters.brandId;
  }

  if (filters.modelId) {
    where.modelId = filters.modelId;
  }

  if (filters.trimId) {
    where.trimId = filters.trimId;
  }

  if (filters.minPrice !== undefined || filters.maxPrice !== undefined) {
    where.price = {
      ...(filters.minPrice !== undefined
        ? { gte: new Prisma.Decimal(filters.minPrice) }
        : {}),
      ...(filters.maxPrice !== undefined
        ? { lte: new Prisma.Decimal(filters.maxPrice) }
        : {}),
    };
  }

  if (filters.minYear !== undefined || filters.maxYear !== undefined) {
    where.year = {
      ...(filters.minYear !== undefined ? { gte: filters.minYear } : {}),
      ...(filters.maxYear !== undefined ? { lte: filters.maxYear } : {}),
    };
  }

  if (filters.maxMileage !== undefined) {
    where.mileage = { lte: filters.maxMileage };
  }

  if (filters.fuelType) {
    where.fuelType = filters.fuelType;
  }

  if (filters.transmission) {
    where.transmission = filters.transmission;
  }

  if (filters.bodyType) {
    where.bodyType = filters.bodyType;
  }

  if (filters.city) {
    where.city = { contains: filters.city, mode: "insensitive" };
  }

  if (filters.verifiedDealersOnly || filters.dealerSlug) {
    where.seller = {
      isActive: true,
      dealerProfile: {
        is: {
          ...(filters.verifiedDealersOnly ? { isVerified: true } : {}),
          ...(filters.dealerSlug ? { slug: filters.dealerSlug } : {}),
        },
      },
    };
  }

  const page = filters.page;
  const limit = filters.limit;
  const skip = (page - 1) * limit;
  const nowMs = now.getTime();
  const baseAndConditions = Array.isArray(where.AND)
    ? where.AND
    : where.AND
      ? [where.AND]
      : [];

  if (filters.sort === "featured") {
    const featuredWhere: Prisma.ListingWhereInput = {
      ...where,
      AND: [...baseAndConditions, buildActiveFeaturedWhere(now)],
    };
    const organicWhere: Prisma.ListingWhereInput = {
      ...where,
      AND: [...baseAndConditions, buildNonFeaturedWhere(now)],
    };

    const [featuredRows, organicCount] = await Promise.all([
      prisma.listing.findMany({
        where: featuredWhere,
        include: listingInclude,
        orderBy: [{ createdAt: "desc" }],
        take: FEATURED_SEARCH_POOL_LIMIT,
      }),
      prisma.listing.count({ where: organicWhere }),
    ]);

    const rankedFeatured = rankFeaturedListings(featuredRows, nowMs);
    const featuredSlice = rankedFeatured.slice(skip, skip + limit);
    const remainingSlots = limit - featuredSlice.length;

    const organicSlice =
      remainingSlots > 0
        ? await prisma.listing.findMany({
            where: organicWhere,
            include: listingInclude,
            orderBy: [{ createdAt: "desc" }],
            skip: Math.max(0, skip - rankedFeatured.length),
            take: remainingSlots,
          })
        : [];

    const total = rankedFeatured.length + organicCount;

    return {
      items: [...featuredSlice, ...organicSlice].map(toListingDto),
      spotlight: [],
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  let orderBy: Prisma.ListingOrderByWithRelationInput[];
  switch (filters.sort) {
    case "price_asc":
      orderBy = [{ price: "asc" }, { createdAt: "desc" }];
      break;
    case "price_desc":
      orderBy = [{ price: "desc" }, { createdAt: "desc" }];
      break;
    case "newest":
    default:
      orderBy = [{ createdAt: "desc" }];
      break;
  }

  const spotlightWhere: Prisma.ListingWhereInput = {
    ...where,
    AND: [...baseAndConditions, buildActiveFeaturedWhere(now)],
  };

  const [rows, total, spotlightPool] = await Promise.all([
    prisma.listing.findMany({
      where,
      include: listingInclude,
      orderBy,
      skip,
      take: limit,
    }),
    prisma.listing.count({ where }),
    page === 1
      ? prisma.listing.findMany({
          where: spotlightWhere,
          include: listingInclude,
          orderBy: [{ createdAt: "desc" }],
          take: SPOTLIGHT_POOL_LIMIT,
        })
      : Promise.resolve([]),
  ]);

  const spotlight =
    page === 1
      ? rankFeaturedListings(spotlightPool, nowMs)
          .slice(0, SPOTLIGHT_ITEMS_LIMIT)
          .map(toListingDto)
      : [];

  return {
    items: rows.map(toListingDto),
    spotlight,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function getSimilarListingsBySlug(
  slug: string,
  limit = 4,
): Promise<ListingDto[]> {
  const safeLimit = Math.max(1, Math.min(8, Math.round(limit)));
  const target = await prisma.listing.findUnique({
    where: { slug },
    select: {
      id: true,
      brandId: true,
      modelId: true,
      bodyType: true,
      fuelType: true,
      price: true,
      city: true,
      status: true,
      expiresAt: true,
      seller: {
        select: { isActive: true },
      },
    },
  });

  const now = new Date();
  if (
    !target ||
    target.status !== PrismaListingStatus.PUBLISHED ||
    !target.seller.isActive ||
    (target.expiresAt !== null && target.expiresAt <= now)
  ) {
    throw new AppError("Listing not found", 404, "LISTING_NOT_FOUND");
  }

  const nowMs = now.getTime();
  const targetPrice = Number(target.price);
  const minPrice = new Prisma.Decimal(Math.max(0, targetPrice * 0.65));
  const maxPrice = new Prisma.Decimal(targetPrice * 1.35);

  const candidates = await prisma.listing.findMany({
    where: {
      id: { not: target.id },
      status: PrismaListingStatus.PUBLISHED,
      seller: { isActive: true },
      AND: [
        {
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        },
        {
          OR: [
            { bodyType: target.bodyType },
            { brandId: target.brandId },
            { price: { gte: minPrice, lte: maxPrice } },
          ],
        },
      ],
    },
    include: listingInclude,
    orderBy: [{ isFeatured: "desc" }, { createdAt: "desc" }],
    take: SIMILAR_CANDIDATES_LIMIT,
  });

  const scored = candidates.map((candidate) => {
    const candidatePrice = Number(candidate.price);
    const priceGapRatio = Math.min(
      Math.abs(candidatePrice - targetPrice) / Math.max(targetPrice, 1),
      1,
    );

    let score = 1.5 * (1 - priceGapRatio);
    if (candidate.modelId === target.modelId) score += 3.0;
    if (candidate.brandId === target.brandId) score += 2.0;
    if (candidate.bodyType === target.bodyType) score += 1.8;
    if (candidate.fuelType === target.fuelType) score += 1.2;
    if (candidate.city.toLowerCase() === target.city.toLowerCase()) score += 0.8;

    if (isActivelyFeatured(candidate, nowMs)) {
      score += 2.5 + computeFeaturedBoostScore(candidate, nowMs);
    }

    return {
      candidate,
      score,
      createdAtMs: candidate.createdAt.getTime(),
    };
  });

  scored.sort((a, b) => {
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    if (b.createdAtMs !== a.createdAtMs) {
      return b.createdAtMs - a.createdAtMs;
    }
    return a.candidate.id.localeCompare(b.candidate.id);
  });

  return scored.slice(0, safeLimit).map((entry) => toListingDto(entry.candidate));
}

const VIEW_DEDUPE_TTL_SECONDS = 900;

async function shouldIncrementListingView(
  listingId: string,
  viewer?: ActorContext,
  viewerIp?: string,
): Promise<boolean> {
  const viewerKey = viewer ? `u:${viewer.id}` : `ip:${viewerIp || "anon"}`;
  const redisKey = `listing:view:${listingId}:${viewerKey}`;

  if (redis.status !== "ready") {
    return true;
  }

  try {
    const result = await redis.set(
      redisKey,
      "1",
      "EX",
      VIEW_DEDUPE_TTL_SECONDS,
      "NX",
    );
    return result === "OK";
  } catch {
    return true;
  }
}

export async function getListingBySlug(
  slug: string,
  viewer?: ActorContext,
  viewerIp?: string,
): Promise<ListingDto> {
  let listing = await prisma.listing.findUnique({
    where: { slug },
    include: listingInclude,
  });

  if (!listing) {
    throw new AppError("Listing not found", 404, "LISTING_NOT_FOUND");
  }

  if (!listing.seller.isActive && viewer?.role !== UserRole.ADMIN) {
    throw new AppError(
      "This listing is unavailable because the seller's account has been suspended.",
      410,
      "SELLER_SUSPENDED",
    );
  }

  const now = Date.now();
  const hasExpiredListing =
    listing.status === PrismaListingStatus.PUBLISHED &&
    listing.expiresAt !== null &&
    listing.expiresAt.getTime() <= now;
  const hasExpiredBoost =
    listing.isFeatured &&
    listing.featuredUntil !== null &&
    listing.featuredUntil.getTime() <= now;

  if (hasExpiredListing || hasExpiredBoost) {
    await syncExpiredBoostsAndListings({ listingId: listing.id });
    listing = await prisma.listing.findUnique({
      where: { id: listing.id },
      include: listingInclude,
    });
    if (!listing) {
      throw new AppError("Listing not found", 404, "LISTING_NOT_FOUND");
    }
  }

  const isPublished = listing.status === PrismaListingStatus.PUBLISHED;
  const canPreviewUnpublished = Boolean(
    viewer &&
      (viewer.id === listing.sellerId || viewer.role === UserRole.ADMIN),
  );

  if (!isPublished && !canPreviewUnpublished) {
    throw new AppError("Listing not found", 404, "LISTING_NOT_FOUND");
  }

  const isOwnerOrAdmin = Boolean(
    viewer &&
      (viewer.id === listing.sellerId || viewer.role === UserRole.ADMIN),
  );

  if (isPublished && listing.seller.isActive && !isOwnerOrAdmin) {
    const shouldIncrement = await shouldIncrementListingView(
      listing.id,
      viewer,
      viewerIp,
    );
    if (shouldIncrement) {
      void prisma.listing
        .update({
          where: { id: listing.id },
          data: { viewsCount: { increment: 1 } },
        })
        .catch(() => {
          // Non-blocking view counter increment
        });
    }
  }

  return toListingDto(listing);
}

export async function listMyListings(userId: string): Promise<ListingDto[]> {
  await syncExpiredBoostsAndListings({ sellerId: userId });

  const listings = await prisma.listing.findMany({
    where: { sellerId: userId },
    include: listingInclude,
    orderBy: [{ createdAt: "desc" }],
  });

  return listings.map(toListingDto);
}

export async function createListing(
  userId: string,
  actorRole: UserRole,
  input: CreateListingInput,
): Promise<ListingDto> {
  if (
    input.status === PrismaListingStatus.PENDING &&
    actorRole !== UserRole.ADMIN
  ) {
    throw new AppError(
      "Please upload at least one vehicle photo before submitting your advert.",
      400,
      "LISTING_IMAGES_REQUIRED",
    );
  }

  const { brandName, modelName } = await validateCatalogHierarchy(
    input.brandId,
    input.modelId,
    input.trimId,
  );

  const { listing: created, submittedNotification } =
    await prisma.$transaction(async (tx) => {
      const slug = await generateUniqueListingSlug(tx, {
        year: input.year,
        brandName,
        modelName,
        city: input.city,
      });

      const listing = await tx.listing.create({
        data: {
          sellerId: userId,
          brandId: input.brandId,
          modelId: input.modelId,
          trimId: input.trimId ?? null,
          title: input.title,
          slug,
          description: input.description,
          price: new Prisma.Decimal(input.price),
          currency: input.currency,
          year: input.year,
          mileage: input.mileage,
          fuelType: input.fuelType,
          transmission: input.transmission,
          bodyType: input.bodyType,
          color: input.color,
          city: input.city,
          district: input.district,
          features: input.features as Prisma.InputJsonObject,
          damageReport: input.damageReport as Prisma.InputJsonObject,
          status: input.status,
        },
        include: listingInclude,
      });

      await syncListingEmbeddingInTx(tx, listing, { clearVector: false });

      const notification =
        listing.status === PrismaListingStatus.PENDING
          ? await createNotificationInTx(tx, {
              userId,
              type: NotificationType.LISTING_SUBMITTED,
              title: "Listing submitted for review",
              message: `Your listing "${listing.title}" has been submitted and is awaiting moderator review.`,
              actionUrl: "/dashboard?tab=listings",
              metadata: {
                listingId: listing.id,
                listingSlug: listing.slug,
                listingTitle: listing.title,
              },
            })
          : null;

      return { listing, submittedNotification: notification };
    });

  if (submittedNotification) {
    void publishCreatedNotification(userId, submittedNotification);
  }

  triggerListingEmbeddingSync(created.id);
  await invalidatePublicDealersCache();

  return toListingDto(created);
}

export async function updateListing(
  listingId: string,
  actor: ActorContext,
  input: UpdateListingInput,
): Promise<ListingDto> {
  const existing = await prisma.listing.findUnique({
    where: { id: listingId },
    select: {
      id: true,
      sellerId: true,
      brandId: true,
      modelId: true,
      trimId: true,
      status: true,
      activeSubmissionPaymentId: true,
      _count: { select: { images: true } },
    },
  });

  if (!existing) {
    throw new AppError("Listing not found", 404, "LISTING_NOT_FOUND");
  }

  if (existing.sellerId !== actor.id && actor.role !== UserRole.ADMIN) {
    throw new AppError(
      "You do not have permission to update this listing",
      403,
      "FORBIDDEN",
    );
  }

  if (
    existing.status === PrismaListingStatus.PENDING &&
    actor.role !== UserRole.ADMIN
  ) {
    throw new AppError(
      "Pending listings under moderation cannot be edited. Cancel & Refund your submission first to make changes.",
      400,
      "LISTING_LOCKED_FOR_REVIEW",
    );
  }

  if (
    existing.status === PrismaListingStatus.SOLD &&
    actor.role !== UserRole.ADMIN
  ) {
    throw new AppError(
      "Sold listings cannot be edited.",
      400,
      "LISTING_ALREADY_SOLD",
    );
  }

  if (
    input.status === PrismaListingStatus.PENDING &&
    existing.status !== PrismaListingStatus.PENDING &&
    actor.role !== UserRole.ADMIN
  ) {
    if (existing._count.images < 1) {
      throw new AppError(
        "Please upload at least one vehicle photo before submitting your advert.",
        400,
        "LISTING_IMAGES_REQUIRED",
      );
    }
    const eligibility = await resolvePublishFeeEligibility(
      existing.sellerId,
      existing.id,
    );
    if (!eligibility.eligibleForFreePublish) {
      throw new AppError(
        "Please complete publishing checkout to submit this listing for review.",
        402,
        "PAYMENT_REQUIRED",
      );
    }
  }

  if (
    existing.status === PrismaListingStatus.PENDING &&
    input.status === PrismaListingStatus.DRAFT &&
    existing.activeSubmissionPaymentId
  ) {
    throw new AppError(
      "Use cancel submission to cancel a pending paid listing and receive a refund.",
      400,
      "USE_CANCEL_SUBMISSION",
    );
  }

  const nextBrandId = input.brandId ?? existing.brandId;
  const nextModelId = input.modelId ?? existing.modelId;
  const nextTrimId =
    input.trimId !== undefined
      ? input.trimId
      : input.modelId !== undefined && input.modelId !== existing.modelId
        ? null
        : existing.trimId;

  if (
    input.brandId !== undefined ||
    input.modelId !== undefined ||
    input.trimId !== undefined
  ) {
    await validateCatalogHierarchy(nextBrandId, nextModelId, nextTrimId);
  }

  const data: Prisma.ListingUpdateInput = {};

  if (input.brandId !== undefined) {
    data.brand = { connect: { id: input.brandId } };
  }
  if (input.modelId !== undefined) {
    data.model = { connect: { id: input.modelId } };
  }
  if (input.trimId !== undefined) {
    data.trim =
      input.trimId === null
        ? { disconnect: true }
        : { connect: { id: input.trimId } };
  } else if (input.modelId !== undefined && input.modelId !== existing.modelId) {
    data.trim = { disconnect: true };
  }
  if (input.title !== undefined) data.title = input.title;
  if (input.description !== undefined) data.description = input.description;
  if (input.price !== undefined) data.price = new Prisma.Decimal(input.price);
  if (input.currency !== undefined) data.currency = input.currency;
  if (input.year !== undefined) data.year = input.year;
  if (input.mileage !== undefined) data.mileage = input.mileage;
  if (input.fuelType !== undefined) data.fuelType = input.fuelType;
  if (input.transmission !== undefined) data.transmission = input.transmission;
  if (input.bodyType !== undefined) data.bodyType = input.bodyType;
  if (input.color !== undefined) data.color = input.color;
  if (input.city !== undefined) data.city = input.city;
  if (input.district !== undefined) data.district = input.district;
  if (input.features !== undefined) {
    data.features = input.features as Prisma.InputJsonObject;
  }
  if (input.damageReport !== undefined) {
    data.damageReport = input.damageReport as Prisma.InputJsonObject;
  }
  if (input.status !== undefined) {
    data.status = input.status;
    if (input.status === PrismaListingStatus.PENDING) {
      data.rejectionReason = null;
    }
  }

  const { listing: updated, submittedNotification } =
    await prisma.$transaction(async (tx) => {
      const listing = await tx.listing.update({
        where: { id: listingId },
        data,
        include: listingInclude,
      });

      await syncListingEmbeddingInTx(tx, listing, { clearVector: true });

      const notification =
        existing.status !== PrismaListingStatus.PENDING &&
        listing.status === PrismaListingStatus.PENDING
          ? await createNotificationInTx(tx, {
              userId: listing.sellerId,
              type: NotificationType.LISTING_SUBMITTED,
              title: "Listing submitted for review",
              message: `Your listing "${listing.title}" has been submitted and is awaiting moderator review.`,
              actionUrl: "/dashboard?tab=listings",
              metadata: {
                listingId: listing.id,
                listingSlug: listing.slug,
                listingTitle: listing.title,
              },
            })
          : null;

      return { listing, submittedNotification: notification };
    });

  if (submittedNotification) {
    void publishCreatedNotification(updated.sellerId, submittedNotification);
  }

  triggerListingEmbeddingSync(updated.id);
  await invalidatePublicDealersCache();

  return toListingDto(updated);
}

export async function cancelListingSubmission(
  listingId: string,
  actor: ActorContext,
): Promise<CancelSubmissionResponseDto> {
  const existing = await prisma.listing.findUnique({
    where: { id: listingId },
    select: {
      id: true,
      sellerId: true,
      title: true,
      slug: true,
      status: true,
      activeSubmissionPaymentId: true,
    },
  });

  if (!existing) {
    throw new AppError("Listing not found", 404, "LISTING_NOT_FOUND");
  }

  if (existing.sellerId !== actor.id && actor.role !== UserRole.ADMIN) {
    throw new AppError(
      "You do not have permission to cancel this listing submission",
      403,
      "FORBIDDEN",
    );
  }

  if (existing.status !== PrismaListingStatus.PENDING) {
    throw new AppError(
      "Only pending listings awaiting approval can be cancelled for a refund.",
      400,
      "INVALID_LISTING_STATUS",
    );
  }

  const refund = existing.activeSubmissionPaymentId
    ? await refundPaymentById(
        existing.activeSubmissionPaymentId,
        "user_cancelled",
      )
    : { refunded: false, amount: null, currency: null, refundId: null };

  const { listing: updated, notification } = await prisma.$transaction(
    async (tx) => {
      const listing = await tx.listing.update({
        where: { id: existing.id },
        data: {
          status: PrismaListingStatus.DRAFT,
          pendingFeaturedBoost: false,
          activeSubmissionPaymentId: null,
          isFeatured: false,
          featuredUntil: null,
        },
        include: listingInclude,
      });

      const refundNote =
        refund.refunded && refund.amount !== null
          ? ` Your payment of ₺${refund.amount.toLocaleString("tr-TR")} ${refund.currency ?? "TRY"} has been refunded automatically.`
          : "";

      const createdNotification = await createNotificationInTx(tx, {
        userId: existing.sellerId,
        type: NotificationType.LISTING_CANCELLED,
        title: refund.refunded
          ? "Submission cancelled & refunded"
          : "Submission cancelled",
        message: `Your pending submission for "${existing.title}" has been cancelled and returned to drafts.${refundNote}`,
        actionUrl: "/dashboard?tab=listings",
        metadata: {
          listingId: existing.id,
          listingSlug: existing.slug,
          listingTitle: existing.title,
          refunded: refund.refunded,
          ...(refund.amount !== null ? { refundedAmount: refund.amount } : {}),
          ...(refund.refundId ? { refundId: refund.refundId } : {}),
        },
      });

      return { listing, notification: createdNotification };
    },
  );

  void publishCreatedNotification(existing.sellerId, notification);
  await invalidatePublicDealersCache();

  return {
    listing: toListingDto(updated),
    refunded: refund.refunded,
    refundedAmount: refund.amount,
    currency: refund.currency,
  };
}

export async function deleteListing(
  listingId: string,
  actor: ActorContext,
): Promise<void> {
  const existing = await prisma.listing.findUnique({
    where: { id: listingId },
    select: {
      id: true,
      sellerId: true,
      title: true,
      status: true,
      activeSubmissionPaymentId: true,
      images: {
        select: { publicId: true },
      },
    },
  });

  if (!existing) {
    throw new AppError("Listing not found", 404, "LISTING_NOT_FOUND");
  }

  if (existing.sellerId !== actor.id && actor.role !== UserRole.ADMIN) {
    throw new AppError(
      "You do not have permission to delete this listing",
      403,
      "FORBIDDEN",
    );
  }

  const refund =
    existing.status === PrismaListingStatus.PENDING &&
    existing.activeSubmissionPaymentId
      ? await refundPaymentById(
          existing.activeSubmissionPaymentId,
          "user_deleted_pending",
        )
      : { refunded: false, amount: null, currency: null, refundId: null };

  await Promise.allSettled(
    existing.images.map((img) => destroyCloudinaryImage(img.publicId)),
  );

  const notification = await prisma.$transaction(async (tx) => {
    await tx.listing.delete({ where: { id: listingId } });

    if (!refund.refunded) {
      return null;
    }

    return createNotificationInTx(tx, {
      userId: existing.sellerId,
      type: NotificationType.LISTING_CANCELLED,
      title: "Pending listing deleted & refunded",
      message: `Your pending listing "${existing.title}" was deleted. Your payment of ₺${(refund.amount ?? 0).toLocaleString("tr-TR")} ${refund.currency ?? "TRY"} has been refunded automatically.`,
      actionUrl: "/dashboard?tab=billing",
      metadata: {
        listingId: existing.id,
        listingTitle: existing.title,
        refunded: true,
        ...(refund.amount !== null ? { refundedAmount: refund.amount } : {}),
        ...(refund.refundId ? { refundId: refund.refundId } : {}),
      },
    });
  });

  if (notification) {
    void publishCreatedNotification(existing.sellerId, notification);
  }
  await invalidatePublicDealersCache();
}

export async function uploadListingImages(
  listingId: string,
  userId: string,
  files: Express.Multer.File[],
): Promise<ListingImageDto[]> {
  const listing = await prisma.listing.findUnique({
    where: { id: listingId },
    select: {
      id: true,
      sellerId: true,
      images: {
        select: {
          id: true,
          displayOrder: true,
          isCover: true,
        },
        orderBy: { displayOrder: "asc" },
      },
    },
  });

  if (!listing) {
    throw new AppError("Listing not found", 404, "LISTING_NOT_FOUND");
  }

  if (listing.sellerId !== userId) {
    throw new AppError(
      "Only the listing owner can upload images",
      403,
      "FORBIDDEN",
    );
  }

  if (!files || files.length === 0) {
    throw new AppError(
      "Please attach at least one image file under the 'images' field",
      400,
      "NO_FILES_UPLOADED",
    );
  }

  const uploaded = await Promise.all(
    files.map((file) => uploadListingImageBuffer(file.buffer)),
  );

  const hasExistingCover = listing.images.some((img) => img.isCover);
  const startOrder =
    listing.images.length > 0
      ? Math.max(...listing.images.map((img) => img.displayOrder)) + 1
      : 0;

  const createdImages = await prisma.$transaction(
    uploaded.map((item, index) =>
      prisma.listingImage.create({
        data: {
          listingId: listing.id,
          url: item.secureUrl,
          publicId: item.publicId,
          displayOrder: startOrder + index,
          isCover: !hasExistingCover && index === 0,
        },
      }),
    ),
  );

  return createdImages.map(toListingImageDto);
}

export async function deleteListingImage(
  listingId: string,
  imageId: string,
  userId: string,
): Promise<void> {
  const listing = await prisma.listing.findUnique({
    where: { id: listingId },
    select: {
      id: true,
      sellerId: true,
      status: true,
      images: {
        orderBy: { displayOrder: "asc" },
      },
    },
  });

  if (!listing) {
    throw new AppError("Listing not found", 404, "LISTING_NOT_FOUND");
  }

  if (listing.sellerId !== userId) {
    throw new AppError(
      "Only the listing owner can delete images",
      403,
      "FORBIDDEN",
    );
  }

  const target = listing.images.find((img) => img.id === imageId);
  if (!target) {
    throw new AppError("Listing image not found", 404, "IMAGE_NOT_FOUND");
  }

  if (
    (listing.status === PrismaListingStatus.PUBLISHED ||
      listing.status === PrismaListingStatus.PENDING) &&
    listing.images.length <= 1
  ) {
    throw new AppError(
      "Published or pending listings must have at least one vehicle photo. Upload a replacement photo before removing the last one.",
      400,
      "LISTING_IMAGES_REQUIRED",
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.listingImage.delete({ where: { id: imageId } });

    if (target.isCover) {
      const nextImage = listing.images.find((img) => img.id !== imageId);
      if (nextImage) {
        await tx.listingImage.update({
          where: { id: nextImage.id },
          data: { isCover: true },
        });
      }
    }
  });

  await destroyCloudinaryImage(target.publicId);
}
