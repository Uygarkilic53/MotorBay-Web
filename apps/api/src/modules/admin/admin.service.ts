import {
  DealerVerificationStatus as PrismaDealerVerificationStatus,
  ListingStatus as PrismaListingStatus,
  PaymentStatus as PrismaPaymentStatus,
  Prisma,
  UserRole as PrismaUserRole,
} from "@prisma/client";
import {
  BOOST_DURATION_DAYS,
  LISTING_DURATION_DAYS,
  ListingStatus,
  NotificationType,
  resolveBrandLogoUrl,
  type AdminAuditAction,
  type AdminAuditLogDto,
  type AdminAuditLogQueryInput,
  type AdminAuditTargetType,
  type AdminBulkListingStatusInput,
  type AdminBulkListingStatusResultDto,
  type AdminDealerDto,
  type AdminDealerQueryInput,
  type AdminListingDetailDto,
  type AdminListingQueryInput,
  type AdminListingSummaryDto,
  type AdminOverviewDto,
  type AdminPaymentDto,
  type AdminPaymentQueryInput,
  type AdminRejectDealerInput,
  type AdminToggleFeaturedInput,
  type AdminUpdateListingStatusInput,
  type AdminUpdateUserRoleInput,
  type AdminUpdateUserStatusInput,
  type AdminUserDto,
  type AdminUserQueryInput,
  type AdminVerifyDealerInput,
  type BodyType,
  type BrandDto,
  type CatalogBrandInput,
  type CatalogImportResultDto,
  type CatalogModelInput,
  type CatalogTrimInput,
  type DealerVerificationStatus,
  type ExternalBrandCandidateDto,
  type ExternalCatalogBrandsQueryInput,
  type ExternalCatalogModelsQueryInput,
  type ExternalCatalogProvidersResponseDto,
  type ExternalCatalogTrimsQueryInput,
  type ExternalModelCandidateDto,
  type ExternalTrimCandidateDto,
  type FuelType,
  type ImportCatalogBrandsInput,
  type ImportCatalogModelsInput,
  type ImportCatalogTrimsInput,
  type ModelDto,
  type PaginatedAdminAuditLogsResponse,
  type PaginatedAdminDealersResponse,
  type PaginatedAdminListingsResponse,
  type PaginatedAdminPaymentsResponse,
  type PaginatedAdminUsersResponse,
  type PaymentStatus,
  type PaymentType,
  type SubscriptionStatus,
  type Transmission,
  type TrimDto,
  type UpdateCatalogModelInput,
  type UpdateCatalogTrimInput,
  type UserRole,
} from "@repo/shared";
import { destroyCloudinaryImage } from "../../config/cloudinary.js";
import { prisma } from "../../config/prisma.js";
import { invalidateAuthUserCache } from "../../middlewares/auth.middleware.js";
import { AppError } from "../../middlewares/error-handler.js";
import {
  fetchCachedExternalBrands,
  fetchCachedExternalModels,
  fetchCachedExternalTrims,
  getCatalogProvidersInfo,
  resolveCatalogProvider,
} from "../../providers/catalog/index.js";
import { toDealerProfileDto } from "../auth/auth.utils.js";
import { revokeAllUserRefreshTokens } from "../auth/refresh-token.store.js";
import {
  invalidateBrandsCache,
  invalidateModelsCache,
  invalidateTrimsCache,
} from "../catalog/catalog.service.js";
import { invalidatePublicDealersCache } from "../dealers/dealers.service.js";
import {
  listingInclude,
  syncListingEmbeddingInTx,
  toListingDto,
} from "../listings/listings.utils.js";
import {
  createNotificationInTx,
  publishCreatedNotification,
} from "../notifications/index.js";
import { triggerListingEmbeddingSync } from "../ai/ai.embeddings.js";
import {
  cancelIndividualProWithProratedRefund,
  refundPaymentById,
  turnOffSubscriptionAutoRenewal,
} from "../payments/payments.service.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_FEATURED_DURATION_MS = BOOST_DURATION_DAYS * DAY_MS;

const TURKISH_CHAR_MAP: Record<string, string> = {
  ç: "c",
  Ç: "c",
  ğ: "g",
  Ğ: "g",
  ı: "i",
  İ: "i",
  ö: "o",
  Ö: "o",
  ş: "s",
  Ş: "s",
  ü: "u",
  Ü: "u",
};

function slugifyCatalogName(name: string): string {
  const transliterated = name.replace(
    /[çÇğĞıİöÖşŞüÜ]/g,
    (char) => TURKISH_CHAR_MAP[char] ?? char,
  );

  const slug = transliterated
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

  if (!slug) {
    throw new AppError(
      "Name must contain at least one alphanumeric character",
      400,
      "INVALID_CATALOG_NAME",
    );
  }

  return slug;
}

