import {
  DealerVerificationStatus as PrismaDealerVerificationStatus,
  ListingStatus as PrismaListingStatus,
  PaymentStatus as PrismaPaymentStatus,
  PaymentType as PrismaPaymentType,
  Prisma,
  SubscriptionStatus as PrismaSubscriptionStatus,
  UserRole as PrismaUserRole,
} from "@prisma/client";
import {
  BOOST_DURATION_DAYS,
  BOOST_PRICE_TRY,
  DEALER_PRO_DEFAULT_PRICE_TRY,
  INDIVIDUAL_PRO_FREE_ACTIVE_LIMIT,
  INDIVIDUAL_PRO_PRICE_TRY,
  LISTING_DURATION_DAYS,
  LISTING_PUBLISH_PRICE_TRY,
  ListingStatus,
  NotificationType,
  PaymentStatus,
  PaymentType,
  SubscriptionStatus,
  UserRole,
  type BoostCheckoutInput,
  type CheckoutSessionDto,
  type PaymentDto,
  type PublishCheckoutInput,
  type PublishCheckoutResponseDto,
  type SubscriptionSummaryDto,
  type VerifyCheckoutSessionResponseDto,
} from "@repo/shared";
import type Stripe from "stripe";
import { env } from "../../config/env.js";
import { prisma } from "../../config/prisma.js";
import { getStripeClient, isStripeConfigured } from "../../config/stripe.js";
import { AppError } from "../../middlewares/error-handler.js";
import { syncExpiredBoostsAndListings } from "../listings/listings.expiration.js";
import {
  createNotificationInTx,
  publishCreatedNotification,
} from "../notifications/index.js";
import { syncSubscriptionLifecycle } from "./subscriptions.lifecycle.js";

const DAY_MS = 24 * 60 * 60 * 1000;

function extractPaymentIntentId(
  pi: string | Stripe.PaymentIntent | null | undefined,
): string | null {
  if (!pi) return null;
  if (typeof pi === "string") return pi;
  return pi.id ?? null;
}

function extractStripeSubscriptionId(
  sub: string | Stripe.Subscription | null | undefined,
): string | null {
  if (!sub) return null;
  if (typeof sub === "string") return sub;
  return sub.id ?? null;
}

function formatShortDate(date: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(date);
}

async function resolveStripeTryPriceId(
  priceId: string | undefined,
  stripe: Stripe,
): Promise<{ priceId: string; unitAmountTry: number } | null> {
  if (!priceId) return null;
  try {
    const price = await stripe.prices.retrieve(priceId);
    if (
      price.active &&
      price.currency.toLowerCase() === "try" &&
      typeof price.unit_amount === "number" &&
      price.unit_amount > 0
    ) {
      return {
        priceId: price.id,
        unitAmountTry: price.unit_amount / 100,
      };
    }
    console.warn(
      `[payments] Ignoring Stripe price ${priceId}: expected active TRY price, got active=${price.active} currency=${price.currency}`,
    );
    return null;
  } catch (error) {
    console.warn(
      `[payments] Failed to retrieve Stripe price ${priceId}, falling back to inline TRY price_data:`,
      error instanceof Error ? error.message : error,
    );
    return null;
  }
}

export async function turnOffSubscriptionAutoRenewal(
  userId: string,
): Promise<boolean> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      stripeSubscriptionId: true,
      subscriptionStatus: true,
      subscriptionCancelAtPeriodEnd: true,
    },
  });

  if (
    !user ||
    user.subscriptionStatus !== PrismaSubscriptionStatus.ACTIVE ||
    user.subscriptionCancelAtPeriodEnd
  ) {
    return false;
  }

  if (
    user.stripeSubscriptionId &&
    user.stripeSubscriptionId.startsWith("sub_") &&
    !user.stripeSubscriptionId.startsWith("sub_seed_") &&
    isStripeConfigured()
  ) {
    try {
      const stripe = getStripeClient();
      await stripe.subscriptions.update(user.stripeSubscriptionId, {
        cancel_at_period_end: true,
      });
    } catch {
      // Subscription may already be canceled in Stripe
    }
  }

  return true;
}

export interface PublishFeeEligibility {
  eligibleForFreePublish: boolean;
  plan: "INDIVIDUAL_PRO" | "DEALER_PRO" | "NONE";
  status: SubscriptionStatus;
  endsAt: Date | null;
  cancelAtPeriodEnd: boolean;
  freePublishQuota: number | null;
  activeListingsUsed: number;
}

export async function resolvePublishFeeEligibility(
  userId: string,
  excludeListingId?: string,
): Promise<PublishFeeEligibility> {
  await syncSubscriptionLifecycle({ userId });

  const [user, activeListingsUsed] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        role: true,
        subscriptionStatus: true,
        subscriptionEndsAt: true,
        subscriptionCancelAtPeriodEnd: true,
        dealerProfile: {
          select: {
            isVerified: true,
            verificationStatus: true,
            subscriptionStatus: true,
            subscriptionEndsAt: true,
          },
        },
      },
    }),
    prisma.listing.count({
      where: {
        sellerId: userId,
        status: {
          in: [PrismaListingStatus.PUBLISHED, PrismaListingStatus.PENDING],
        },
        ...(excludeListingId ? { id: { not: excludeListingId } } : {}),
      },
    }),
  ]);

  if (!user) {
    return {
      eligibleForFreePublish: false,
      plan: "NONE",
      status: SubscriptionStatus.NONE,
      endsAt: null,
      cancelAtPeriodEnd: false,
      freePublishQuota: null,
      activeListingsUsed,
    };
  }

  const effectiveStatus = (
    user.subscriptionStatus !== PrismaSubscriptionStatus.NONE
      ? user.subscriptionStatus
      : (user.dealerProfile?.subscriptionStatus ??
        PrismaSubscriptionStatus.NONE)
  ) as SubscriptionStatus;

  const effectiveEndsAt =
    user.subscriptionEndsAt ?? user.dealerProfile?.subscriptionEndsAt ?? null;

  const isActiveSub =
    effectiveStatus === SubscriptionStatus.ACTIVE &&
    (effectiveEndsAt === null || effectiveEndsAt.getTime() > Date.now());

  const isVerifiedDealer =
    user.role === PrismaUserRole.DEALER &&
    Boolean(user.dealerProfile?.isVerified) &&
    user.dealerProfile?.verificationStatus ===
      PrismaDealerVerificationStatus.VERIFIED;

  if (isActiveSub && isVerifiedDealer) {
    return {
      eligibleForFreePublish: true,
      plan: "DEALER_PRO",
      status: effectiveStatus,
      endsAt: effectiveEndsAt,
      cancelAtPeriodEnd: user.subscriptionCancelAtPeriodEnd,
      freePublishQuota: null,
      activeListingsUsed,
    };
  }

  if (isActiveSub && user.role === PrismaUserRole.INDIVIDUAL) {
    return {
      eligibleForFreePublish:
        activeListingsUsed < INDIVIDUAL_PRO_FREE_ACTIVE_LIMIT,
      plan: "INDIVIDUAL_PRO",
      status: effectiveStatus,
      endsAt: effectiveEndsAt,
      cancelAtPeriodEnd: user.subscriptionCancelAtPeriodEnd,
      freePublishQuota: INDIVIDUAL_PRO_FREE_ACTIVE_LIMIT,
      activeListingsUsed,
    };
  }

  return {
    eligibleForFreePublish: false,
    plan: "NONE",
    status: effectiveStatus,
    endsAt: effectiveEndsAt,
    cancelAtPeriodEnd: user.subscriptionCancelAtPeriodEnd,
    freePublishQuota:
      user.role === PrismaUserRole.INDIVIDUAL
        ? INDIVIDUAL_PRO_FREE_ACTIVE_LIMIT
        : null,
    activeListingsUsed,
  };
}

export async function hasActiveDealerPro(userId: string): Promise<boolean> {
  const eligibility = await resolvePublishFeeEligibility(userId);
  return eligibility.plan === "DEALER_PRO";
}

export async function getMySubscriptionSummary(
  userId: string,
): Promise<SubscriptionSummaryDto> {
  const [eligibility, user] = await Promise.all([
    resolvePublishFeeEligibility(userId),
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        role: true,
        dealerProfile: {
          select: { isVerified: true, verificationStatus: true },
        },
      },
    }),
  ]);

  const isDealer =
    user?.role === PrismaUserRole.DEALER &&
    Boolean(user.dealerProfile?.isVerified) &&
    user.dealerProfile?.verificationStatus ===
      PrismaDealerVerificationStatus.VERIFIED;

  return {
    plan: eligibility.plan,
    status: eligibility.status,
    endsAt: eligibility.endsAt ? eligibility.endsAt.toISOString() : null,
    cancelAtPeriodEnd: eligibility.cancelAtPeriodEnd,
    monthlyPriceTry: isDealer
      ? DEALER_PRO_DEFAULT_PRICE_TRY
      : INDIVIDUAL_PRO_PRICE_TRY,
    freePublishQuota: isDealer ? null : INDIVIDUAL_PRO_FREE_ACTIVE_LIMIT,
    activeListingsUsed: eligibility.activeListingsUsed,
    freePublishAvailable: eligibility.eligibleForFreePublish,
  };
}

export async function refundPaymentById(
  paymentId: string,
  triggerReason: string,
): Promise<{
  refunded: boolean;
  amount: number | null;
  currency: string | null;
  refundId: string | null;
}> {
  const payment = await prisma.payment.findUnique({
    where: { id: paymentId },
    select: {
      id: true,
      listingId: true,
      stripePaymentIntentId: true,
      stripePaymentIntentRef: true,
      stripeRefundId: true,
      amount: true,
      currency: true,
      status: true,
    },
  });

  if (
    !payment ||
    payment.status !== PrismaPaymentStatus.SUCCEEDED ||
    payment.stripeRefundId !== null
  ) {
    return { refunded: false, amount: null, currency: null, refundId: null };
  }

  let paymentIntentId = payment.stripePaymentIntentRef;
  let refundId: string | null = null;

  if (
    !paymentIntentId &&
    payment.stripePaymentIntentId.startsWith("cs_") &&
    isStripeConfigured()
  ) {
    try {
      const stripe = getStripeClient();
      const session = await stripe.checkout.sessions.retrieve(
        payment.stripePaymentIntentId,
      );
      paymentIntentId = extractPaymentIntentId(session.payment_intent);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Unable to retrieve Stripe session for refund";
      throw new AppError(
        `Failed to prepare Stripe refund: ${message}`,
        502,
        "STRIPE_REFUND_FAILED",
      );
    }
  }

  if (
    paymentIntentId &&
    paymentIntentId.startsWith("pi_") &&
    !paymentIntentId.startsWith("pi_seed_") &&
    isStripeConfigured()
  ) {
    try {
      const stripe = getStripeClient();
      const refund = await stripe.refunds.create({
        payment_intent: paymentIntentId,
        reason: "requested_by_customer",
        metadata: {
          paymentId: payment.id,
          listingId: payment.listingId ?? "",
          trigger: triggerReason,
        },
      });
      refundId = refund.id;
    } catch (error) {
      const stripeCode =
        typeof error === "object" && error !== null && "code" in error
          ? String((error as { code?: unknown }).code)
          : null;
      if (stripeCode === "charge_already_refunded") {
        refundId = "already_refunded";
      } else {
        const message =
          error instanceof Error ? error.message : "Unknown Stripe error";
        throw new AppError(
          `Failed to process Stripe refund: ${message}`,
          502,
          "STRIPE_REFUND_FAILED",
        );
      }
    }
  }

  await prisma.payment.update({
    where: { id: payment.id },
    data: {
      status: PrismaPaymentStatus.REFUNDED,
      ...(paymentIntentId && !payment.stripePaymentIntentRef
        ? { stripePaymentIntentRef: paymentIntentId }
        : {}),
      stripeRefundId: refundId,
      refundedAt: new Date(),
    },
  });

  return {
    refunded: true,
    amount: Number(payment.amount),
    currency: payment.currency,
    refundId,
  };
}

export async function cancelIndividualProWithProratedRefund(
  userId: string,
): Promise<{
  cancelled: boolean;
  proratedRefundTry: number | null;
  refundId: string | null;
}> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      stripeSubscriptionId: true,
      subscriptionStatus: true,
      subscriptionEndsAt: true,
    },
  });

  if (!user) {
    return { cancelled: false, proratedRefundTry: null, refundId: null };
  }

  const nowMs = Date.now();
  const isActive =
    user.subscriptionStatus === PrismaSubscriptionStatus.ACTIVE &&
    (user.subscriptionEndsAt === null ||
      user.subscriptionEndsAt.getTime() > nowMs);

  if (!isActive && !user.stripeSubscriptionId) {
    return { cancelled: false, proratedRefundTry: null, refundId: null };
  }

  const remainingMs = user.subscriptionEndsAt
    ? Math.max(0, user.subscriptionEndsAt.getTime() - nowMs)
    : 30 * DAY_MS;
  const ratio = Math.min(1, remainingMs / (30 * DAY_MS));

  const latestPayment = await prisma.payment.findFirst({
    where: {
      userId,
      type: PrismaPaymentType.INDIVIDUAL_SUBSCRIPTION,
      status: PrismaPaymentStatus.SUCCEEDED,
      stripeRefundId: null,
    },
    orderBy: [{ createdAt: "desc" }],
    select: {
      id: true,
      amount: true,
      stripePaymentIntentId: true,
      stripePaymentIntentRef: true,
    },
  });

  const baseAmount = latestPayment
    ? Number(latestPayment.amount)
    : INDIVIDUAL_PRO_PRICE_TRY;
  const proratedRefundTry = Math.round(baseAmount * ratio * 100) / 100;
  let refundId: string | null = null;

  if (
    user.stripeSubscriptionId &&
    user.stripeSubscriptionId.startsWith("sub_") &&
    !user.stripeSubscriptionId.startsWith("sub_seed_") &&
    isStripeConfigured()
  ) {
    const stripe = getStripeClient();
    try {
      await stripe.subscriptions.cancel(user.stripeSubscriptionId);
    } catch {
      // Subscription may already be canceled in Stripe
    }

    if (proratedRefundTry >= 1 && latestPayment) {
      let paymentIntentId = latestPayment.stripePaymentIntentRef;
      if (!paymentIntentId) {
        try {
          if (latestPayment.stripePaymentIntentId.startsWith("cs_")) {
            const session = await stripe.checkout.sessions.retrieve(
              latestPayment.stripePaymentIntentId,
            );
            paymentIntentId = extractPaymentIntentId(session.payment_intent);
          } else if (latestPayment.stripePaymentIntentId.startsWith("in_")) {
            const inv = await stripe.invoices.retrieve(
              latestPayment.stripePaymentIntentId,
            );
            const firstPayment = (
              inv as unknown as {
                payments?: {
                  data?: Array<{
                    payment?: { payment_intent?: string | Stripe.PaymentIntent };
                  }>;
                };
              }
            ).payments?.data?.[0]?.payment?.payment_intent;
            paymentIntentId = extractPaymentIntentId(firstPayment);
          }
        } catch {
          // Non-blocking lookup failure; fallback marks refund record below
        }
      }

      if (
        paymentIntentId &&
        paymentIntentId.startsWith("pi_") &&
        !paymentIntentId.startsWith("pi_seed_")
      ) {
        try {
          const refund = await stripe.refunds.create({
            payment_intent: paymentIntentId,
            amount: Math.round(proratedRefundTry * 100),
            reason: "requested_by_customer",
            metadata: {
              userId,
              trigger: "dealer_upgrade_prorated",
            },
          });
          refundId = refund.id;
        } catch (error) {
          const stripeCode =
            typeof error === "object" && error !== null && "code" in error
              ? String((error as { code?: unknown }).code)
              : null;
          if (stripeCode === "charge_already_refunded") {
            refundId = "already_refunded";
          } else {
            const message =
              error instanceof Error ? error.message : "Unknown Stripe error";
            throw new AppError(
              `Failed to process prorated Stripe refund: ${message}`,
              502,
              "STRIPE_REFUND_FAILED",
            );
          }
        }
      }
    }
  }

  await prisma.$transaction(async (tx) => {
    if (latestPayment && proratedRefundTry > 0) {
      await tx.payment.update({
        where: { id: latestPayment.id },
        data: {
          status: PrismaPaymentStatus.REFUNDED,
          stripeRefundId: refundId ?? "prorated_refund",
          refundedAt: new Date(),
        },
      });
    }

    await tx.user.update({
      where: { id: userId },
      data: {
        subscriptionStatus: PrismaSubscriptionStatus.NONE,
        subscriptionEndsAt: null,
        stripeSubscriptionId: null,
        subscriptionCancelAtPeriodEnd: false,
        subscriptionReminderSentFor: null,
      },
    });
  });

  return {
    cancelled: true,
    proratedRefundTry: proratedRefundTry > 0 ? proratedRefundTry : null,
    refundId,
  };
}