function buildPagination(total: number, page: number, limit: number) {
  return {
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

const adminListingDetailInclude = {
  ...listingInclude,
  seller: {
    select: {
      id: true,
      fullName: true,
      email: true,
      phone: true,
      role: true,
      isActive: true,
      dealerProfile: {
        select: {
          id: true,
          companyName: true,
          slug: true,
          taxNumber: true,
          logoUrl: true,
          city: true,
          district: true,
          address: true,
          isVerified: true,
          subscriptionStatus: true,
        },
      },
    },
  },
} satisfies Prisma.ListingInclude;

function toAdminListingDetailDto(
  row: Prisma.ListingGetPayload<{ include: typeof adminListingDetailInclude }>,
): AdminListingDetailDto {
  const base = toListingDto(row);
  return {
    ...base,
    seller: {
      ...base.seller,
      email: row.seller.email,
      dealerProfile: row.seller.dealerProfile
        ? {
            id: row.seller.dealerProfile.id,
            companyName: row.seller.dealerProfile.companyName,
            slug: row.seller.dealerProfile.slug,
            taxNumber: row.seller.dealerProfile.taxNumber,
            logoUrl: row.seller.dealerProfile.logoUrl,
            city: row.seller.dealerProfile.city,
            district: row.seller.dealerProfile.district,
            address: row.seller.dealerProfile.address,
            isVerified: row.seller.dealerProfile.isVerified,
            subscriptionStatus: row.seller.dealerProfile
              .subscriptionStatus as SubscriptionStatus,
          }
        : null,
    },
  };
}

function toAdminAuditLogDto(row: {
  id: string;
  adminId: string;
  action: string;
  targetType: string;
  targetId: string;
  metadata: Prisma.JsonValue | null;
  createdAt: Date;
  admin: { id: string; fullName: string; email: string };
}): AdminAuditLogDto {
  const metadata =
    row.metadata &&
    typeof row.metadata === "object" &&
    !Array.isArray(row.metadata)
      ? (row.metadata as Record<string, unknown>)
      : null;

  return {
    id: row.id,
    adminId: row.adminId,
    admin: row.admin,
    action: row.action,
    targetType: row.targetType,
    targetId: row.targetId,
    metadata,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function logAdminAction(
  adminId: string,
  action: AdminAuditAction,
  targetType: AdminAuditTargetType,
  targetId: string,
  metadata?: Prisma.InputJsonObject,
  tx?: Prisma.TransactionClient,
): Promise<void> {
  const client = tx ?? prisma;
  await client.adminAuditLog.create({
    data: {
      adminId,
      action,
      targetType,
      targetId,
      ...(metadata !== undefined ? { metadata } : {}),
    },
  });
}

// -----------------------------------------------------------------------------
// Overview & Audit Logs
// -----------------------------------------------------------------------------

export async function getAdminOverview(): Promise<AdminOverviewDto> {
  const [
    pendingListings,
    publishedListings,
    pendingDealers,
    verifiedDealers,
    totalUsers,
    succeededRevenueAgg,
    recentAuditRows,
  ] = await Promise.all([
    prisma.listing.count({ where: { status: PrismaListingStatus.PENDING } }),
    prisma.listing.count({ where: { status: PrismaListingStatus.PUBLISHED } }),
    prisma.dealerProfile.count({
      where: { verificationStatus: PrismaDealerVerificationStatus.PENDING },
    }),
    prisma.dealerProfile.count({
      where: { verificationStatus: PrismaDealerVerificationStatus.VERIFIED },
    }),
    prisma.user.count(),
    prisma.payment.aggregate({
      where: {
        status: PrismaPaymentStatus.SUCCEEDED,
        currency: "TRY",
      },
      _sum: { amount: true },
    }),
    prisma.adminAuditLog.findMany({
      take: 10,
      orderBy: [{ createdAt: "desc" }],
      include: {
        admin: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
      },
    }),
  ]);

  return {
    pendingListings,
    publishedListings,
    pendingDealers,
    verifiedDealers,
    totalUsers,
    succeededRevenueTRY: Number(succeededRevenueAgg._sum.amount ?? 0),
    recentAuditLogs: recentAuditRows.map(toAdminAuditLogDto),
  };
}

export async function listAdminAuditLogs(
  query: AdminAuditLogQueryInput,
): Promise<PaginatedAdminAuditLogsResponse> {
  const where: Prisma.AdminAuditLogWhereInput = {};

  if (query.targetType) {
    where.targetType = query.targetType;
  }
  if (query.action) {
    where.action = query.action;
  }

  const page = query.page;
  const limit = query.limit;
  const skip = (page - 1) * limit;

  const [rows, total] = await Promise.all([
    prisma.adminAuditLog.findMany({
      where,
      include: {
        admin: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
      },
      orderBy: [{ createdAt: "desc" }],
      skip,
      take: limit,
    }),
    prisma.adminAuditLog.count({ where }),
  ]);

  return {
    items: rows.map(toAdminAuditLogDto),
    pagination: buildPagination(total, page, limit),
  };
}

// -----------------------------------------------------------------------------
// Listing Moderation
// -----------------------------------------------------------------------------

export async function listAdminListings(
  query: AdminListingQueryInput,
): Promise<PaginatedAdminListingsResponse> {
  const where: Prisma.ListingWhereInput = {};

  if (query.status) {
    where.status = query.status as PrismaListingStatus;
  }

  if (query.search) {
    where.OR = [
      { title: { contains: query.search, mode: "insensitive" } },
      { slug: { contains: query.search, mode: "insensitive" } },
      { seller: { email: { contains: query.search, mode: "insensitive" } } },
      { seller: { fullName: { contains: query.search, mode: "insensitive" } } },
      {
        seller: {
          dealerProfile: {
            is: {
              companyName: { contains: query.search, mode: "insensitive" },
            },
          },
        },
      },
    ];
  }

  const page = query.page;
  const limit = query.limit;
  const skip = (page - 1) * limit;

  const [rows, total] = await Promise.all([
    prisma.listing.findMany({
      where,
      select: {
        id: true,
        title: true,
        slug: true,
        price: true,
        currency: true,
        year: true,
        mileage: true,
        city: true,
        district: true,
        status: true,
        publishedAt: true,
        expiresAt: true,
        pendingFeaturedBoost: true,
        isFeatured: true,
        featuredUntil: true,
        rejectionReason: true,
        viewsCount: true,
        createdAt: true,
        updatedAt: true,
        brand: { select: { id: true, name: true, slug: true, logoUrl: true } },
        model: { select: { id: true, brandId: true, name: true, slug: true } },
        trim: { select: { id: true, modelId: true, name: true, slug: true } },
        images: {
          select: { url: true, isCover: true, displayOrder: true },
          orderBy: [{ isCover: "desc" }, { displayOrder: "asc" }],
          take: 1,
        },
        seller: {
          select: {
            id: true,
            fullName: true,
            email: true,
            phone: true,
            role: true,
            dealerProfile: {
              select: {
                id: true,
                companyName: true,
                slug: true,
                isVerified: true,
              },
            },
          },
        },
      },
      orderBy: [{ createdAt: "desc" }],
      skip,
      take: limit,
    }),
    prisma.listing.count({ where }),
  ]);

  const nowMs = Date.now();
  const items: AdminListingSummaryDto[] = rows.map((row) => {
    const hasActiveFeature =
      row.isFeatured &&
      (!row.featuredUntil || row.featuredUntil.getTime() > nowMs);
    return {
      id: row.id,
      title: row.title,
      slug: row.slug,
      price: Number(row.price),
      currency: row.currency,
      year: row.year,
      mileage: row.mileage,
      city: row.city,
      district: row.district,
      status: row.status as ListingStatus,
      publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
      expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
      pendingFeaturedBoost: row.pendingFeaturedBoost,
      isFeatured: hasActiveFeature,
      featuredUntil:
        hasActiveFeature && row.featuredUntil
          ? row.featuredUntil.toISOString()
          : null,
      rejectionReason: row.rejectionReason ?? null,
      viewsCount: row.viewsCount,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      coverImageUrl: row.images[0]?.url ?? null,
      brand: {
        id: row.brand.id,
        name: row.brand.name,
        slug: row.brand.slug,
        logoUrl: resolveBrandLogoUrl(row.brand.slug, row.brand.logoUrl),
      },
      model: row.model,
      trim: row.trim,
      seller: {
        id: row.seller.id,
        fullName: row.seller.fullName,
        email: row.seller.email,
        phone: row.seller.phone,
        role: row.seller.role as UserRole,
        dealerProfile: row.seller.dealerProfile,
      },
    };
  });

  return {
    items,
    pagination: buildPagination(total, page, limit),
  };
}

export async function getAdminListingById(
  listingId: string,
): Promise<AdminListingDetailDto> {
  const row = await prisma.listing.findUnique({
    where: { id: listingId },
    include: adminListingDetailInclude,
  });

  if (!row) {
    throw new AppError("Listing not found", 404, "LISTING_NOT_FOUND");
  }

  return toAdminListingDetailDto(row);
}

export async function moderateListingStatus(
  adminId: string,
  listingId: string,
  input: AdminUpdateListingStatusInput,
): Promise<AdminListingDetailDto> {
  const existing = await prisma.listing.findUnique({
    where: { id: listingId },
    select: {
      id: true,
      title: true,
      slug: true,
      status: true,
      sellerId: true,
      pendingFeaturedBoost: true,
      activeSubmissionPaymentId: true,
      isFeatured: true,
      featuredUntil: true,
      expiresAt: true,
    },
  });

  if (!existing) {
    throw new AppError("Listing not found", 404, "LISTING_NOT_FOUND");
  }

  const isApproving = input.status === ListingStatus.PUBLISHED;
  const trimmedReason =
    !isApproving && input.rejectionReason ? input.rejectionReason.trim() : null;

  const refund =
    !isApproving &&
    existing.status === PrismaListingStatus.PENDING &&
    existing.activeSubmissionPaymentId
      ? await refundPaymentById(
          existing.activeSubmissionPaymentId,
          "admin_rejected",
        )
      : { refunded: false, amount: null, currency: null, refundId: null };

  const now = new Date();
  const activateBoost = isApproving && existing.pendingFeaturedBoost;
  const durationDays =
    LISTING_DURATION_DAYS + (activateBoost ? BOOST_DURATION_DAYS : 0);
  const nextExpiresAt = new Date(now.getTime() + durationDays * DAY_MS);
  const nextFeaturedUntil = activateBoost
    ? new Date(now.getTime() + BOOST_DURATION_DAYS * DAY_MS)
    : existing.isFeatured
      ? existing.featuredUntil
      : null;

  const { listing: updated, notification } = await prisma.$transaction(
    async (tx) => {
      const listing = await tx.listing.update({
        where: { id: listingId },
        data: isApproving
          ? {
              status: input.status as PrismaListingStatus,
              rejectionReason: null,
              publishedAt: now,
              expiresAt: nextExpiresAt,
              isFeatured: activateBoost ? true : existing.isFeatured,
              featuredUntil: nextFeaturedUntil,
              pendingFeaturedBoost: false,
              activeSubmissionPaymentId: null,
            }
          : {
              status: input.status as PrismaListingStatus,
              rejectionReason: trimmedReason,
              pendingFeaturedBoost: false,
              activeSubmissionPaymentId: null,
              isFeatured: false,
              featuredUntil: null,
            },
        include: adminListingDetailInclude,
      });

      await logAdminAction(
        adminId,
        isApproving ? "LISTING_APPROVED" : "LISTING_REJECTED",
        "LISTING",
        listingId,
        {
          title: existing.title,
          slug: existing.slug,
          previousStatus: existing.status,
          ...(isApproving
            ? {
                expiresAt: nextExpiresAt.toISOString(),
                boostActivated: activateBoost,
              }
            : {}),
          ...(trimmedReason ? { rejectionReason: trimmedReason } : {}),
          ...(refund.refunded
            ? {
                refunded: true,
                refundedAmount: refund.amount,
                ...(refund.refundId ? { refundId: refund.refundId } : {}),
              }
            : {}),
        },
        tx,
      );

      const approvedMessage = activateBoost
        ? `Great news! Your listing "${existing.title}" is now live for ${durationDays} days with a ${BOOST_DURATION_DAYS}-day Featured Boost.`
        : `Great news! Your listing "${existing.title}" is now live on MotorBay for ${durationDays} days.`;
      const refundNote =
        refund.refunded && refund.amount !== null
          ? ` Your payment of ₺${refund.amount.toLocaleString("tr-TR")} ${refund.currency ?? "TRY"} has been refunded automatically.`
          : "";

      const createdNotification = await createNotificationInTx(tx, {
        userId: existing.sellerId,
        type: isApproving
          ? NotificationType.LISTING_APPROVED
          : NotificationType.LISTING_REJECTED,
        title: isApproving
          ? "Listing approved & published"
          : refund.refunded
            ? "Listing rejected & refunded"
            : "Listing needs changes",
        message: isApproving
          ? approvedMessage
          : `Your listing "${existing.title}" was returned to draft. Moderator note: ${trimmedReason ?? "Please review and resubmit."}${refundNote}`,
        actionUrl: isApproving
          ? `/listings/${existing.slug}`
          : `/dashboard?tab=listings&edit=${listingId}`,
        metadata: {
          listingId,
          listingSlug: existing.slug,
          listingTitle: existing.title,
          ...(trimmedReason ? { rejectionReason: trimmedReason } : {}),
          ...(refund.refunded
            ? {
                refunded: true,
                refundedAmount: refund.amount,
                ...(refund.refundId ? { refundId: refund.refundId } : {}),
              }
            : {}),
        },
      });

      return { listing, notification: createdNotification };
    },
  );

  void publishCreatedNotification(existing.sellerId, notification);
  await invalidatePublicDealersCache();

  if (updated.status === PrismaListingStatus.PUBLISHED) {
    triggerListingEmbeddingSync(updated.id);
  }

  return toAdminListingDetailDto(updated);
}

export async function bulkModerateListingStatus(
  adminId: string,
  input: AdminBulkListingStatusInput,
): Promise<AdminBulkListingStatusResultDto> {
  const uniqueIds = Array.from(new Set(input.listingIds));
  const isApproving = input.status === ListingStatus.PUBLISHED;
  const trimmedReason =
    !isApproving && input.rejectionReason ? input.rejectionReason.trim() : null;

  const existingRows = await prisma.listing.findMany({
    where: { id: { in: uniqueIds } },
    select: {
      id: true,
      title: true,
      slug: true,
      status: true,
      sellerId: true,
      pendingFeaturedBoost: true,
      activeSubmissionPaymentId: true,
      isFeatured: true,
      featuredUntil: true,
    },
  });

  const existingMap = new Map(existingRows.map((row) => [row.id, row]));
  const succeeded: AdminBulkListingStatusResultDto["succeeded"] = [];
  const failed: AdminBulkListingStatusResultDto["failed"] = [];

  for (const listingId of uniqueIds) {
    const existing = existingMap.get(listingId);
    if (!existing) {
      failed.push({
        id: listingId,
        code: "LISTING_NOT_FOUND",
        message: "Listing not found",
      });
      continue;
    }

    try {
      const refund =
        !isApproving &&
        existing.status === PrismaListingStatus.PENDING &&
        existing.activeSubmissionPaymentId
          ? await refundPaymentById(
              existing.activeSubmissionPaymentId,
              "admin_rejected_bulk",
            )
          : { refunded: false, amount: null, currency: null, refundId: null };

      const now = new Date();
      const activateBoost = isApproving && existing.pendingFeaturedBoost;
      const durationDays =
        LISTING_DURATION_DAYS + (activateBoost ? BOOST_DURATION_DAYS : 0);
      const nextExpiresAt = new Date(now.getTime() + durationDays * DAY_MS);
      const nextFeaturedUntil = activateBoost
        ? new Date(now.getTime() + BOOST_DURATION_DAYS * DAY_MS)
        : existing.isFeatured
          ? existing.featuredUntil
          : null;

      const notification = await prisma.$transaction(async (tx) => {
        await tx.listing.update({
          where: { id: listingId },
          data: isApproving
            ? {
                status: input.status as PrismaListingStatus,
                rejectionReason: null,
                publishedAt: now,
                expiresAt: nextExpiresAt,
                isFeatured: activateBoost ? true : existing.isFeatured,
                featuredUntil: nextFeaturedUntil,
                pendingFeaturedBoost: false,
                activeSubmissionPaymentId: null,
              }
            : {
                status: input.status as PrismaListingStatus,
                rejectionReason: trimmedReason,
                pendingFeaturedBoost: false,
                activeSubmissionPaymentId: null,
                isFeatured: false,
                featuredUntil: null,
              },
        });

        await logAdminAction(
          adminId,
          isApproving ? "LISTING_APPROVED" : "LISTING_REJECTED",
          "LISTING",
          listingId,
          {
            title: existing.title,
            slug: existing.slug,
            previousStatus: existing.status,
            bulk: true,
            ...(isApproving
              ? {
                  expiresAt: nextExpiresAt.toISOString(),
                  boostActivated: activateBoost,
                }
              : {}),
            ...(trimmedReason ? { rejectionReason: trimmedReason } : {}),
            ...(refund.refunded
              ? {
                  refunded: true,
                  refundedAmount: refund.amount,
                  ...(refund.refundId ? { refundId: refund.refundId } : {}),
                }
              : {}),
          },
          tx,
        );

        const approvedMessage = activateBoost
          ? `Great news! Your listing "${existing.title}" is now live for ${durationDays} days with a ${BOOST_DURATION_DAYS}-day Featured Boost.`
          : `Great news! Your listing "${existing.title}" is now live on MotorBay for ${durationDays} days.`;
        const refundNote =
          refund.refunded && refund.amount !== null
            ? ` Your payment of ₺${refund.amount.toLocaleString("tr-TR")} ${refund.currency ?? "TRY"} has been refunded automatically.`
            : "";

        return createNotificationInTx(tx, {
          userId: existing.sellerId,
          type: isApproving
            ? NotificationType.LISTING_APPROVED
            : NotificationType.LISTING_REJECTED,
          title: isApproving
            ? "Listing approved & published"
            : refund.refunded
              ? "Listing rejected & refunded"
              : "Listing needs changes",
          message: isApproving
            ? approvedMessage
            : `Your listing "${existing.title}" was returned to draft. Moderator note: ${trimmedReason ?? "Please review and resubmit."}${refundNote}`,
          actionUrl: isApproving
            ? `/listings/${existing.slug}`
            : `/dashboard?tab=listings&edit=${listingId}`,
          metadata: {
            listingId,
            listingSlug: existing.slug,
            listingTitle: existing.title,
            ...(trimmedReason ? { rejectionReason: trimmedReason } : {}),
            ...(refund.refunded
              ? {
                  refunded: true,
                  refundedAmount: refund.amount,
                  ...(refund.refundId ? { refundId: refund.refundId } : {}),
                }
              : {}),
          },
        });
      });

      void publishCreatedNotification(existing.sellerId, notification);

      succeeded.push({
        id: listingId,
        title: existing.title,
        status: input.status,
      });
    } catch (error) {
      failed.push({
        id: listingId,
        code: "UPDATE_FAILED",
        message:
          error instanceof Error ? error.message : "Failed to update listing",
      });
    }
  }

  if (succeeded.length > 0) {
    await invalidatePublicDealersCache();
  }

  if (
    input.status === ListingStatus.PUBLISHED &&
    succeeded.length > 0
  ) {
    triggerListingEmbeddingSync();
  }

  return { succeeded, failed };
}

export async function toggleListingFeatured(
  adminId: string,
  listingId: string,
  input: AdminToggleFeaturedInput,
): Promise<AdminListingDetailDto> {
  const existing = await prisma.listing.findUnique({
    where: { id: listingId },
    select: { id: true, title: true, slug: true },
  });

  if (!existing) {
    throw new AppError("Listing not found", 404, "LISTING_NOT_FOUND");
  }

  const featuredUntil = input.isFeatured
    ? input.featuredUntil
      ? new Date(input.featuredUntil)
      : new Date(Date.now() + DEFAULT_FEATURED_DURATION_MS)
    : null;

  const updated = await prisma.$transaction(async (tx) => {
    const listing = await tx.listing.update({
      where: { id: listingId },
      data: {
        isFeatured: input.isFeatured,
        featuredUntil,
      },
      include: adminListingDetailInclude,
    });

    await logAdminAction(
      adminId,
      "LISTING_FEATURED_TOGGLED",
      "LISTING",
      listingId,
      {
        title: existing.title,
        slug: existing.slug,
        isFeatured: input.isFeatured,
        featuredUntil: featuredUntil ? featuredUntil.toISOString() : null,
      },
      tx,
    );

    return listing;
  });

  return toAdminListingDetailDto(updated);
}

export async function deleteListingByAdmin(
  adminId: string,
  listingId: string,
): Promise<void> {
  const existing = await prisma.listing.findUnique({
    where: { id: listingId },
    select: {
      id: true,
      title: true,
      slug: true,
      sellerId: true,
      status: true,
      activeSubmissionPaymentId: true,
      images: {
        select: { id: true, publicId: true },
      },
    },
  });

  if (!existing) {
    throw new AppError("Listing not found", 404, "LISTING_NOT_FOUND");
  }

  const refund =
    existing.status === PrismaListingStatus.PENDING &&
    existing.activeSubmissionPaymentId
      ? await refundPaymentById(
          existing.activeSubmissionPaymentId,
          "admin_deleted_pending",
        )
      : { refunded: false, amount: null, currency: null, refundId: null };

  await Promise.allSettled(
    existing.images.map((img) => destroyCloudinaryImage(img.publicId)),
  );

  const notification = await prisma.$transaction(async (tx) => {
    await tx.listing.delete({ where: { id: listingId } });

    await logAdminAction(
      adminId,
      "LISTING_DELETED",
      "LISTING",
      listingId,
      {
        title: existing.title,
        slug: existing.slug,
        sellerId: existing.sellerId,
        deletedImages: existing.images.length,
        ...(refund.refunded
          ? {
              refunded: true,
              refundedAmount: refund.amount,
              ...(refund.refundId ? { refundId: refund.refundId } : {}),
            }
          : {}),
      },
      tx,
    );

    const refundNote =
      refund.refunded && refund.amount !== null
        ? ` Your payment of ₺${refund.amount.toLocaleString("tr-TR")} ${refund.currency ?? "TRY"} has been refunded automatically.`
        : "";

    return createNotificationInTx(tx, {
      userId: existing.sellerId,
      type: NotificationType.LISTING_DELETED,
      title: refund.refunded
        ? "Listing removed & refunded"
        : "Listing removed by moderator",
      message: `Your listing "${existing.title}" was permanently removed by an administrator.${refundNote}`,
      actionUrl: "/dashboard?tab=listings",
      metadata: {
        listingId,
        listingTitle: existing.title,
        ...(refund.refunded
          ? {
              refunded: true,
              refundedAmount: refund.amount,
              ...(refund.refundId ? { refundId: refund.refundId } : {}),
            }
          : {}),
      },
    });
  });

  void publishCreatedNotification(existing.sellerId, notification);
  await invalidatePublicDealersCache();
}

// -----------------------------------------------------------------------------
// Dealer Verification
// -----------------------------------------------------------------------------

async function getDealerListingCounts(
  userIds: string[],
): Promise<{ activeMap: Map<string, number>; totalMap: Map<string, number> }> {
  const activeMap = new Map<string, number>();
  const totalMap = new Map<string, number>();

  if (userIds.length === 0) {
    return { activeMap, totalMap };
  }

  const [activeGroups, totalGroups] = await Promise.all([
    prisma.listing.groupBy({
      by: ["sellerId"],
      where: {
        sellerId: { in: userIds },
        status: PrismaListingStatus.PUBLISHED,
      },
      _count: { _all: true },
    }),
    prisma.listing.groupBy({
      by: ["sellerId"],
      where: {
        sellerId: { in: userIds },
      },
      _count: { _all: true },
    }),
  ]);

  for (const row of activeGroups) {
    activeMap.set(row.sellerId, row._count._all);
  }
  for (const row of totalGroups) {
    totalMap.set(row.sellerId, row._count._all);
  }

  return { activeMap, totalMap };
}

export async function listAdminDealers(
  query: AdminDealerQueryInput,
): Promise<PaginatedAdminDealersResponse> {
  const where: Prisma.DealerProfileWhereInput = {};

  if (query.verified === "pending") {
    where.verificationStatus = PrismaDealerVerificationStatus.PENDING;
  } else if (query.verified === "verified") {
    where.verificationStatus = PrismaDealerVerificationStatus.VERIFIED;
  } else if (query.verified === "rejected") {
    where.verificationStatus = PrismaDealerVerificationStatus.REJECTED;
  }

  if (query.search) {
    where.OR = [
      { companyName: { contains: query.search, mode: "insensitive" } },
      { taxNumber: { contains: query.search, mode: "insensitive" } },
      { city: { contains: query.search, mode: "insensitive" } },
      { district: { contains: query.search, mode: "insensitive" } },
      { user: { email: { contains: query.search, mode: "insensitive" } } },
      { user: { fullName: { contains: query.search, mode: "insensitive" } } },
    ];
  }

  const page = query.page;
  const limit = query.limit;
  const skip = (page - 1) * limit;

  const [dealers, total] = await Promise.all([
    prisma.dealerProfile.findMany({
      where,
      include: {
        user: {
          select: {
            id: true,
            email: true,
            fullName: true,
            phone: true,
            isActive: true,
          },
        },
      },
      orderBy: [{ isVerified: "asc" }, { createdAt: "desc" }],
      skip,
      take: limit,
    }),
    prisma.dealerProfile.count({ where }),
  ]);

  const userIds = dealers.map((dealer) => dealer.userId);
  const { activeMap, totalMap } = await getDealerListingCounts(userIds);

  const items: AdminDealerDto[] = dealers.map((dealer) => ({
    ...toDealerProfileDto(dealer),
    activeListingsCount: activeMap.get(dealer.userId) ?? 0,
    totalListingsCount: totalMap.get(dealer.userId) ?? 0,
    user: dealer.user,
  }));

  return {
    items,
    pagination: buildPagination(total, page, limit),
  };
}

export async function toggleDealerVerification(
  adminId: string,
  dealerId: string,
  input: AdminVerifyDealerInput,
): Promise<AdminDealerDto> {
  const existing = await prisma.dealerProfile.findUnique({
    where: { id: dealerId },
    select: {
      id: true,
      userId: true,
      companyName: true,
      taxNumber: true,
      isVerified: true,
      verificationStatus: true,
      user: {
        select: {
          role: true,
        },
      },
    },
  });

  if (!existing) {
    throw new AppError(
      "Dealer profile not found",
      404,
      "DEALER_PROFILE_NOT_FOUND",
    );
  }

  const nextIsVerified =
    input.isVerified !== undefined ? input.isVerified : !existing.isVerified;
  const trimmedReason = input.reason ? input.reason.trim() || null : null;

  let proratedRefundTry: number | null = null;
  let individualSubCancelled = false;
  let dealerAutoRenewDisabled = false;

  if (nextIsVerified) {
    if (existing.user.role === PrismaUserRole.INDIVIDUAL) {
      const refundResult = await cancelIndividualProWithProratedRefund(
        existing.userId,
      );
      individualSubCancelled = refundResult.cancelled;
      proratedRefundTry = refundResult.proratedRefundTry;
    }
  } else {
    dealerAutoRenewDisabled = await turnOffSubscriptionAutoRenewal(
      existing.userId,
    );
  }

  const { dealer: updated, notification } = await prisma.$transaction(
    async (tx) => {
      const dealer = await tx.dealerProfile.update({
        where: { id: dealerId },
        data: {
          isVerified: nextIsVerified,
          verificationStatus: nextIsVerified
            ? PrismaDealerVerificationStatus.VERIFIED
            : PrismaDealerVerificationStatus.PENDING,
          rejectionReason: nextIsVerified ? null : trimmedReason,
        },
        include: {
          user: {
            select: {
              id: true,
              email: true,
              fullName: true,
              phone: true,
              isActive: true,
            },
          },
        },
      });

      await tx.user.update({
        where: { id: existing.userId },
        data: {
          role: nextIsVerified
            ? PrismaUserRole.DEALER
            : PrismaUserRole.INDIVIDUAL,
          ...(!nextIsVerified && dealerAutoRenewDisabled
            ? { subscriptionCancelAtPeriodEnd: true }
            : {}),
        },
      });

      await logAdminAction(
        adminId,
        nextIsVerified ? "DEALER_VERIFIED" : "DEALER_UNVERIFIED",
        "DEALER",
        dealerId,
        {
          companyName: dealer.companyName,
          taxNumber: dealer.taxNumber,
          isVerified: nextIsVerified,
          ...(trimmedReason ? { reason: trimmedReason } : {}),
          ...(dealerAutoRenewDisabled ? { autoRenewalDisabled: true } : {}),
          ...(individualSubCancelled
            ? {
                individualSubscriptionCancelled: true,
                ...(proratedRefundTry !== null ? { proratedRefundTry } : {}),
              }
            : {}),
        },
        tx,
      );

      const refundNote =
        individualSubCancelled && proratedRefundTry !== null
          ? ` Your Individual Pro subscription was cancelled with a prorated refund of ₺${proratedRefundTry.toLocaleString("tr-TR")} TRY.`
          : individualSubCancelled
            ? " Your Individual Pro subscription was cancelled."
            : "";

      const autoRenewNote = dealerAutoRenewDisabled
        ? " Auto-renewal on your Dealer Pro subscription has been turned off."
        : "";
      const revokeReasonNote = trimmedReason
        ? ` Moderator note: ${trimmedReason}`
        : "";

      const createdNotification = await createNotificationInTx(tx, {
        userId: existing.userId,
        type: nextIsVerified
          ? NotificationType.DEALER_APPROVED
          : NotificationType.DEALER_VERIFICATION_REVOKED,
        title: nextIsVerified
          ? "Dealership approved!"
          : "Dealership verification revoked",
        message: nextIsVerified
          ? `Congratulations! Your dealership "${dealer.companyName}" has been verified. You can now manage your showroom, inventory, and Dealer Pro plan in My Dealership.${refundNote}`
          : `Verification for "${dealer.companyName}" has been revoked and your account has been returned to Individual status.${revokeReasonNote}${autoRenewNote}`,
        actionUrl: nextIsVerified ? "/dealerships/my" : "/dashboard",
        metadata: {
          dealerProfileId: dealer.id,
          companyName: dealer.companyName,
          ...(trimmedReason ? { reason: trimmedReason } : {}),
          ...(individualSubCancelled && proratedRefundTry !== null
            ? { proratedRefundTry }
            : {}),
          ...(dealerAutoRenewDisabled ? { autoRenewalDisabled: true } : {}),
        },
      });

      return { dealer, notification: createdNotification };
    },
  );

  void publishCreatedNotification(existing.userId, notification);
  await Promise.all([
    invalidateAuthUserCache(existing.userId),
    invalidatePublicDealersCache(),
  ]);

  const { activeMap, totalMap } = await getDealerListingCounts([updated.userId]);

  return {
    ...toDealerProfileDto(updated),
    activeListingsCount: activeMap.get(updated.userId) ?? 0,
    totalListingsCount: totalMap.get(updated.userId) ?? 0,
    user: updated.user,
  };
}

export async function rejectDealerApplication(
  adminId: string,
  dealerId: string,
  input: AdminRejectDealerInput,
): Promise<AdminDealerDto> {
  const existing = await prisma.dealerProfile.findUnique({
    where: { id: dealerId },
    select: {
      id: true,
      userId: true,
      companyName: true,
      taxNumber: true,
      isVerified: true,
      verificationStatus: true,
      user: {
        select: {
          role: true,
        },
      },
    },
  });

  if (!existing) {
    throw new AppError(
      "Dealer profile not found",
      404,
      "DEALER_PROFILE_NOT_FOUND",
    );
  }

  if (
    existing.isVerified ||
    existing.verificationStatus === PrismaDealerVerificationStatus.VERIFIED
  ) {
    throw new AppError(
      "Verified dealerships cannot be rejected directly. Revoke verification instead.",
      400,
      "DEALER_ALREADY_VERIFIED",
    );
  }

  const trimmedReason = input.rejectionReason.trim();

  const { dealer: updated, notification } = await prisma.$transaction(
    async (tx) => {
      const dealer = await tx.dealerProfile.update({
        where: { id: dealerId },
        data: {
          isVerified: false,
          verificationStatus: PrismaDealerVerificationStatus.REJECTED,
          rejectionReason: trimmedReason,
        },
        include: {
          user: {
            select: {
              id: true,
              email: true,
              fullName: true,
              phone: true,
              isActive: true,
            },
          },
        },
      });

      if (existing.user.role === PrismaUserRole.DEALER) {
        await tx.user.update({
          where: { id: existing.userId },
          data: { role: PrismaUserRole.INDIVIDUAL },
        });
      }

      await logAdminAction(
        adminId,
        "DEALER_REJECTED",
        "DEALER",
        dealerId,
        {
          companyName: dealer.companyName,
          taxNumber: dealer.taxNumber,
          rejectionReason: trimmedReason,
        },
        tx,
      );

      const createdNotification = await createNotificationInTx(tx, {
        userId: existing.userId,
        type: NotificationType.DEALER_REJECTED,
        title: "Dealership application rejected",
        message: `Your dealership application for "${dealer.companyName}" was not approved. Moderator note: ${trimmedReason} Please review the feedback, edit your details, and resubmit.`,
        actionUrl: "/dealerships?editApplication=1",
        metadata: {
          dealerProfileId: dealer.id,
          companyName: dealer.companyName,
          rejectionReason: trimmedReason,
        },
      });

      return { dealer, notification: createdNotification };
    },
  );

  void publishCreatedNotification(existing.userId, notification);
  await Promise.all([
    invalidateAuthUserCache(existing.userId),
    invalidatePublicDealersCache(),
  ]);

  const { activeMap, totalMap } = await getDealerListingCounts([updated.userId]);

  return {
    ...toDealerProfileDto(updated),
    activeListingsCount: activeMap.get(updated.userId) ?? 0,
    totalListingsCount: totalMap.get(updated.userId) ?? 0,
    user: updated.user,
  };
}

// -----------------------------------------------------------------------------
// Catalog Management (Brand -> Model -> Trim)
// -----------------------------------------------------------------------------

export async function createCatalogBrand(
  adminId: string,
  input: CatalogBrandInput,
): Promise<BrandDto> {
  const name = input.name.trim();
  const slug = slugifyCatalogName(name);

  const duplicate = await prisma.brand.findFirst({
    where: {
      OR: [{ name: { equals: name, mode: "insensitive" } }, { slug }],
    },
    select: { id: true },
  });

  if (duplicate) {
    throw new AppError(
      `A brand named "${name}" (or slug "${slug}") already exists`,
      409,
      "CONFLICT",
    );
  }

  const resolvedLogoUrl =
    input.logoUrl !== undefined
      ? input.logoUrl
      : resolveBrandLogoUrl(slug);

  const brand = await prisma.$transaction(async (tx) => {
    const created = await tx.brand.create({
      data: { name, slug, logoUrl: resolvedLogoUrl },
      select: { id: true, name: true, slug: true, logoUrl: true },
    });

    await logAdminAction(
      adminId,
      "CATALOG_CREATED",
      "BRAND",
      created.id,
      { name: created.name, slug: created.slug },
      tx,
    );

    return created;
  });

  await invalidateBrandsCache();
  return {
    id: brand.id,
    name: brand.name,
    slug: brand.slug,
    logoUrl: resolveBrandLogoUrl(brand.slug, brand.logoUrl),
  };
}

async function refreshEmbeddingsForCatalogListings(
  tx: Prisma.TransactionClient,
  where: Prisma.ListingWhereInput,
): Promise<void> {
  const affectedListings = await tx.listing.findMany({
    where,
    include: listingInclude,
  });

  for (const listing of affectedListings) {
    await syncListingEmbeddingInTx(tx, listing, { clearVector: true });
  }
}

export async function updateCatalogBrand(
  adminId: string,
  brandId: string,
  input: CatalogBrandInput,
): Promise<BrandDto> {
  const existing = await prisma.brand.findUnique({
    where: { id: brandId },
    select: { id: true, name: true, slug: true, logoUrl: true },
  });

  if (!existing) {
    throw new AppError("Brand not found", 404, "BRAND_NOT_FOUND");
  }

  const name = input.name.trim();
  const slug = slugifyCatalogName(name);

  const duplicate = await prisma.brand.findFirst({
    where: {
      id: { not: brandId },
      OR: [{ name: { equals: name, mode: "insensitive" } }, { slug }],
    },
    select: { id: true },
  });

  if (duplicate) {
    throw new AppError(
      `Another brand named "${name}" (or slug "${slug}") already exists`,
      409,
      "CONFLICT",
    );
  }

  const nextLogoUrl =
    input.logoUrl !== undefined
      ? input.logoUrl
      : !existing.logoUrl || existing.logoUrl.includes("car-logos-dataset")
        ? resolveBrandLogoUrl(slug)
        : existing.logoUrl;

  const updated = await prisma.$transaction(async (tx) => {
    const brand = await tx.brand.update({
      where: { id: brandId },
      data: { name, slug, logoUrl: nextLogoUrl },
      select: { id: true, name: true, slug: true, logoUrl: true },
    });

    await logAdminAction(
      adminId,
      "CATALOG_UPDATED",
      "BRAND",
      brand.id,
      {
        previousName: existing.name,
        name: brand.name,
        slug: brand.slug,
      },
      tx,
    );

    if (existing.name !== name) {
      await refreshEmbeddingsForCatalogListings(tx, { brandId });
    }

    return brand;
  });

  await Promise.all([
    invalidateBrandsCache(),
    invalidateModelsCache(brandId),
  ]);

  if (existing.name !== name) {
    triggerListingEmbeddingSync();
  }

  return {
    id: updated.id,
    name: updated.name,
    slug: updated.slug,
    logoUrl: resolveBrandLogoUrl(updated.slug, updated.logoUrl),
  };
}

export async function deleteCatalogBrand(
  adminId: string,
  brandId: string,
): Promise<void> {
  const existing = await prisma.brand.findUnique({
    where: { id: brandId },
    select: { id: true, name: true, slug: true },
  });

  if (!existing) {
    throw new AppError("Brand not found", 404, "BRAND_NOT_FOUND");
  }

  const [modelsCount, listingsCount] = await Promise.all([
    prisma.model.count({ where: { brandId } }),
    prisma.listing.count({ where: { brandId } }),
  ]);

  if (modelsCount > 0 || listingsCount > 0) {
    throw new AppError(
      "Cannot delete brand while listings or models reference it",
      409,
      "CATALOG_IN_USE",
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.brand.delete({ where: { id: brandId } });

    await logAdminAction(
      adminId,
      "CATALOG_DELETED",
      "BRAND",
      brandId,
      { name: existing.name, slug: existing.slug },
      tx,
    );
  });

  await Promise.all([
    invalidateBrandsCache(),
    invalidateModelsCache(brandId),
  ]);
}

export async function createCatalogModel(
  adminId: string,
  input: CatalogModelInput,
): Promise<ModelDto> {
  const brand = await prisma.brand.findUnique({
    where: { id: input.brandId },
    select: { id: true, name: true },
  });

  if (!brand) {
    throw new AppError("Brand not found", 404, "BRAND_NOT_FOUND");
  }

  const name = input.name.trim();
  const slug = slugifyCatalogName(name);

  const duplicate = await prisma.model.findFirst({
    where: {
      brandId: input.brandId,
      OR: [{ name: { equals: name, mode: "insensitive" } }, { slug }],
    },
    select: { id: true },
  });

  if (duplicate) {
    throw new AppError(
      `A model named "${name}" already exists for ${brand.name}`,
      409,
      "CONFLICT",
    );
  }

  const model = await prisma.$transaction(async (tx) => {
    const created = await tx.model.create({
      data: { brandId: input.brandId, name, slug },
      select: { id: true, brandId: true, name: true, slug: true },
    });

    await logAdminAction(
      adminId,
      "CATALOG_CREATED",
      "MODEL",
      created.id,
      { brandId: created.brandId, brandName: brand.name, name: created.name, slug: created.slug },
      tx,
    );

    return created;
  });

  await invalidateModelsCache(input.brandId);
  return model;
}

export async function updateCatalogModel(
  adminId: string,
  modelId: string,
  input: UpdateCatalogModelInput,
): Promise<ModelDto> {
  const existing = await prisma.model.findUnique({
    where: { id: modelId },
    select: { id: true, brandId: true, name: true, slug: true },
  });

  if (!existing) {
    throw new AppError("Model not found", 404, "MODEL_NOT_FOUND");
  }

  const targetBrandId = input.brandId ?? existing.brandId;
  if (input.brandId && input.brandId !== existing.brandId) {
    const targetBrand = await prisma.brand.findUnique({
      where: { id: input.brandId },
      select: { id: true },
    });
    if (!targetBrand) {
      throw new AppError("Target brand not found", 404, "BRAND_NOT_FOUND");
    }
  }

  const name = input.name.trim();
  const slug = slugifyCatalogName(name);

  const duplicate = await prisma.model.findFirst({
    where: {
      id: { not: modelId },
      brandId: targetBrandId,
      OR: [{ name: { equals: name, mode: "insensitive" } }, { slug }],
    },
    select: { id: true },
  });

  if (duplicate) {
    throw new AppError(
      `Another model named "${name}" already exists under this brand`,
      409,
      "CONFLICT",
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    const model = await tx.model.update({
      where: { id: modelId },
      data: { brandId: targetBrandId, name, slug },
      select: { id: true, brandId: true, name: true, slug: true },
    });

    await logAdminAction(
      adminId,
      "CATALOG_UPDATED",
      "MODEL",
      model.id,
      {
        brandId: model.brandId,
        previousName: existing.name,
        name: model.name,
        slug: model.slug,
      },
      tx,
    );

    if (existing.name !== name || targetBrandId !== existing.brandId) {
      await refreshEmbeddingsForCatalogListings(tx, { modelId });
    }

    return model;
  });

  const invalidations: Promise<void>[] = [
    invalidateModelsCache(existing.brandId),
    invalidateTrimsCache(modelId),
  ];
  if (targetBrandId !== existing.brandId) {
    invalidations.push(invalidateModelsCache(targetBrandId));
  }
  await Promise.all(invalidations);

  if (existing.name !== name || targetBrandId !== existing.brandId) {
    triggerListingEmbeddingSync();
  }

  return updated;
}

export async function deleteCatalogModel(
  adminId: string,
  modelId: string,
): Promise<void> {
  const existing = await prisma.model.findUnique({
    where: { id: modelId },
    select: { id: true, brandId: true, name: true, slug: true },
  });

  if (!existing) {
    throw new AppError("Model not found", 404, "MODEL_NOT_FOUND");
  }

  const [trimsCount, listingsCount] = await Promise.all([
    prisma.trim.count({ where: { modelId } }),
    prisma.listing.count({ where: { modelId } }),
  ]);

  if (trimsCount > 0 || listingsCount > 0) {
    throw new AppError(
      "Cannot delete model while listings or trims reference it",
      409,
      "CATALOG_IN_USE",
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.model.delete({ where: { id: modelId } });

    await logAdminAction(
      adminId,
      "CATALOG_DELETED",
      "MODEL",
      modelId,
      {
        brandId: existing.brandId,
        name: existing.name,
        slug: existing.slug,
      },
      tx,
    );
  });

  await Promise.all([
    invalidateModelsCache(existing.brandId),
    invalidateTrimsCache(modelId),
  ]);
}

export async function createCatalogTrim(
  adminId: string,
  input: CatalogTrimInput,
): Promise<TrimDto> {
  const model = await prisma.model.findUnique({
    where: { id: input.modelId },
    select: { id: true, name: true },
  });

  if (!model) {
    throw new AppError("Model not found", 404, "MODEL_NOT_FOUND");
  }

  const name = input.name.trim();
  const slug = slugifyCatalogName(name);

  const duplicate = await prisma.trim.findFirst({
    where: {
      modelId: input.modelId,
      OR: [{ name: { equals: name, mode: "insensitive" } }, { slug }],
    },
    select: { id: true },
  });

  if (duplicate) {
    throw new AppError(
      `A trim named "${name}" already exists for ${model.name}`,
      409,
      "CONFLICT",
    );
  }

  const trim = await prisma.$transaction(async (tx) => {
    const created = await tx.trim.create({
      data: {
        modelId: input.modelId,
        name,
        slug,
        ...(input.defaultFuelType !== undefined
          ? { defaultFuelType: input.defaultFuelType }
          : {}),
        ...(input.defaultTransmission !== undefined
          ? { defaultTransmission: input.defaultTransmission }
          : {}),
        ...(input.defaultBodyType !== undefined
          ? { defaultBodyType: input.defaultBodyType }
          : {}),
        ...(input.yearFrom !== undefined ? { yearFrom: input.yearFrom } : {}),
        ...(input.yearTo !== undefined ? { yearTo: input.yearTo } : {}),
      },
      select: {
        id: true,
        modelId: true,
        name: true,
        slug: true,
        defaultFuelType: true,
        defaultTransmission: true,
        defaultBodyType: true,
        yearFrom: true,
        yearTo: true,
      },
    });

    await logAdminAction(
      adminId,
      "CATALOG_CREATED",
      "TRIM",
      created.id,
      { modelId: created.modelId, modelName: model.name, name: created.name, slug: created.slug },
      tx,
    );

    return created;
  });

  await invalidateTrimsCache(input.modelId);
  return trim as TrimDto;
}

export async function updateCatalogTrim(
  adminId: string,
  trimId: string,
  input: UpdateCatalogTrimInput,
): Promise<TrimDto> {
  const existing = await prisma.trim.findUnique({
    where: { id: trimId },
    select: { id: true, modelId: true, name: true, slug: true },
  });

  if (!existing) {
    throw new AppError("Trim not found", 404, "TRIM_NOT_FOUND");
  }

  const targetModelId = input.modelId ?? existing.modelId;
  if (input.modelId && input.modelId !== existing.modelId) {
    const targetModel = await prisma.model.findUnique({
      where: { id: input.modelId },
      select: { id: true },
    });
    if (!targetModel) {
      throw new AppError("Target model not found", 404, "MODEL_NOT_FOUND");
    }
  }

  const name = input.name.trim();
  const slug = slugifyCatalogName(name);

  const duplicate = await prisma.trim.findFirst({
    where: {
      id: { not: trimId },
      modelId: targetModelId,
      OR: [{ name: { equals: name, mode: "insensitive" } }, { slug }],
    },
    select: { id: true },
  });

  if (duplicate) {
    throw new AppError(
      `Another trim named "${name}" already exists under this model`,
      409,
      "CONFLICT",
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    const trim = await tx.trim.update({
      where: { id: trimId },
      data: {
        modelId: targetModelId,
        name,
        slug,
        ...(input.defaultFuelType !== undefined
          ? { defaultFuelType: input.defaultFuelType }
          : {}),
        ...(input.defaultTransmission !== undefined
          ? { defaultTransmission: input.defaultTransmission }
          : {}),
        ...(input.defaultBodyType !== undefined
          ? { defaultBodyType: input.defaultBodyType }
          : {}),
        ...(input.yearFrom !== undefined ? { yearFrom: input.yearFrom } : {}),
        ...(input.yearTo !== undefined ? { yearTo: input.yearTo } : {}),
      },
      select: {
        id: true,
        modelId: true,
        name: true,
        slug: true,
        defaultFuelType: true,
        defaultTransmission: true,
        defaultBodyType: true,
        yearFrom: true,
        yearTo: true,
      },
    });

    await logAdminAction(
      adminId,
      "CATALOG_UPDATED",
      "TRIM",
      trim.id,
      {
        modelId: trim.modelId,
        previousName: existing.name,
        name: trim.name,
        slug: trim.slug,
      },
      tx,
    );

    if (existing.name !== name || targetModelId !== existing.modelId) {
      await refreshEmbeddingsForCatalogListings(tx, { trimId });
    }

    return trim;
  });

  const invalidations: Promise<void>[] = [invalidateTrimsCache(existing.modelId)];
  if (targetModelId !== existing.modelId) {
    invalidations.push(invalidateTrimsCache(targetModelId));
  }
  await Promise.all(invalidations);

  if (existing.name !== name || targetModelId !== existing.modelId) {
    triggerListingEmbeddingSync();
  }

  return updated as TrimDto;
}

export async function deleteCatalogTrim(
  adminId: string,
  trimId: string,
): Promise<void> {
  const existing = await prisma.trim.findUnique({
    where: { id: trimId },
    select: { id: true, modelId: true, name: true, slug: true },
  });

  if (!existing) {
    throw new AppError("Trim not found", 404, "TRIM_NOT_FOUND");
  }

  const listingsCount = await prisma.listing.count({ where: { trimId } });

  if (listingsCount > 0) {
    throw new AppError(
      "Cannot delete trim while listings reference it",
      409,
      "CATALOG_IN_USE",
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.trim.delete({ where: { id: trimId } });

    await logAdminAction(
      adminId,
      "CATALOG_DELETED",
      "TRIM",
      trimId,
      {
        modelId: existing.modelId,
        name: existing.name,
        slug: existing.slug,
      },
      tx,
    );
  });

  await invalidateTrimsCache(existing.modelId);
}

// -----------------------------------------------------------------------------
// External Catalog API Import (Brand -> Model -> Trim)
// -----------------------------------------------------------------------------

function trySlugifyCandidate(name: string): string | null {
  try {
    return slugifyCatalogName(name);
  } catch {
    return null;
  }
}

export function getExternalCatalogProviders(): ExternalCatalogProvidersResponseDto {
  return getCatalogProvidersInfo();
}

export async function previewExternalCatalogBrands(
  query: ExternalCatalogBrandsQueryInput,
): Promise<{ provider: string; items: ExternalBrandCandidateDto[] }> {
  const provider = resolveCatalogProvider(query.provider);
  const [records, existingBrands] = await Promise.all([
    fetchCachedExternalBrands(provider, query.search),
    prisma.brand.findMany({
      select: {
        id: true,
        name: true,
        slug: true,
        externalSource: true,
        externalId: true,
      },
    }),
  ]);

  const bySlug = new Map(existingBrands.map((b) => [b.slug, b.id]));
  const byName = new Map(
    existingBrands.map((b) => [b.name.toLowerCase(), b.id]),
  );
  const byExternal = new Map(
    existingBrands
      .filter((b) => b.externalSource === provider.name && b.externalId)
      .map((b) => [b.externalId as string, b.id]),
  );

  const items: ExternalBrandCandidateDto[] = [];
  for (const record of records) {
    const slug = trySlugifyCandidate(record.name);
    if (!slug) continue;
    const existingId =
      byExternal.get(record.externalId) ??
      bySlug.get(slug) ??
      byName.get(record.name.toLowerCase()) ??
      null;
    items.push({
      externalId: record.externalId,
      name: record.name,
      slug,
      logoUrl: resolveBrandLogoUrl(slug),
      alreadyImported: Boolean(existingId),
      existingId,
    });
  }

  return { provider: provider.name, items };
}

export async function previewExternalCatalogModels(
  query: ExternalCatalogModelsQueryInput,
): Promise<{ provider: string; brand: BrandDto; items: ExternalModelCandidateDto[] }> {
  const provider = resolveCatalogProvider(query.provider);
  const brand = await prisma.brand.findUnique({
    where: { id: query.brandId },
    select: {
      id: true,
      name: true,
      slug: true,
      externalSource: true,
      externalId: true,
    },
  });

  if (!brand) {
    throw new AppError("Brand not found", 404, "BRAND_NOT_FOUND");
  }

  const [records, existingModels] = await Promise.all([
    fetchCachedExternalModels(provider, {
      brandName: brand.name,
      externalBrandId:
        brand.externalSource === provider.name ? brand.externalId : null,
      search: query.search,
    }),
    prisma.model.findMany({
      where: { brandId: brand.id },
      select: {
        id: true,
        name: true,
        slug: true,
        externalSource: true,
        externalId: true,
      },
    }),
  ]);

  const bySlug = new Map(existingModels.map((m) => [m.slug, m.id]));
  const byName = new Map(
    existingModels.map((m) => [m.name.toLowerCase(), m.id]),
  );
  const byExternal = new Map(
    existingModels
      .filter((m) => m.externalSource === provider.name && m.externalId)
      .map((m) => [m.externalId as string, m.id]),
  );

  const items: ExternalModelCandidateDto[] = [];
  for (const record of records) {
    const slug = trySlugifyCandidate(record.name);
    if (!slug) continue;
    const existingId =
      byExternal.get(record.externalId) ??
      bySlug.get(slug) ??
      byName.get(record.name.toLowerCase()) ??
      null;
    items.push({
      externalId: record.externalId,
      name: record.name,
      slug,
      alreadyImported: Boolean(existingId),
      existingId,
    });
  }

  return {
    provider: provider.name,
    brand: { id: brand.id, name: brand.name, slug: brand.slug },
    items,
  };
}

export async function previewExternalCatalogTrims(
  query: ExternalCatalogTrimsQueryInput,
): Promise<{
  provider: string;
  supportsTrims: boolean;
  model: ModelDto;
  items: ExternalTrimCandidateDto[];
}> {
  const provider = resolveCatalogProvider(query.provider);
  const model = await prisma.model.findUnique({
    where: { id: query.modelId },
    select: {
      id: true,
      brandId: true,
      name: true,
      slug: true,
      externalSource: true,
      externalId: true,
      brand: { select: { name: true } },
    },
  });

  if (!model) {
    throw new AppError("Model not found", 404, "MODEL_NOT_FOUND");
  }

  if (!provider.supportsTrims) {
    return {
      provider: provider.name,
      supportsTrims: false,
      model: {
        id: model.id,
        brandId: model.brandId,
        name: model.name,
        slug: model.slug,
      },
      items: [],
    };
  }

  const [records, existingTrims] = await Promise.all([
    fetchCachedExternalTrims(provider, {
      brandName: model.brand.name,
      modelName: model.name,
      externalModelId:
        model.externalSource === provider.name ? model.externalId : null,
      year: query.year,
      search: query.search,
    }),
    prisma.trim.findMany({
      where: { modelId: model.id },
      select: {
        id: true,
        name: true,
        slug: true,
        externalSource: true,
        externalId: true,
      },
    }),
  ]);

  const bySlug = new Map(existingTrims.map((t) => [t.slug, t.id]));
  const byName = new Map(
    existingTrims.map((t) => [t.name.toLowerCase(), t.id]),
  );
  const byExternal = new Map(
    existingTrims
      .filter((t) => t.externalSource === provider.name && t.externalId)
      .map((t) => [t.externalId as string, t.id]),
  );

  const items: ExternalTrimCandidateDto[] = [];
  for (const record of records) {
    const slug = trySlugifyCandidate(record.name);
    if (!slug) continue;
    const existingId =
      byExternal.get(record.externalId) ??
      bySlug.get(slug) ??
      byName.get(record.name.toLowerCase()) ??
      null;
    items.push({
      externalId: record.externalId,
      name: record.name,
      slug,
      alreadyImported: Boolean(existingId),
      existingId,
      defaultFuelType: record.defaultFuelType,
      defaultTransmission: record.defaultTransmission,
      defaultBodyType: record.defaultBodyType,
      yearFrom: record.yearFrom,
      yearTo: record.yearTo,
    });
  }

  return {
    provider: provider.name,
    supportsTrims: true,
    model: {
      id: model.id,
      brandId: model.brandId,
      name: model.name,
      slug: model.slug,
    },
    items,
  };
}

export async function importExternalCatalogBrands(
  adminId: string,
  input: ImportCatalogBrandsInput,
): Promise<CatalogImportResultDto<BrandDto>> {
  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.brand.findMany({
      select: {
        name: true,
        slug: true,
        externalSource: true,
        externalId: true,
      },
    });
    const usedSlugs = new Set(existing.map((b) => b.slug));
    const usedNames = new Set(existing.map((b) => b.name.toLowerCase()));
    const usedExternal = new Set(
      existing
        .filter((b) => b.externalSource === input.provider && b.externalId)
        .map((b) => b.externalId as string),
    );

    const created: BrandDto[] = [];
    let skippedCount = 0;

    for (const item of input.items) {
      const name = item.name.trim();
      const slug = trySlugifyCandidate(name);
      if (
        !slug ||
        usedSlugs.has(slug) ||
        usedNames.has(name.toLowerCase()) ||
        usedExternal.has(item.externalId)
      ) {
        skippedCount += 1;
        continue;
      }

      const brand = await tx.brand.create({
        data: {
          name,
          slug,
          logoUrl: item.logoUrl ?? resolveBrandLogoUrl(slug),
          externalSource: input.provider,
          externalId: item.externalId,
        },
        select: { id: true, name: true, slug: true, logoUrl: true },
      });
      usedSlugs.add(slug);
      usedNames.add(name.toLowerCase());
      usedExternal.add(item.externalId);
      created.push({
        id: brand.id,
        name: brand.name,
        slug: brand.slug,
        logoUrl: resolveBrandLogoUrl(brand.slug, brand.logoUrl),
      });
    }

    if (created.length > 0) {
      await logAdminAction(
        adminId,
        "CATALOG_IMPORTED",
        "BRAND",
        created[0]!.id,
        {
          provider: input.provider,
          importedCount: created.length,
          skippedCount,
          names: created.slice(0, 10).map((b) => b.name),
        },
        tx,
      );
    }

    return { importedCount: created.length, skippedCount, items: created };
  });

  if (result.importedCount > 0) {
    await invalidateBrandsCache();
  }

  return result;
}

export async function importExternalCatalogModels(
  adminId: string,
  input: ImportCatalogModelsInput,
): Promise<CatalogImportResultDto<ModelDto>> {
  const brand = await prisma.brand.findUnique({
    where: { id: input.brandId },
    select: { id: true, name: true },
  });

  if (!brand) {
    throw new AppError("Brand not found", 404, "BRAND_NOT_FOUND");
  }

  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.model.findMany({
      where: { brandId: input.brandId },
      select: {
        name: true,
        slug: true,
        externalSource: true,
        externalId: true,
      },
    });
    const usedSlugs = new Set(existing.map((m) => m.slug));
    const usedNames = new Set(existing.map((m) => m.name.toLowerCase()));
    const usedExternal = new Set(
      existing
        .filter((m) => m.externalSource === input.provider && m.externalId)
        .map((m) => m.externalId as string),
    );

    const created: ModelDto[] = [];
    let skippedCount = 0;

    for (const item of input.items) {
      const name = item.name.trim();
      const slug = trySlugifyCandidate(name);
      if (
        !slug ||
        usedSlugs.has(slug) ||
        usedNames.has(name.toLowerCase()) ||
        usedExternal.has(item.externalId)
      ) {
        skippedCount += 1;
        continue;
      }

      const model = await tx.model.create({
        data: {
          brandId: input.brandId,
          name,
          slug,
          externalSource: input.provider,
          externalId: item.externalId,
        },
        select: { id: true, brandId: true, name: true, slug: true },
      });
      usedSlugs.add(slug);
      usedNames.add(name.toLowerCase());
      usedExternal.add(item.externalId);
      created.push(model);
    }

    if (created.length > 0) {
      await logAdminAction(
        adminId,
        "CATALOG_IMPORTED",
        "MODEL",
        created[0]!.id,
        {
          provider: input.provider,
          brandId: brand.id,
          brandName: brand.name,
          importedCount: created.length,
          skippedCount,
          names: created.slice(0, 10).map((m) => m.name),
        },
        tx,
      );
    }

    return { importedCount: created.length, skippedCount, items: created };
  });

  if (result.importedCount > 0) {
    await invalidateModelsCache(input.brandId);
  }

  return result;
}