async function fulfillListingSubmissionPayment(params: {
  listingId: string;
  sessionId: string;
  paymentIntentRef: string | null;
  includeBoost: boolean;
  mode: "publish" | "refresh";
}): Promise<{
  isFeatured: boolean;
  featuredUntil: string | null;
  expiresAt: string | null;
  pendingFeaturedBoost: boolean;
  listingStatus: ListingStatus | null;
}> {
  const result = await prisma.$transaction(async (tx) => {
    const updatedPayment = await tx.payment.updateMany({
      where: {
        stripePaymentIntentId: params.sessionId,
        status: { not: PrismaPaymentStatus.SUCCEEDED },
      },
      data: {
        status: PrismaPaymentStatus.SUCCEEDED,
        ...(params.paymentIntentRef
          ? { stripePaymentIntentRef: params.paymentIntentRef }
          : {}),
      },
    });

    const [payment, listing] = await Promise.all([
      tx.payment.findUnique({
        where: { stripePaymentIntentId: params.sessionId },
        select: {
          id: true,
          amount: true,
          currency: true,
          status: true,
        },
      }),
      tx.listing.findUnique({
        where: { id: params.listingId },
        select: {
          id: true,
          sellerId: true,
          title: true,
          slug: true,
          status: true,
          pendingFeaturedBoost: true,
          isFeatured: true,
          featuredUntil: true,
          expiresAt: true,
        },
      }),
    ]);

    if (!listing) {
      return {
        isFeatured: false,
        featuredUntil: null,
        expiresAt: null,
        pendingFeaturedBoost: false,
        listingStatus: null,
        notification: null,
        sellerId: null,
      };
    }

    const shouldTransition =
      updatedPayment.count === 1 ||
      ((listing.status === PrismaListingStatus.DRAFT ||
        listing.status === PrismaListingStatus.EXPIRED) &&
        payment?.status === PrismaPaymentStatus.SUCCEEDED);

    if (!shouldTransition) {
      const hasActiveFeature =
        listing.isFeatured &&
        (!listing.featuredUntil || listing.featuredUntil.getTime() > Date.now());
      return {
        isFeatured: hasActiveFeature,
        featuredUntil:
          hasActiveFeature && listing.featuredUntil
            ? listing.featuredUntil.toISOString()
            : null,
        expiresAt: listing.expiresAt ? listing.expiresAt.toISOString() : null,
        pendingFeaturedBoost: listing.pendingFeaturedBoost,
        listingStatus: listing.status as ListingStatus,
        notification: null,
        sellerId: listing.sellerId,
      };
    }

    const updatedListing = await tx.listing.update({
      where: { id: listing.id },
      data: {
        status: PrismaListingStatus.PENDING,
        rejectionReason: null,
        pendingFeaturedBoost: params.includeBoost,
        activeSubmissionPaymentId: payment?.id ?? null,
        isFeatured: false,
        featuredUntil: null,
        expiresAt: null,
      },
      select: {
        status: true,
        pendingFeaturedBoost: true,
      },
    });

    const amountLabel = payment
      ? `₺${Number(payment.amount).toLocaleString("tr-TR")} ${payment.currency}`
      : "";
    const boostNote = params.includeBoost
      ? ` Your ${BOOST_DURATION_DAYS}-day Featured Boost (+${BOOST_DURATION_DAYS} bonus days) will activate upon approval.`
      : "";
    const actionLabel =
      params.mode === "refresh" ? "Advert refresh" : "Listing";

    const notification = await createNotificationInTx(tx, {
      userId: listing.sellerId,
      type: NotificationType.LISTING_SUBMITTED,
      title:
        params.mode === "refresh"
          ? "Advert refresh submitted for review"
          : "Listing submitted for review",
      message: `${actionLabel} "${listing.title}" payment (${amountLabel}) succeeded and is awaiting admin approval.${boostNote} You will receive a full automatic refund if rejected or cancelled before approval.`,
      actionUrl: "/dashboard?tab=listings",
      metadata: {
        listingId: listing.id,
        listingSlug: listing.slug,
        listingTitle: listing.title,
        includeBoost: params.includeBoost,
        mode: params.mode,
      },
    });

    return {
      isFeatured: false,
      featuredUntil: null,
      expiresAt: null,
      pendingFeaturedBoost: updatedListing.pendingFeaturedBoost,
      listingStatus: updatedListing.status as ListingStatus,
      notification,
      sellerId: listing.sellerId,
    };
  });

  if (result.notification && result.sellerId) {
    void publishCreatedNotification(result.sellerId, result.notification);
  }

  return {
    isFeatured: result.isFeatured,
    featuredUntil: result.featuredUntil,
    expiresAt: result.expiresAt,
    pendingFeaturedBoost: result.pendingFeaturedBoost,
    listingStatus: result.listingStatus,
  };
}

async function fulfillListingBoost(params: {
  listingId: string;
  sessionId: string;
  paymentIntentRef: string | null;
}): Promise<{
  isFeatured: boolean;
  featuredUntil: string | null;
  expiresAt: string | null;
  pendingFeaturedBoost: boolean;
  listingStatus: ListingStatus | null;
}> {
  const result = await prisma.$transaction(async (tx) => {
    const updatedPayment = await tx.payment.updateMany({
      where: {
        stripePaymentIntentId: params.sessionId,
        status: { not: PrismaPaymentStatus.SUCCEEDED },
      },
      data: {
        status: PrismaPaymentStatus.SUCCEEDED,
        ...(params.paymentIntentRef
          ? { stripePaymentIntentRef: params.paymentIntentRef }
          : {}),
      },
    });

    const listing = await tx.listing.findUnique({
      where: { id: params.listingId },
      select: {
        id: true,
        sellerId: true,
        title: true,
        slug: true,
        status: true,
        isFeatured: true,
        featuredUntil: true,
        expiresAt: true,
        pendingFeaturedBoost: true,
      },
    });

    if (!listing) {
      return {
        isFeatured: false,
        featuredUntil: null,
        expiresAt: null,
        pendingFeaturedBoost: false,
        listingStatus: null,
        notification: null,
        sellerId: null,
      };
    }

    if (updatedPayment.count !== 1) {
      const hasActiveFeature =
        listing.isFeatured &&
        (!listing.featuredUntil || listing.featuredUntil.getTime() > Date.now());
      return {
        isFeatured: hasActiveFeature,
        featuredUntil:
          hasActiveFeature && listing.featuredUntil
            ? listing.featuredUntil.toISOString()
            : null,
        expiresAt: listing.expiresAt ? listing.expiresAt.toISOString() : null,
        pendingFeaturedBoost: listing.pendingFeaturedBoost,
        listingStatus: listing.status as ListingStatus,
        notification: null,
        sellerId: listing.sellerId,
      };
    }

    const now = Date.now();
    const featuredUntil = new Date(now + BOOST_DURATION_DAYS * DAY_MS);
    const baseExpiryMs =
      listing.expiresAt && listing.expiresAt.getTime() > now
        ? listing.expiresAt.getTime()
        : now;
    const nextExpiresAt = new Date(baseExpiryMs + BOOST_DURATION_DAYS * DAY_MS);

    await tx.listing.update({
      where: { id: listing.id },
      data: {
        isFeatured: true,
        featuredUntil,
        expiresAt: nextExpiresAt,
      },
    });

    const notification = await createNotificationInTx(tx, {
      userId: listing.sellerId,
      type: NotificationType.LISTING_BOOSTED,
      title: "7-Day Featured Boost activated!",
      message: `Your listing "${listing.title}" is now Featured for ${BOOST_DURATION_DAYS} days, and ${BOOST_DURATION_DAYS} bonus days have been added to its expiration date.`,
      actionUrl: `/listings/${listing.slug}`,
      metadata: {
        listingId: listing.id,
        listingSlug: listing.slug,
        listingTitle: listing.title,
        featuredUntil: featuredUntil.toISOString(),
        expiresAt: nextExpiresAt.toISOString(),
      },
    });

    return {
      isFeatured: true,
      featuredUntil: featuredUntil.toISOString(),
      expiresAt: nextExpiresAt.toISOString(),
      pendingFeaturedBoost: false,
      listingStatus: listing.status as ListingStatus,
      notification,
      sellerId: listing.sellerId,
    };
  });

  if (result.notification && result.sellerId) {
    void publishCreatedNotification(result.sellerId, result.notification);
  }

  return {
    isFeatured: result.isFeatured,
    featuredUntil: result.featuredUntil,
    expiresAt: result.expiresAt,
    pendingFeaturedBoost: result.pendingFeaturedBoost,
    listingStatus: result.listingStatus,
  };
}

async function resolveSubscriptionPeriodEnd(
  stripeSubscriptionId: string | null,
): Promise<{ endsAt: Date; cancelAtPeriodEnd: boolean }> {
  if (
    stripeSubscriptionId &&
    stripeSubscriptionId.startsWith("sub_") &&
    !stripeSubscriptionId.startsWith("sub_seed_") &&
    isStripeConfigured()
  ) {
    try {
      const stripe = getStripeClient();
      const sub = await stripe.subscriptions.retrieve(stripeSubscriptionId);
      const periodEndUnix = sub.items?.data?.[0]?.current_period_end;
      if (periodEndUnix) {
        return {
          endsAt: new Date(periodEndUnix * 1000),
          cancelAtPeriodEnd: Boolean(sub.cancel_at_period_end),
        };
      }
    } catch {
      // Fallback to 30-day period end if Stripe lookup fails
    }
  }

  return {
    endsAt: new Date(Date.now() + 30 * DAY_MS),
    cancelAtPeriodEnd: false,
  };
}

async function fulfillUserSubscription(params: {
  userId: string;
  dealerProfileId?: string | null;
  sessionId: string;
  stripeSubscriptionId: string | null;
  paymentIntentRef: string | null;
  amountTotal: number | null;
  currency: string | null;
  paymentType: PrismaPaymentType;
}): Promise<void> {
  const { endsAt, cancelAtPeriodEnd } = await resolveSubscriptionPeriodEnd(
    params.stripeSubscriptionId,
  );
  const isDealer =
    params.paymentType === PrismaPaymentType.DEALER_SUBSCRIPTION ||
    Boolean(params.dealerProfileId);
  const planName = isDealer ? "Dealer Pro" : "Individual Pro";

  const notification = await prisma.$transaction(async (tx) => {
    const updatedPayment = await tx.payment.updateMany({
      where: {
        stripePaymentIntentId: params.sessionId,
        status: { not: PrismaPaymentStatus.SUCCEEDED },
      },
      data: {
        status: PrismaPaymentStatus.SUCCEEDED,
        ...(params.paymentIntentRef
          ? { stripePaymentIntentRef: params.paymentIntentRef }
          : {}),
        ...(params.amountTotal !== null
          ? {
              amount: new Prisma.Decimal((params.amountTotal / 100).toFixed(2)),
            }
          : {}),
        ...(params.currency
          ? { currency: params.currency.toUpperCase() }
          : {}),
      },
    });

    await tx.user.update({
      where: { id: params.userId },
      data: {
        subscriptionStatus: PrismaSubscriptionStatus.ACTIVE,
        subscriptionEndsAt: endsAt,
        ...(params.stripeSubscriptionId
          ? { stripeSubscriptionId: params.stripeSubscriptionId }
          : {}),
        subscriptionCancelAtPeriodEnd: cancelAtPeriodEnd,
        subscriptionReminderSentFor: null,
      },
    });

    if (params.dealerProfileId) {
      await tx.dealerProfile.updateMany({
        where: { id: params.dealerProfileId },
        data: {
          subscriptionStatus: PrismaSubscriptionStatus.ACTIVE,
          subscriptionEndsAt: endsAt,
        },
      });
    } else if (isDealer) {
      await tx.dealerProfile.updateMany({
        where: { userId: params.userId },
        data: {
          subscriptionStatus: PrismaSubscriptionStatus.ACTIVE,
          subscriptionEndsAt: endsAt,
        },
      });
    }

    if (updatedPayment.count !== 1) {
      return null;
    }

    return createNotificationInTx(tx, {
      userId: params.userId,
      type: NotificationType.SUBSCRIPTION_RENEWED,
      title: `${planName} subscription active`,
      message: isDealer
        ? `Your ${planName} monthly subscription is active through ${formatShortDate(endsAt)}. Unlimited publishing fees are waived; auto-renewal can be managed anytime in Billing.`
        : `Your ${planName} monthly subscription is active through ${formatShortDate(endsAt)}. Up to ${INDIVIDUAL_PRO_FREE_ACTIVE_LIMIT} active/pending adverts publish for free; auto-renewal can be managed anytime in Billing.`,
      actionUrl: "/dashboard?tab=billing",
      metadata: {
        plan: planName,
        endsAt: endsAt.toISOString(),
      },
    });
  });

  if (notification) {
    void publishCreatedNotification(params.userId, notification);
  }
}