export async function importExternalCatalogTrims(
  adminId: string,
  input: ImportCatalogTrimsInput,
): Promise<CatalogImportResultDto<TrimDto>> {
  const model = await prisma.model.findUnique({
    where: { id: input.modelId },
    select: { id: true, name: true },
  });

  if (!model) {
    throw new AppError("Model not found", 404, "MODEL_NOT_FOUND");
  }

  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.trim.findMany({
      where: { modelId: input.modelId },
      select: {
        name: true,
        slug: true,
        externalSource: true,
        externalId: true,
      },
    });
    const usedSlugs = new Set(existing.map((t) => t.slug));
    const usedNames = new Set(existing.map((t) => t.name.toLowerCase()));
    const usedExternal = new Set(
      existing
        .filter((t) => t.externalSource === input.provider && t.externalId)
        .map((t) => t.externalId as string),
    );

    const created: TrimDto[] = [];
    let skippedCount = 0;

    for (const item of input.items) {
      const name = item.name.trim();
      const slug = trySlugifyCandidate(name);
      if (
        !slug ||
        usedSlugs.has(slug) ||
        usedNames.has(name.toLowerCase()) ||
        usedExternal.has(item.externalId)
      ) {
        skippedCount += 1;
        continue;
      }

      const trim = await tx.trim.create({
        data: {
          modelId: input.modelId,
          name,
          slug,
          externalSource: input.provider,
          externalId: item.externalId,
          defaultFuelType: item.defaultFuelType ?? null,
          defaultTransmission: item.defaultTransmission ?? null,
          defaultBodyType: item.defaultBodyType ?? null,
          yearFrom: item.yearFrom ?? null,
          yearTo: item.yearTo ?? null,
        },
        select: {
          id: true,
          modelId: true,
          name: true,
          slug: true,
          defaultFuelType: true,
          defaultTransmission: true,
          defaultBodyType: true,
          yearFrom: true,
          yearTo: true,
        },
      });
      usedSlugs.add(slug);
      usedNames.add(name.toLowerCase());
      usedExternal.add(item.externalId);
      created.push({
        id: trim.id,
        modelId: trim.modelId,
        name: trim.name,
        slug: trim.slug,
        defaultFuelType: trim.defaultFuelType as FuelType | null,
        defaultTransmission: trim.defaultTransmission as Transmission | null,
        defaultBodyType: trim.defaultBodyType as BodyType | null,
        yearFrom: trim.yearFrom,
        yearTo: trim.yearTo,
      });
    }

    if (created.length > 0) {
      await logAdminAction(
        adminId,
        "CATALOG_IMPORTED",
        "TRIM",
        created[0]!.id,
        {
          provider: input.provider,
          modelId: model.id,
          modelName: model.name,
          importedCount: created.length,
          skippedCount,
          names: created.slice(0, 10).map((t) => t.name),
        },
        tx,
      );
    }

    return { importedCount: created.length, skippedCount, items: created };
  });

  if (result.importedCount > 0) {
    await invalidateTrimsCache(input.modelId);
  }

  return result;
}