export async function createPublishCheckout(
  userId: string,
  actorRole: UserRole,
  input: PublishCheckoutInput,
): Promise<PublishCheckoutResponseDto> {
  const { listingId, includeBoost, source, mode } = input;

  await syncExpiredBoostsAndListings({ listingId });

  const listing = await prisma.listing.findUnique({
    where: { id: listingId },
    select: {
      id: true,
      sellerId: true,
      title: true,
      slug: true,
      status: true,
      _count: { select: { images: true } },
    },
  });

  if (!listing) {
    throw new AppError("Listing not found", 404, "LISTING_NOT_FOUND");
  }

  if (listing.sellerId !== userId && actorRole !== UserRole.ADMIN) {
    throw new AppError(
      "You can only publish your own listings",
      403,
      "FORBIDDEN",
    );
  }

  if (mode === "publish" && listing.status !== PrismaListingStatus.DRAFT) {
    throw new AppError(
      "Only draft listings can be submitted for publishing.",
      400,
      "INVALID_LISTING_STATUS",
    );
  }

  if (mode === "refresh" && listing.status !== PrismaListingStatus.EXPIRED) {
    throw new AppError(
      "Only expired listings can be refreshed.",
      400,
      "INVALID_LISTING_STATUS",
    );
  }

  if (listing._count.images < 1) {
    throw new AppError(
      "Please upload at least one vehicle photo before submitting your advert.",
      400,
      "LISTING_IMAGES_REQUIRED",
    );
  }

  const eligibility = await resolvePublishFeeEligibility(
    listing.sellerId,
    listing.id,
  );
  const publishFee = eligibility.eligibleForFreePublish
    ? 0
    : LISTING_PUBLISH_PRICE_TRY;
  const boostFee = includeBoost ? BOOST_PRICE_TRY : 0;
  const totalAmountTry = publishFee + boostFee;
  const planLabel =
    eligibility.plan === "DEALER_PRO" ? "Dealer Pro" : "Individual Pro";

  if (totalAmountTry === 0) {
    const notification = await prisma.$transaction(async (tx) => {
      await tx.listing.update({
        where: { id: listing.id },
        data: {
          status: PrismaListingStatus.PENDING,
          rejectionReason: null,
          pendingFeaturedBoost: false,
          activeSubmissionPaymentId: null,
          isFeatured: false,
          featuredUntil: null,
          expiresAt: null,
        },
      });

      return createNotificationInTx(tx, {
        userId: listing.sellerId,
        type: NotificationType.LISTING_SUBMITTED,
        title:
          mode === "refresh"
            ? "Advert refresh submitted for review"
            : "Listing submitted for review",
        message:
          mode === "refresh"
            ? `Your advert refresh for "${listing.title}" has been submitted for admin approval (included with ${planLabel}).`
            : `Your listing "${listing.title}" has been submitted for admin approval (included with ${planLabel}).`,
        actionUrl: "/dashboard?tab=listings",
        metadata: {
          listingId: listing.id,
          listingSlug: listing.slug,
          listingTitle: listing.title,
          mode,
          freePlan: eligibility.plan,
        },
      });
    });

    void publishCreatedNotification(listing.sellerId, notification);

    return {
      freeSubmission: true,
      sessionId: null,
      url: null,
      listingStatus: ListingStatus.PENDING,
      totalAmountTry: 0,
    };
  }

  const stripe = getStripeClient();
  const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = [];

  if (publishFee > 0) {
    lineItems.push({
      price_data: {
        currency: "try",
        product_data: {
          name:
            mode === "refresh"
              ? `MotorBay Advert Refresh Fee (${LISTING_DURATION_DAYS} Days)`
              : `MotorBay Listing Publishing Fee (${LISTING_DURATION_DAYS} Days)`,
          description: `${listing.title} — ${LISTING_DURATION_DAYS} days live after admin approval`,
        },
        unit_amount: publishFee * 100,
      },
      quantity: 1,
    });
  }

  if (boostFee > 0) {
    lineItems.push({
      price_data: {
        currency: "try",
        product_data: {
          name: `MotorBay ${BOOST_DURATION_DAYS}-Day Featured Listing Boost (+${BOOST_DURATION_DAYS} Bonus Days)`,
          description: `Featured placement & +${BOOST_DURATION_DAYS} days duration for: ${listing.title}`,
        },
        unit_amount: boostFee * 100,
      },
      quantity: 1,
    });
  }

  const paymentType: PrismaPaymentType =
    publishFee > 0 && boostFee > 0
      ? PrismaPaymentType.LISTING_PUBLISH_AND_BOOST
      : publishFee > 0
        ? PrismaPaymentType.LISTING_PUBLISH
        : PrismaPaymentType.LISTING_BOOST;

  const cancelUrl =
    source === "wizard"
      ? `${env.FRONTEND_URL}/listings/new?step=4&listingId=${listing.id}&payment=cancelled`
      : `${env.FRONTEND_URL}/dashboard?tab=listings&payment=cancelled&listingId=${listing.id}`;

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    line_items: lineItems,
    metadata: {
      type: paymentType,
      listingId: listing.id,
      userId,
      source,
      mode,
      includeBoost: includeBoost ? "true" : "false",
    },
    success_url: `${env.FRONTEND_URL}/dashboard?tab=listings&payment=publish_success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: cancelUrl,
  });

  if (!session.url) {
    throw new AppError(
      "Failed to create Stripe checkout URL",
      502,
      "STRIPE_SESSION_ERROR",
    );
  }

  await prisma.payment.create({
    data: {
      userId,
      listingId: listing.id,
      stripePaymentIntentId: session.id,
      amount: new Prisma.Decimal(totalAmountTry),
      currency: "TRY",
      type: paymentType,
      status: PrismaPaymentStatus.PENDING,
    },
  });

  return {
    freeSubmission: false,
    sessionId: session.id,
    url: session.url,
    listingStatus: listing.status as ListingStatus,
    totalAmountTry,
  };
}

export async function createBoostCheckout(
  userId: string,
  actorRole: UserRole,
  input: BoostCheckoutInput,
): Promise<CheckoutSessionDto> {
  const { listingId, source = "dashboard" } = input;

  await syncExpiredBoostsAndListings({ listingId });

  const listing = await prisma.listing.findUnique({
    where: { id: listingId },
    select: {
      id: true,
      sellerId: true,
      title: true,
      status: true,
      isFeatured: true,
      featuredUntil: true,
    },
  });

  if (!listing) {
    throw new AppError("Listing not found", 404, "LISTING_NOT_FOUND");
  }

  if (listing.sellerId !== userId && actorRole !== UserRole.ADMIN) {
    throw new AppError(
      "You can only boost your own listings",
      403,
      "FORBIDDEN",
    );
  }

  if (listing.status !== PrismaListingStatus.PUBLISHED) {
    throw new AppError(
      "Only published listings can receive a mid-listing Featured Boost.",
      400,
      "LISTING_NOT_PUBLISHED",
    );
  }

  const hasActiveFeature =
    listing.isFeatured &&
    (!listing.featuredUntil || listing.featuredUntil.getTime() > Date.now());
  if (hasActiveFeature) {
    throw new AppError(
      "This listing already has an active Featured Boost.",
      400,
      "ALREADY_FEATURED",
    );
  }

  const stripe = getStripeClient();

  const cancelUrl =
    source === "wizard"
      ? `${env.FRONTEND_URL}/listings/new?step=4&listingId=${listing.id}&payment=cancelled`
      : `${env.FRONTEND_URL}/dashboard?tab=listings&payment=cancelled&listingId=${listing.id}`;

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    line_items: [
      {
        price_data: {
          currency: "try",
          product_data: {
            name: `MotorBay ${BOOST_DURATION_DAYS}-Day Listing Boost (+${BOOST_DURATION_DAYS} Bonus Days)`,
            description: `Featured placement & +${BOOST_DURATION_DAYS} days duration for: ${listing.title}`,
          },
          unit_amount: BOOST_PRICE_TRY * 100,
        },
        quantity: 1,
      },
    ],
    metadata: {
      type: PrismaPaymentType.LISTING_BOOST,
      listingId: listing.id,
      userId,
      source,
      mode: "boost",
      includeBoost: "true",
    },
    success_url: `${env.FRONTEND_URL}/dashboard?tab=listings&payment=boost_success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: cancelUrl,
  });

  if (!session.url) {
    throw new AppError(
      "Failed to create Stripe checkout URL",
      502,
      "STRIPE_SESSION_ERROR",
    );
  }

  await prisma.payment.create({
    data: {
      userId,
      listingId: listing.id,
      stripePaymentIntentId: session.id,
      amount: new Prisma.Decimal(BOOST_PRICE_TRY),
      currency: "TRY",
      type: PrismaPaymentType.LISTING_BOOST,
      status: PrismaPaymentStatus.PENDING,
    },
  });

  return {
    sessionId: session.id,
    url: session.url,
  };
}

export async function createIndividualSubscriptionCheckout(
  userId: string,
): Promise<CheckoutSessionDto> {
  await syncSubscriptionLifecycle({ userId });

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      fullName: true,
      role: true,
      stripeCustomerId: true,
      subscriptionStatus: true,
      subscriptionEndsAt: true,
    },
  });

  if (!user) {
    throw new AppError("User not found", 404, "USER_NOT_FOUND");
  }

  if (user.role !== PrismaUserRole.INDIVIDUAL) {
    throw new AppError(
      "Individual Pro is only available for Individual accounts.",
      403,
      "FORBIDDEN",
    );
  }

  const alreadyActive =
    user.subscriptionStatus === PrismaSubscriptionStatus.ACTIVE &&
    (user.subscriptionEndsAt === null ||
      user.subscriptionEndsAt.getTime() > Date.now());
  if (alreadyActive) {
    throw new AppError(
      "You already have an active Individual Pro subscription.",
      400,
      "SUBSCRIPTION_ALREADY_ACTIVE",
    );
  }

  const stripe = getStripeClient();
  let customerId = user.stripeCustomerId;

  if (!customerId || customerId.startsWith("cus_seed_")) {
    const customer = await stripe.customers.create({
      email: user.email,
      name: user.fullName,
      metadata: {
        userId: user.id,
        role: user.role,
      },
    });
    customerId = customer.id;

    await prisma.user.update({
      where: { id: user.id },
      data: { stripeCustomerId: customerId },
    });
  }

  const resolvedIndividualPrice = await resolveStripeTryPriceId(
    env.STRIPE_INDIVIDUAL_PRICE_ID,
    stripe,
  );
  const lineItem: Stripe.Checkout.SessionCreateParams.LineItem =
    resolvedIndividualPrice
      ? { price: resolvedIndividualPrice.priceId, quantity: 1 }
      : {
          price_data: {
            currency: "try",
            unit_amount: INDIVIDUAL_PRO_PRICE_TRY * 100,
            recurring: { interval: "month" },
            product_data: {
              name: "MotorBay Individual Pro (Monthly)",
              description: `Free publishing fees on up to ${INDIVIDUAL_PRO_FREE_ACTIVE_LIMIT} active/pending adverts. Auto-renews monthly; cancel anytime.`,
            },
          },
          quantity: 1,
        };
  const pendingIndividualAmount =
    resolvedIndividualPrice?.unitAmountTry ?? INDIVIDUAL_PRO_PRICE_TRY;

  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer: customerId,
    line_items: [lineItem],
    metadata: {
      type: PrismaPaymentType.INDIVIDUAL_SUBSCRIPTION,
      userId: user.id,
    },
    subscription_data: {
      metadata: {
        type: PrismaPaymentType.INDIVIDUAL_SUBSCRIPTION,
        userId: user.id,
      },
    },
    success_url: `${env.FRONTEND_URL}/dashboard?tab=billing&payment=sub_success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${env.FRONTEND_URL}/dashboard?tab=billing&payment=cancelled`,
  });

  if (!session.url) {
    throw new AppError(
      "Failed to create Stripe checkout URL",
      502,
      "STRIPE_SESSION_ERROR",
    );
  }

  await prisma.payment.create({
    data: {
      userId: user.id,
      stripePaymentIntentId: session.id,
      amount: new Prisma.Decimal(pendingIndividualAmount),
      currency: "TRY",
      type: PrismaPaymentType.INDIVIDUAL_SUBSCRIPTION,
      status: PrismaPaymentStatus.PENDING,
    },
  });

  return {
    sessionId: session.id,
    url: session.url,
  };
}

export async function createDealerSubscriptionCheckout(
  userId: string,
): Promise<CheckoutSessionDto> {
  await syncSubscriptionLifecycle({ userId });

  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { dealerProfile: true },
  });

  if (!user || !user.dealerProfile) {
    throw new AppError(
      "Dealer profile not found",
      404,
      "DEALER_PROFILE_NOT_FOUND",
    );
  }

  if (
    user.role !== PrismaUserRole.DEALER ||
    !user.dealerProfile.isVerified ||
    user.dealerProfile.verificationStatus !==
      PrismaDealerVerificationStatus.VERIFIED
  ) {
    throw new AppError(
      "Your dealership must be verified by an administrator before purchasing a Dealer Pro subscription.",
      403,
      "DEALER_NOT_VERIFIED",
    );
  }

  const effectiveStatus =
    user.subscriptionStatus !== PrismaSubscriptionStatus.NONE
      ? user.subscriptionStatus
      : user.dealerProfile.subscriptionStatus;
  const effectiveEndsAt =
    user.subscriptionEndsAt ?? user.dealerProfile.subscriptionEndsAt;
  const alreadyActive =
    effectiveStatus === PrismaSubscriptionStatus.ACTIVE &&
    (effectiveEndsAt === null || effectiveEndsAt.getTime() > Date.now());
  if (alreadyActive) {
    throw new AppError(
      "You already have an active Dealer Pro subscription.",
      400,
      "SUBSCRIPTION_ALREADY_ACTIVE",
    );
  }

  const stripe = getStripeClient();
  let customerId =
    user.stripeCustomerId ?? user.dealerProfile.stripeCustomerId;

  if (!customerId || customerId.startsWith("cus_seed_")) {
    const customer = await stripe.customers.create({
      email: user.email,
      name: user.dealerProfile.companyName,
      metadata: {
        userId: user.id,
        dealerProfileId: user.dealerProfile.id,
        role: user.role,
      },
    });
    customerId = customer.id;

    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: { stripeCustomerId: customerId },
      }),
      prisma.dealerProfile.update({
        where: { id: user.dealerProfile.id },
        data: { stripeCustomerId: customerId },
      }),
    ]);
  } else if (user.stripeCustomerId !== customerId) {
    await prisma.user.update({
      where: { id: user.id },
      data: { stripeCustomerId: customerId },
    });
  }

  const resolvedDealerPrice = await resolveStripeTryPriceId(
    env.STRIPE_DEALER_PRICE_ID,
    stripe,
  );
  const lineItem: Stripe.Checkout.SessionCreateParams.LineItem =
    resolvedDealerPrice
      ? { price: resolvedDealerPrice.priceId, quantity: 1 }
      : {
          price_data: {
            currency: "try",
            unit_amount: DEALER_PRO_DEFAULT_PRICE_TRY * 100,
            recurring: { interval: "month" },
            product_data: {
              name: "MotorBay Dealer Pro (Monthly)",
              description:
                "Unlimited free listing submissions for verified dealerships. Auto-renews monthly; cancel anytime.",
            },
          },
          quantity: 1,
        };
  const pendingDealerAmount =
    resolvedDealerPrice?.unitAmountTry ?? DEALER_PRO_DEFAULT_PRICE_TRY;

  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer: customerId,
    line_items: [lineItem],
    metadata: {
      type: PrismaPaymentType.DEALER_SUBSCRIPTION,
      dealerProfileId: user.dealerProfile.id,
      userId: user.id,
    },
    subscription_data: {
      metadata: {
        type: PrismaPaymentType.DEALER_SUBSCRIPTION,
        dealerProfileId: user.dealerProfile.id,
        userId: user.id,
      },
    },
    success_url: `${env.FRONTEND_URL}/dashboard?tab=billing&payment=sub_success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${env.FRONTEND_URL}/dashboard?tab=billing&payment=cancelled`,
  });

  if (!session.url) {
    throw new AppError(
      "Failed to create Stripe checkout URL",
      502,
      "STRIPE_SESSION_ERROR",
    );
  }

  await prisma.payment.create({
    data: {
      userId: user.id,
      stripePaymentIntentId: session.id,
      amount: new Prisma.Decimal(pendingDealerAmount),
      currency: "TRY",
      type: PrismaPaymentType.DEALER_SUBSCRIPTION,
      status: PrismaPaymentStatus.PENDING,
    },
  });

  return {
    sessionId: session.id,
    url: session.url,
  };
}