// -----------------------------------------------------------------------------
// Users & Payments
// -----------------------------------------------------------------------------

export async function listAdminUsers(
  query: AdminUserQueryInput,
): Promise<PaginatedAdminUsersResponse> {
  const where: Prisma.UserWhereInput = {};

  if (query.role) {
    where.role = query.role;
  }

  if (query.isActive !== undefined) {
    where.isActive = query.isActive;
  }

  if (query.search) {
    where.OR = [
      { fullName: { contains: query.search, mode: "insensitive" } },
      { email: { contains: query.search, mode: "insensitive" } },
      { phone: { contains: query.search, mode: "insensitive" } },
    ];
  }

  const page = query.page;
  const limit = query.limit;
  const skip = (page - 1) * limit;

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      select: {
        id: true,
        email: true,
        fullName: true,
        phone: true,
        role: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
        _count: {
          select: { listings: true },
        },
        dealerProfile: {
          select: {
            id: true,
            companyName: true,
            slug: true,
            isVerified: true,
            verificationStatus: true,
            subscriptionStatus: true,
          },
        },
      },
      orderBy: [{ createdAt: "desc" }],
      skip,
      take: limit,
    }),
    prisma.user.count({ where }),
  ]);

  const items: AdminUserDto[] = users.map((u) => ({
    id: u.id,
    email: u.email,
    fullName: u.fullName,
    phone: u.phone,
    role: u.role as UserRole,
    isActive: u.isActive,
    createdAt: u.createdAt.toISOString(),
    updatedAt: u.updatedAt.toISOString(),
    listingsCount: u._count.listings,
    dealerProfile: u.dealerProfile
      ? {
          id: u.dealerProfile.id,
          companyName: u.dealerProfile.companyName,
          slug: u.dealerProfile.slug,
          isVerified: u.dealerProfile.isVerified,
          verificationStatus: u.dealerProfile
            .verificationStatus as DealerVerificationStatus,
          subscriptionStatus: u.dealerProfile
            .subscriptionStatus as SubscriptionStatus,
        }
      : null,
  }));

  return {
    items,
    pagination: buildPagination(total, page, limit),
  };
}