export async function cancelMySubscription(
  userId: string,
): Promise<SubscriptionSummaryDto> {
  await syncSubscriptionLifecycle({ userId });

  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { dealerProfile: true },
  });

  if (!user) {
    throw new AppError("User not found", 404, "USER_NOT_FOUND");
  }

  const effectiveStatus =
    user.subscriptionStatus !== PrismaSubscriptionStatus.NONE
      ? user.subscriptionStatus
      : (user.dealerProfile?.subscriptionStatus ??
        PrismaSubscriptionStatus.NONE);
  const effectiveEndsAt =
    user.subscriptionEndsAt ?? user.dealerProfile?.subscriptionEndsAt ?? null;

  if (
    effectiveStatus !== PrismaSubscriptionStatus.ACTIVE ||
    (effectiveEndsAt && effectiveEndsAt.getTime() <= Date.now())
  ) {
    throw new AppError(
      "You do not have an active subscription to cancel.",
      400,
      "NO_ACTIVE_SUBSCRIPTION",
    );
  }

  if (user.subscriptionCancelAtPeriodEnd) {
    return getMySubscriptionSummary(userId);
  }

  if (
    user.stripeSubscriptionId &&
    user.stripeSubscriptionId.startsWith("sub_") &&
    !user.stripeSubscriptionId.startsWith("sub_seed_") &&
    isStripeConfigured()
  ) {
    try {
      const stripe = getStripeClient();
      await stripe.subscriptions.update(user.stripeSubscriptionId, {
        cancel_at_period_end: true,
      });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Unable to cancel auto-renewal in Stripe";
      throw new AppError(
        `Failed to cancel Stripe auto-renewal: ${message}`,
        502,
        "STRIPE_SUBSCRIPTION_ERROR",
      );
    }
  }

  const planName =
    user.role === PrismaUserRole.DEALER ? "Dealer Pro" : "Individual Pro";
  const endsLabel = effectiveEndsAt
    ? formatShortDate(effectiveEndsAt)
    : "the end of your billing period";

  const notification = await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: {
        subscriptionStatus: PrismaSubscriptionStatus.ACTIVE,
        ...(effectiveEndsAt && !user.subscriptionEndsAt
          ? { subscriptionEndsAt: effectiveEndsAt }
          : {}),
        subscriptionCancelAtPeriodEnd: true,
      },
    });

    return createNotificationInTx(tx, {
      userId: user.id,
      type: NotificationType.SUBSCRIPTION_CANCELLED,
      title: `${planName} auto-renewal cancelled`,
      message: `Automatic charging for your ${planName} subscription has been turned off. Your Pro perks remain active until ${endsLabel}.`,
      actionUrl: "/dashboard?tab=billing",
      metadata: {
        plan: planName,
        endsAt: effectiveEndsAt ? effectiveEndsAt.toISOString() : null,
      },
    });
  });

  void publishCreatedNotification(user.id, notification);

  return getMySubscriptionSummary(userId);
}

export async function resumeMySubscription(
  userId: string,
): Promise<SubscriptionSummaryDto> {
  await syncSubscriptionLifecycle({ userId });

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      role: true,
      stripeSubscriptionId: true,
      subscriptionStatus: true,
      subscriptionEndsAt: true,
      subscriptionCancelAtPeriodEnd: true,
    },
  });

  if (!user) {
    throw new AppError("User not found", 404, "USER_NOT_FOUND");
  }

  if (
    user.subscriptionStatus !== PrismaSubscriptionStatus.ACTIVE ||
    !user.subscriptionCancelAtPeriodEnd ||
    (user.subscriptionEndsAt && user.subscriptionEndsAt.getTime() <= Date.now())
  ) {
    throw new AppError(
      "No pending cancellation found to resume.",
      400,
      "SUBSCRIPTION_NOT_CANCELLING",
    );
  }

  if (
    user.stripeSubscriptionId &&
    user.stripeSubscriptionId.startsWith("sub_") &&
    !user.stripeSubscriptionId.startsWith("sub_seed_") &&
    isStripeConfigured()
  ) {
    try {
      const stripe = getStripeClient();
      await stripe.subscriptions.update(user.stripeSubscriptionId, {
        cancel_at_period_end: false,
      });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Unable to resume auto-renewal in Stripe";
      throw new AppError(
        `Failed to resume Stripe auto-renewal: ${message}`,
        502,
        "STRIPE_SUBSCRIPTION_ERROR",
      );
    }
  }

  const planName =
    user.role === PrismaUserRole.DEALER ? "Dealer Pro" : "Individual Pro";
  const endsLabel = user.subscriptionEndsAt
    ? formatShortDate(user.subscriptionEndsAt)
    : "next billing cycle";

  const notification = await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: {
        subscriptionCancelAtPeriodEnd: false,
      },
    });

    return createNotificationInTx(tx, {
      userId: user.id,
      type: NotificationType.SUBSCRIPTION_RENEWED,
      title: `${planName} auto-renewal resumed`,
      message: `Your ${planName} subscription is set to renew automatically on ${endsLabel}.`,
      actionUrl: "/dashboard?tab=billing",
      metadata: {
        plan: planName,
        endsAt: user.subscriptionEndsAt
          ? user.subscriptionEndsAt.toISOString()
          : null,
      },
    });
  });

  void publishCreatedNotification(user.id, notification);

  return getMySubscriptionSummary(userId);
}

export async function verifyCheckoutSession(
  userId: string,
  actorRole: UserRole,
  sessionId: string,
): Promise<VerifyCheckoutSessionResponseDto> {
  const stripe = getStripeClient();

  let session: Stripe.Checkout.Session;
  try {
    session = await stripe.checkout.sessions.retrieve(sessionId);
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Unable to verify Stripe checkout session";
    throw new AppError(message, 404, "STRIPE_SESSION_NOT_FOUND");
  }

  const dbPayment = await prisma.payment.findUnique({
    where: { stripePaymentIntentId: session.id },
    select: {
      userId: true,
      listingId: true,
      type: true,
      status: true,
    },
  });

  const ownerId = session.metadata?.userId ?? dbPayment?.userId ?? null;
  if (ownerId && ownerId !== userId && actorRole !== UserRole.ADMIN) {
    throw new AppError(
      "You do not have permission to verify this payment session",
      403,
      "FORBIDDEN",
    );
  }

  const source: "wizard" | "dashboard" =
    session.metadata?.source === "wizard" ? "wizard" : "dashboard";
  const paymentType = (session.metadata?.type ?? dbPayment?.type ?? null) as
    | PrismaPaymentType
    | null;
  const listingId = session.metadata?.listingId ?? dbPayment?.listingId ?? null;
  const paymentIntentRef = extractPaymentIntentId(session.payment_intent);
  const stripeSubscriptionId = extractStripeSubscriptionId(
    session.subscription,
  );
  const rawMode = session.metadata?.mode;
  const isSubmissionPayment =
    paymentType === PrismaPaymentType.LISTING_PUBLISH ||
    paymentType === PrismaPaymentType.LISTING_PUBLISH_AND_BOOST ||
    (paymentType === PrismaPaymentType.LISTING_BOOST &&
      (rawMode === "publish" ||
        rawMode === "refresh" ||
        session.metadata?.publishOnSuccess === "true"));

  if (listingId && isSubmissionPayment) {
    const mode: "publish" | "refresh" =
      rawMode === "refresh" ? "refresh" : "publish";
    const includeBoost =
      paymentType === PrismaPaymentType.LISTING_PUBLISH_AND_BOOST ||
      paymentType === PrismaPaymentType.LISTING_BOOST ||
      session.metadata?.includeBoost === "true";

    if (session.payment_status === "paid") {
      const fulfilled = await fulfillListingSubmissionPayment({
        listingId,
        sessionId: session.id,
        paymentIntentRef,
        includeBoost,
        mode,
      });

      return {
        status: "succeeded",
        type: paymentType as PaymentType,
        listingId,
        isFeatured: fulfilled.isFeatured,
        featuredUntil: fulfilled.featuredUntil,
        expiresAt: fulfilled.expiresAt,
        pendingFeaturedBoost: fulfilled.pendingFeaturedBoost,
        listingStatus: fulfilled.listingStatus,
        source,
        mode,
      };
    }

    if (session.status === "expired") {
      await prisma.payment.updateMany({
        where: {
          stripePaymentIntentId: session.id,
          status: PrismaPaymentStatus.PENDING,
        },
        data: { status: PrismaPaymentStatus.FAILED },
      });

      return {
        status: "failed",
        type: paymentType as PaymentType,
        listingId,
        isFeatured: false,
        featuredUntil: null,
        expiresAt: null,
        pendingFeaturedBoost: false,
        listingStatus: null,
        source,
        mode,
      };
    }

    return {
      status: "pending",
      type: paymentType as PaymentType,
      listingId,
      isFeatured: false,
      featuredUntil: null,
      expiresAt: null,
      pendingFeaturedBoost: false,
      listingStatus: null,
      source,
      mode,
    };
  }

  if (paymentType === PrismaPaymentType.LISTING_BOOST && listingId) {
    if (session.payment_status === "paid") {
      const fulfilled = await fulfillListingBoost({
        listingId,
        sessionId: session.id,
        paymentIntentRef,
      });

      return {
        status: "succeeded",
        type: PaymentType.LISTING_BOOST,
        listingId,
        isFeatured: fulfilled.isFeatured,
        featuredUntil: fulfilled.featuredUntil,
        expiresAt: fulfilled.expiresAt,
        pendingFeaturedBoost: fulfilled.pendingFeaturedBoost,
        listingStatus: fulfilled.listingStatus,
        source,
        mode: "boost",
      };
    }

    if (session.status === "expired") {
      await prisma.payment.updateMany({
        where: {
          stripePaymentIntentId: session.id,
          status: PrismaPaymentStatus.PENDING,
        },
        data: { status: PrismaPaymentStatus.FAILED },
      });

      return {
        status: "failed",
        type: PaymentType.LISTING_BOOST,
        listingId,
        isFeatured: false,
        featuredUntil: null,
        expiresAt: null,
        pendingFeaturedBoost: false,
        listingStatus: null,
        source,
        mode: "boost",
      };
    }

    return {
      status: "pending",
      type: PaymentType.LISTING_BOOST,
      listingId,
      isFeatured: false,
      featuredUntil: null,
      expiresAt: null,
      pendingFeaturedBoost: false,
      listingStatus: null,
      source,
      mode: "boost",
    };
  }

  if (
    (paymentType === PrismaPaymentType.DEALER_SUBSCRIPTION ||
      paymentType === PrismaPaymentType.INDIVIDUAL_SUBSCRIPTION) &&
    ownerId
  ) {
    if (session.payment_status === "paid") {
      await fulfillUserSubscription({
        userId: ownerId,
        dealerProfileId: session.metadata?.dealerProfileId ?? null,
        sessionId: session.id,
        stripeSubscriptionId,
        paymentIntentRef,
        amountTotal: session.amount_total,
        currency: session.currency ?? null,
        paymentType,
      });

      return {
        status: "succeeded",
        type: paymentType as PaymentType,
        listingId: null,
        isFeatured: false,
        featuredUntil: null,
        expiresAt: null,
        pendingFeaturedBoost: false,
        listingStatus: null,
        source: "dashboard",
        mode: null,
      };
    }

    if (session.status === "expired") {
      await prisma.payment.updateMany({
        where: {
          stripePaymentIntentId: session.id,
          status: PrismaPaymentStatus.PENDING,
        },
        data: { status: PrismaPaymentStatus.FAILED },
      });

      return {
        status: "failed",
        type: paymentType as PaymentType,
        listingId: null,
        isFeatured: false,
        featuredUntil: null,
        expiresAt: null,
        pendingFeaturedBoost: false,
        listingStatus: null,
        source: "dashboard",
        mode: null,
      };
    }

    return {
      status: "pending",
      type: paymentType as PaymentType,
      listingId: null,
      isFeatured: false,
      featuredUntil: null,
      expiresAt: null,
      pendingFeaturedBoost: false,
      listingStatus: null,
      source: "dashboard",
      mode: null,
    };
  }

  return {
    status: "failed",
    type: null,
    listingId: null,
    isFeatured: false,
    featuredUntil: null,
    expiresAt: null,
    pendingFeaturedBoost: false,
    listingStatus: null,
    source: null,
    mode: null,
  };
}

export async function cancelPendingBoostPayment(
  userId: string,
  actorRole: UserRole,
  listingId: string,
): Promise<{ updatedCount: number }> {
  const listing = await prisma.listing.findUnique({
    where: { id: listingId },
    select: { id: true, sellerId: true },
  });

  if (!listing) {
    throw new AppError("Listing not found", 404, "LISTING_NOT_FOUND");
  }

  if (listing.sellerId !== userId && actorRole !== UserRole.ADMIN) {
    throw new AppError(
      "You can only cancel pending payments for your own listings",
      403,
      "FORBIDDEN",
    );
  }

  const result = await prisma.payment.updateMany({
    where: {
      listingId,
      type: {
        in: [
          PrismaPaymentType.LISTING_BOOST,
          PrismaPaymentType.LISTING_PUBLISH,
          PrismaPaymentType.LISTING_PUBLISH_AND_BOOST,
        ],
      },
      status: PrismaPaymentStatus.PENDING,
      ...(actorRole === UserRole.ADMIN ? {} : { userId }),
    },
    data: { status: PrismaPaymentStatus.FAILED },
  });

  return { updatedCount: result.count };
}

export async function listMyPayments(userId: string): Promise<PaymentDto[]> {
  const payments = await prisma.payment.findMany({
    where: { userId },
    include: {
      listing: {
        select: { title: true },
      },
    },
    orderBy: [{ createdAt: "desc" }],
  });

  return payments.map((payment) => ({
    id: payment.id,
    userId: payment.userId,
    listingId: payment.listingId,
    stripePaymentIntentId: payment.stripePaymentIntentId,
    stripeRefundId: payment.stripeRefundId,
    refundedAt: payment.refundedAt ? payment.refundedAt.toISOString() : null,
    amount: Number(payment.amount),
    currency: payment.currency,
    type: payment.type as PaymentType,
    status: payment.status as PaymentStatus,
    createdAt: payment.createdAt.toISOString(),
    listingTitle: payment.listing?.title ?? null,
  }));
}

function resolveStripeCustomerId(
  customer: string | Stripe.Customer | Stripe.DeletedCustomer | null,
): string | null {
  if (!customer) return null;
  if (typeof customer === "string") return customer;
  return customer.id;
}

async function findSubscriberByStripeIds(
  customerId: string | null,
  subscriptionId: string | null,
): Promise<{
  userId: string;
  role: PrismaUserRole;
  dealerProfileId: string | null;
  subscriptionStatus: PrismaSubscriptionStatus;
  stripeSubscriptionId: string | null;
} | null> {
  if (subscriptionId) {
    const bySub = await prisma.user.findUnique({
      where: { stripeSubscriptionId: subscriptionId },
      select: {
        id: true,
        role: true,
        subscriptionStatus: true,
        stripeSubscriptionId: true,
        dealerProfile: { select: { id: true } },
      },
    });
    if (bySub) {
      return {
        userId: bySub.id,
        role: bySub.role,
        dealerProfileId: bySub.dealerProfile?.id ?? null,
        subscriptionStatus: bySub.subscriptionStatus,
        stripeSubscriptionId: bySub.stripeSubscriptionId,
      };
    }
  }

  if (customerId) {
    const byUserCust = await prisma.user.findUnique({
      where: { stripeCustomerId: customerId },
      select: {
        id: true,
        role: true,
        subscriptionStatus: true,
        stripeSubscriptionId: true,
        dealerProfile: { select: { id: true } },
      },
    });
    if (byUserCust) {
      return {
        userId: byUserCust.id,
        role: byUserCust.role,
        dealerProfileId: byUserCust.dealerProfile?.id ?? null,
        subscriptionStatus: byUserCust.subscriptionStatus,
        stripeSubscriptionId: byUserCust.stripeSubscriptionId,
      };
    }

    const byDealer = await prisma.dealerProfile.findUnique({
      where: { stripeCustomerId: customerId },
      select: {
        id: true,
        userId: true,
        user: {
          select: {
            role: true,
            subscriptionStatus: true,
            stripeSubscriptionId: true,
          },
        },
      },
    });
    if (byDealer) {
      return {
        userId: byDealer.userId,
        role: byDealer.user.role,
        dealerProfileId: byDealer.id,
        subscriptionStatus: byDealer.user.subscriptionStatus,
        stripeSubscriptionId: byDealer.user.stripeSubscriptionId,
      };
    }
  }

  return null;
}