export async function toggleAdminUserStatus(
  adminId: string,
  targetUserId: string,
  input: AdminUpdateUserStatusInput,
): Promise<AdminUserDto> {
  if (targetUserId === adminId) {
    throw new AppError(
      "You cannot suspend or deactivate your own administrator account",
      400,
      "CANNOT_SUSPEND_SELF",
    );
  }

  const existing = await prisma.user.findUnique({
    where: { id: targetUserId },
    select: { id: true, isActive: true, email: true, fullName: true },
  });

  if (!existing) {
    throw new AppError("User not found", 404, "USER_NOT_FOUND");
  }

  const nextIsActive =
    input.isActive !== undefined ? input.isActive : !existing.isActive;

  const updated = await prisma.$transaction(async (tx) => {
    const user = await tx.user.update({
      where: { id: targetUserId },
      data: { isActive: nextIsActive },
      select: {
        id: true,
        email: true,
        fullName: true,
        phone: true,
        role: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
        _count: {
          select: { listings: true },
        },
        dealerProfile: {
          select: {
            id: true,
            companyName: true,
            slug: true,
            isVerified: true,
            verificationStatus: true,
            subscriptionStatus: true,
          },
        },
      },
    });

    await logAdminAction(
      adminId,
      nextIsActive ? "USER_REACTIVATED" : "USER_SUSPENDED",
      "USER",
      targetUserId,
      {
        email: user.email,
        fullName: user.fullName,
        isActive: nextIsActive,
      },
      tx,
    );

    return user;
  });

  if (!nextIsActive) {
    await revokeAllUserRefreshTokens(targetUserId);
  }
  await Promise.all([
    invalidateAuthUserCache(targetUserId),
    invalidatePublicDealersCache(),
  ]);

  return {
    id: updated.id,
    email: updated.email,
    fullName: updated.fullName,
    phone: updated.phone,
    role: updated.role as UserRole,
    isActive: updated.isActive,
    createdAt: updated.createdAt.toISOString(),
    updatedAt: updated.updatedAt.toISOString(),
    listingsCount: updated._count.listings,
    dealerProfile: updated.dealerProfile
      ? {
          id: updated.dealerProfile.id,
          companyName: updated.dealerProfile.companyName,
          slug: updated.dealerProfile.slug,
          isVerified: updated.dealerProfile.isVerified,
          verificationStatus: updated.dealerProfile
            .verificationStatus as DealerVerificationStatus,
          subscriptionStatus: updated.dealerProfile
            .subscriptionStatus as SubscriptionStatus,
        }
      : null,
  };
}