export async function processStripeWebhook(
  rawBody: Buffer,
  signature: string | undefined,
): Promise<{ received: boolean }> {
  if (!env.STRIPE_WEBHOOK_SECRET) {
    throw new AppError(
      "Stripe webhook secret is not configured. Set STRIPE_WEBHOOK_SECRET in .env.",
      503,
      "STRIPE_WEBHOOK_NOT_CONFIGURED",
    );
  }

  if (!signature) {
    throw new AppError(
      "Missing Stripe-Signature header",
      400,
      "INVALID_STRIPE_SIGNATURE",
    );
  }

  const stripe = getStripeClient();
  let event: Stripe.Event;

  try {
    event = stripe.webhooks.constructEvent(
      rawBody,
      signature,
      env.STRIPE_WEBHOOK_SECRET,
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Invalid Stripe signature";
    throw new AppError(
      `Webhook signature verification failed: ${message}`,
      400,
      "INVALID_STRIPE_SIGNATURE",
    );
  }

  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded": {
      const session = event.data.object as Stripe.Checkout.Session;
      if (
        event.type === "checkout.session.completed" &&
        session.payment_status !== "paid"
      ) {
        break;
      }

      const paymentType = session.metadata?.type as PrismaPaymentType | undefined;
      const paymentIntentRef = extractPaymentIntentId(session.payment_intent);
      const stripeSubscriptionId = extractStripeSubscriptionId(
        session.subscription,
      );
      const rawMode = session.metadata?.mode;
      const isSubmission =
        paymentType === PrismaPaymentType.LISTING_PUBLISH ||
        paymentType === PrismaPaymentType.LISTING_PUBLISH_AND_BOOST ||
        (paymentType === PrismaPaymentType.LISTING_BOOST &&
          (rawMode === "publish" ||
            rawMode === "refresh" ||
            session.metadata?.publishOnSuccess === "true"));

      if (isSubmission && session.metadata?.listingId) {
        await fulfillListingSubmissionPayment({
          listingId: session.metadata.listingId,
          sessionId: session.id,
          paymentIntentRef,
          includeBoost:
            paymentType === PrismaPaymentType.LISTING_PUBLISH_AND_BOOST ||
            paymentType === PrismaPaymentType.LISTING_BOOST ||
            session.metadata?.includeBoost === "true",
          mode: rawMode === "refresh" ? "refresh" : "publish",
        });
      } else if (
        paymentType === PrismaPaymentType.LISTING_BOOST &&
        session.metadata?.listingId
      ) {
        await fulfillListingBoost({
          listingId: session.metadata.listingId,
          sessionId: session.id,
          paymentIntentRef,
        });
      } else if (
        (paymentType === PrismaPaymentType.DEALER_SUBSCRIPTION ||
          paymentType === PrismaPaymentType.INDIVIDUAL_SUBSCRIPTION) &&
        session.metadata?.userId
      ) {
        await fulfillUserSubscription({
          userId: session.metadata.userId,
          dealerProfileId: session.metadata.dealerProfileId ?? null,
          sessionId: session.id,
          stripeSubscriptionId,
          paymentIntentRef,
          amountTotal: session.amount_total,
          currency: session.currency ?? null,
          paymentType,
        });
      }
      break;
    }

    case "checkout.session.expired":
    case "checkout.session.async_payment_failed": {
      const session = event.data.object as Stripe.Checkout.Session;
      await prisma.payment.updateMany({
        where: {
          stripePaymentIntentId: session.id,
          status: PrismaPaymentStatus.PENDING,
        },
        data: { status: PrismaPaymentStatus.FAILED },
      });
      break;
    }

    case "charge.refunded": {
      const charge = event.data.object as Stripe.Charge;
      const piId = extractPaymentIntentId(charge.payment_intent);
      if (piId) {
        await prisma.payment.updateMany({
          where: {
            stripePaymentIntentRef: piId,
            status: PrismaPaymentStatus.SUCCEEDED,
          },
          data: {
            status: PrismaPaymentStatus.REFUNDED,
            refundedAt: new Date(),
          },
        });
      }
      break;
    }

    case "invoice.paid": {
      const invoice = event.data.object as Stripe.Invoice;
      const customerId = resolveStripeCustomerId(invoice.customer);
      const invoiceSubId = extractStripeSubscriptionId(
        invoice.parent?.subscription_details?.subscription,
      );
      const subscriber = await findSubscriberByStripeIds(
        customerId,
        invoiceSubId,
      );
      if (!subscriber) {
        break;
      }

      const periodEndUnix = invoice.lines?.data?.[0]?.period?.end;
      const subscriptionEndsAt = periodEndUnix
        ? new Date(periodEndUnix * 1000)
        : new Date(Date.now() + 30 * DAY_MS);
      const amountDecimal = new Prisma.Decimal(
        ((invoice.amount_paid ?? 0) / 100).toFixed(2),
      );
      const currency = (invoice.currency ?? "try").toUpperCase();
      const paymentType =
        subscriber.role === PrismaUserRole.DEALER
          ? PrismaPaymentType.DEALER_SUBSCRIPTION
          : PrismaPaymentType.INDIVIDUAL_SUBSCRIPTION;
      const planName =
        subscriber.role === PrismaUserRole.DEALER
          ? "Dealer Pro"
          : "Individual Pro";

      const notification = await prisma.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: subscriber.userId },
          data: {
            subscriptionStatus: PrismaSubscriptionStatus.ACTIVE,
            subscriptionEndsAt,
            ...(invoiceSubId ? { stripeSubscriptionId: invoiceSubId } : {}),
            subscriptionCancelAtPeriodEnd: false,
            subscriptionReminderSentFor: null,
          },
        });

        if (subscriber.dealerProfileId) {
          await tx.dealerProfile.update({
            where: { id: subscriber.dealerProfileId },
            data: {
              subscriptionStatus: PrismaSubscriptionStatus.ACTIVE,
              subscriptionEndsAt,
            },
          });
        }

        if (invoice.id) {
          await tx.payment.upsert({
            where: { stripePaymentIntentId: invoice.id },
            update: {
              amount: amountDecimal,
              currency,
              status: PrismaPaymentStatus.SUCCEEDED,
            },
            create: {
              userId: subscriber.userId,
              stripePaymentIntentId: invoice.id,
              amount: amountDecimal,
              currency,
              type: paymentType,
              status: PrismaPaymentStatus.SUCCEEDED,
            },
          });
        }

        if (invoice.billing_reason !== "subscription_cycle") {
          return null;
        }

        return createNotificationInTx(tx, {
          userId: subscriber.userId,
          type: NotificationType.SUBSCRIPTION_RENEWED,
          title: `${planName} renewed`,
          message: `Your ${planName} monthly subscription was automatically renewed (₺${Number(amountDecimal).toLocaleString("tr-TR")} ${currency}) and is active through ${formatShortDate(subscriptionEndsAt)}.`,
          actionUrl: "/dashboard?tab=billing",
          metadata: {
            plan: planName,
            endsAt: subscriptionEndsAt.toISOString(),
            amount: Number(amountDecimal),
          },
        });
      });

      if (notification) {
        void publishCreatedNotification(subscriber.userId, notification);
      }
      break;
    }

    case "invoice.payment_failed": {
      const invoice = event.data.object as Stripe.Invoice;
      const customerId = resolveStripeCustomerId(invoice.customer);
      const invoiceSubId = extractStripeSubscriptionId(
        invoice.parent?.subscription_details?.subscription,
      );
      const subscriber = await findSubscriberByStripeIds(
        customerId,
        invoiceSubId,
      );
      if (!subscriber) {
        break;
      }

      const subIdToCancel = invoiceSubId ?? subscriber.stripeSubscriptionId;
      if (
        subIdToCancel &&
        subIdToCancel.startsWith("sub_") &&
        !subIdToCancel.startsWith("sub_seed_")
      ) {
        try {
          await stripe.subscriptions.cancel(subIdToCancel);
        } catch {
          // Subscription may already be canceled in Stripe
        }
      }

      const amountDecimal = new Prisma.Decimal(
        ((invoice.amount_due ?? 0) / 100).toFixed(2),
      );
      const currency = (invoice.currency ?? "try").toUpperCase();
      const paymentType =
        subscriber.role === PrismaUserRole.DEALER
          ? PrismaPaymentType.DEALER_SUBSCRIPTION
          : PrismaPaymentType.INDIVIDUAL_SUBSCRIPTION;
      const planName =
        subscriber.role === PrismaUserRole.DEALER
          ? "Dealer Pro"
          : "Individual Pro";

      const notification = await prisma.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: subscriber.userId },
          data: {
            subscriptionStatus: PrismaSubscriptionStatus.PAST_DUE,
            stripeSubscriptionId: null,
            subscriptionCancelAtPeriodEnd: false,
            subscriptionEndsAt: new Date(),
          },
        });

        if (subscriber.dealerProfileId) {
          await tx.dealerProfile.update({
            where: { id: subscriber.dealerProfileId },
            data: {
              subscriptionStatus: PrismaSubscriptionStatus.PAST_DUE,
              subscriptionEndsAt: new Date(),
            },
          });
        }

        if (invoice.id) {
          await tx.payment.upsert({
            where: { stripePaymentIntentId: invoice.id },
            update: {
              amount: amountDecimal,
              currency,
              status: PrismaPaymentStatus.FAILED,
            },
            create: {
              userId: subscriber.userId,
              stripePaymentIntentId: invoice.id,
              amount: amountDecimal,
              currency,
              type: paymentType,
              status: PrismaPaymentStatus.FAILED,
            },
          });
        }

        return createNotificationInTx(tx, {
          userId: subscriber.userId,
          type: NotificationType.SUBSCRIPTION_PAYMENT_FAILED,
          title: `${planName} renewal failed`,
          message: `We could not charge your payment method for ${planName}, so your subscription was not refreshed and auto-renewal has been stopped. Existing adverts remain live for their current window; resubscribe anytime in Billing with an updated card.`,
          actionUrl: "/dashboard?tab=billing",
          metadata: {
            plan: planName,
            amountDue: Number(amountDecimal),
          },
        });
      });

      void publishCreatedNotification(subscriber.userId, notification);
      break;
    }

    case "customer.subscription.updated": {
      const subscription = event.data.object as Stripe.Subscription;
      const customerId = resolveStripeCustomerId(subscription.customer);
      const subscriber = await findSubscriberByStripeIds(
        customerId,
        subscription.id,
      );
      if (!subscriber) {
        break;
      }

      const periodEndUnix = subscription.items?.data?.[0]?.current_period_end;
      const nextEndsAt = periodEndUnix ? new Date(periodEndUnix * 1000) : null;
      const mappedStatus: PrismaSubscriptionStatus =
        subscription.status === "active" || subscription.status === "trialing"
          ? PrismaSubscriptionStatus.ACTIVE
          : subscription.status === "past_due" ||
              subscription.status === "unpaid"
            ? PrismaSubscriptionStatus.PAST_DUE
            : PrismaSubscriptionStatus.CANCELED;

      await prisma.$transaction([
        prisma.user.update({
          where: { id: subscriber.userId },
          data: {
            subscriptionStatus: mappedStatus,
            ...(nextEndsAt ? { subscriptionEndsAt: nextEndsAt } : {}),
            stripeSubscriptionId:
              mappedStatus === PrismaSubscriptionStatus.ACTIVE
                ? subscription.id
                : null,
            subscriptionCancelAtPeriodEnd: Boolean(
              subscription.cancel_at_period_end,
            ),
          },
        }),
        ...(subscriber.dealerProfileId
          ? [
              prisma.dealerProfile.update({
                where: { id: subscriber.dealerProfileId },
                data: {
                  subscriptionStatus: mappedStatus,
                  ...(nextEndsAt ? { subscriptionEndsAt: nextEndsAt } : {}),
                },
              }),
            ]
          : []),
      ]);
      break;
    }

    case "customer.subscription.deleted": {
      const subscription = event.data.object as Stripe.Subscription;
      const customerId = resolveStripeCustomerId(subscription.customer);
      const subscriber = await findSubscriberByStripeIds(
        customerId,
        subscription.id,
      );
      if (!subscriber) {
        break;
      }

      // If already marked PAST_DUE by invoice.payment_failed, preserve PAST_DUE and avoid duplicate notification
      if (subscriber.subscriptionStatus === PrismaSubscriptionStatus.PAST_DUE) {
        break;
      }

      const planName =
        subscriber.role === PrismaUserRole.DEALER
          ? "Dealer Pro"
          : "Individual Pro";

      const notification = await prisma.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: subscriber.userId },
          data: {
            subscriptionStatus: PrismaSubscriptionStatus.CANCELED,
            stripeSubscriptionId: null,
            subscriptionCancelAtPeriodEnd: false,
          },
        });

        if (subscriber.dealerProfileId) {
          await tx.dealerProfile.update({
            where: { id: subscriber.dealerProfileId },
            data: {
              subscriptionStatus: PrismaSubscriptionStatus.CANCELED,
            },
          });
        }

        return createNotificationInTx(tx, {
          userId: subscriber.userId,
          type: NotificationType.SUBSCRIPTION_EXPIRED,
          title: `${planName} subscription ended`,
          message: `Your ${planName} subscription has ended. Existing published adverts stay live for their remaining window; new submissions use standard pricing until you resubscribe.`,
          actionUrl: "/dashboard?tab=billing",
          metadata: {
            plan: planName,
          },
        });
      });

      void publishCreatedNotification(subscriber.userId, notification);
      break;
    }

    default:
      break;
  }

  return { received: true };
}