export async function updateAdminUserRole(
  adminId: string,
  targetUserId: string,
  input: AdminUpdateUserRoleInput,
): Promise<AdminUserDto> {
  if (targetUserId === adminId) {
    throw new AppError(
      "You cannot change your own administrator role",
      400,
      "CANNOT_CHANGE_OWN_ROLE",
    );
  }

  const existing = await prisma.user.findUnique({
    where: { id: targetUserId },
    select: {
      id: true,
      email: true,
      fullName: true,
      phone: true,
      role: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
      _count: {
        select: { listings: true },
      },
      dealerProfile: {
        select: {
          id: true,
          companyName: true,
          slug: true,
          isVerified: true,
          verificationStatus: true,
          subscriptionStatus: true,
        },
      },
    },
  });

  if (!existing) {
    throw new AppError("User not found", 404, "USER_NOT_FOUND");
  }

  if (existing.role === input.role) {
    return {
      id: existing.id,
      email: existing.email,
      fullName: existing.fullName,
      phone: existing.phone,
      role: existing.role as UserRole,
      isActive: existing.isActive,
      createdAt: existing.createdAt.toISOString(),
      updatedAt: existing.updatedAt.toISOString(),
      listingsCount: existing._count.listings,
      dealerProfile: existing.dealerProfile
        ? {
            id: existing.dealerProfile.id,
            companyName: existing.dealerProfile.companyName,
            slug: existing.dealerProfile.slug,
            isVerified: existing.dealerProfile.isVerified,
            verificationStatus: existing.dealerProfile
              .verificationStatus as DealerVerificationStatus,
            subscriptionStatus: existing.dealerProfile
              .subscriptionStatus as SubscriptionStatus,
          }
        : null,
    };
  }

  const isDemotingAdmin =
    existing.role === PrismaUserRole.ADMIN &&
    input.role !== PrismaUserRole.ADMIN;

  if (isDemotingAdmin) {
    const otherActiveAdmins = await prisma.user.count({
      where: {
        role: PrismaUserRole.ADMIN,
        isActive: true,
        id: { not: targetUserId },
      },
    });
    if (otherActiveAdmins === 0) {
      throw new AppError(
        "Cannot demote the last active administrator account",
        400,
        "LAST_ADMIN_CANNOT_BE_DEMOTED",
      );
    }
  }

  if (input.role === PrismaUserRole.DEALER && !existing.dealerProfile) {
    throw new AppError(
      "This user does not have a dealership profile yet. Ask them to submit a dealership application before assigning the DEALER role.",
      400,
      "DEALER_PROFILE_REQUIRED",
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    if (input.role === PrismaUserRole.DEALER && existing.dealerProfile) {
      await tx.dealerProfile.update({
        where: { id: existing.dealerProfile.id },
        data: {
          isVerified: true,
          verificationStatus: PrismaDealerVerificationStatus.VERIFIED,
          rejectionReason: null,
        },
      });
    } else if (
      existing.role === PrismaUserRole.DEALER &&
      input.role === PrismaUserRole.INDIVIDUAL &&
      existing.dealerProfile?.isVerified
    ) {
      await tx.dealerProfile.update({
        where: { id: existing.dealerProfile.id },
        data: {
          isVerified: false,
          verificationStatus: PrismaDealerVerificationStatus.PENDING,
        },
      });
    }

    const user = await tx.user.update({
      where: { id: targetUserId },
      data: { role: input.role as PrismaUserRole },
      select: {
        id: true,
        email: true,
        fullName: true,
        phone: true,
        role: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
        _count: {
          select: { listings: true },
        },
        dealerProfile: {
          select: {
            id: true,
            companyName: true,
            slug: true,
            isVerified: true,
            verificationStatus: true,
            subscriptionStatus: true,
          },
        },
      },
    });

    await logAdminAction(
      adminId,
      "USER_ROLE_UPDATED",
      "USER",
      targetUserId,
      {
        email: user.email,
        fullName: user.fullName,
        previousRole: existing.role,
        newRole: input.role,
      },
      tx,
    );

    return user;
  });

  if (isDemotingAdmin) {
    await revokeAllUserRefreshTokens(targetUserId);
  }

  await Promise.all([
    invalidateAuthUserCache(targetUserId),
    invalidatePublicDealersCache(),
  ]);

  return {
    id: updated.id,
    email: updated.email,
    fullName: updated.fullName,
    phone: updated.phone,
    role: updated.role as UserRole,
    isActive: updated.isActive,
    createdAt: updated.createdAt.toISOString(),
    updatedAt: updated.updatedAt.toISOString(),
    listingsCount: updated._count.listings,
    dealerProfile: updated.dealerProfile
      ? {
          id: updated.dealerProfile.id,
          companyName: updated.dealerProfile.companyName,
          slug: updated.dealerProfile.slug,
          isVerified: updated.dealerProfile.isVerified,
          verificationStatus: updated.dealerProfile
            .verificationStatus as DealerVerificationStatus,
          subscriptionStatus: updated.dealerProfile
            .subscriptionStatus as SubscriptionStatus,
        }
      : null,
  };
}

export async function listAdminPayments(
  query: AdminPaymentQueryInput,
): Promise<PaginatedAdminPaymentsResponse> {
  const where: Prisma.PaymentWhereInput = {};

  if (query.status) {
    where.status = query.status;
  }

  if (query.type) {
    where.type = query.type;
  }

  const page = query.page;
  const limit = query.limit;
  const skip = (page - 1) * limit;

  const [rows, total] = await Promise.all([
    prisma.payment.findMany({
      where,
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
            role: true,
            dealerProfile: {
              select: {
                companyName: true,
              },
            },
          },
        },
        listing: {
          select: {
            id: true,
            title: true,
            slug: true,
          },
        },
      },
      orderBy: [{ createdAt: "desc" }],
      skip,
      take: limit,
    }),
    prisma.payment.count({ where }),
  ]);

  const items: AdminPaymentDto[] = rows.map((row) => ({
    id: row.id,
    userId: row.userId,
    listingId: row.listingId,
    stripePaymentIntentId: row.stripePaymentIntentId,
    stripeRefundId: row.stripeRefundId,
    refundedAt: row.refundedAt ? row.refundedAt.toISOString() : null,
    amount: Number(row.amount),
    currency: row.currency,
    type: row.type as PaymentType,
    status: row.status as PaymentStatus,
    createdAt: row.createdAt.toISOString(),
    user: {
      id: row.user.id,
      fullName: row.user.fullName,
      email: row.user.email,
      role: row.user.role as UserRole,
      companyName: row.user.dealerProfile?.companyName ?? null,
    },
    listing: row.listing,
  }));

  return {
    items,
    pagination: buildPagination(total, page, limit),
  };
}
