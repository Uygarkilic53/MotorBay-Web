import {
  DealerVerificationStatus as PrismaDealerVerificationStatus,
  ListingStatus,
  SubscriptionStatus as PrismaSubscriptionStatus,
  UserRole as PrismaUserRole,
  type Prisma,
} from "@prisma/client";
import {
  NotificationType,
  UserRole,
  type DealerProfileDto,
  type PublicDealerDto,
  type ResubmitDealerApplicationInput,
  type ResubmitDealerApplicationResponseDto,
  type UpdateDealerProfileInput,
  type UpgradeToDealerInput,
  type UpgradeToDealerResponseDto,
} from "@repo/shared";
import { prisma } from "../../config/prisma.js";
import { redis } from "../../config/redis.js";
import { invalidateAuthUserCache } from "../../middlewares/auth.middleware.js";
import { AppError } from "../../middlewares/error-handler.js";
import {
  generateUniqueDealerSlug,
  issueAuthSession,
} from "../auth/auth.service.js";
import { toAuthUserDto, toDealerProfileDto } from "../auth/auth.utils.js";
import {
  createNotificationInTx,
  publishCreatedNotification,
} from "../notifications/index.js";

const PUBLIC_DEALERS_CACHE_KEY = "dealers:public:v1";
const PUBLIC_DEALERS_CACHE_TTL_SECONDS = 45;

export async function invalidatePublicDealersCache(): Promise<void> {
  if (redis.status !== "ready") {
    return;
  }
  try {
    await redis.del(PUBLIC_DEALERS_CACHE_KEY);
  } catch {
    // Fail open if Redis is temporarily unavailable
  }
}

export async function listPublicDealers(): Promise<PublicDealerDto[]> {
  if (redis.status === "ready") {
    try {
      const cached = await redis.get(PUBLIC_DEALERS_CACHE_KEY);
      if (cached) {
        return JSON.parse(cached) as PublicDealerDto[];
      }
    } catch {
      // Fail open to database query
    }
  }

  const now = new Date();
  const dealers = await prisma.dealerProfile.findMany({
    where: {
      isVerified: true,
      verificationStatus: PrismaDealerVerificationStatus.VERIFIED,
      user: {
        isActive: true,
      },
    },
    include: {
      user: {
        select: {
          fullName: true,
          phone: true,
          _count: {
            select: {
              listings: {
                where: {
                  status: ListingStatus.PUBLISHED,
                  OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
                },
              },
            },
          },
        },
      },
    },
    orderBy: [{ isVerified: "desc" }, { companyName: "asc" }],
  });

  const result = dealers.map((dealer) => ({
    ...toDealerProfileDto(dealer),
    listingsCount: dealer.user._count.listings,
    ownerName: dealer.user.fullName,
    phone: dealer.user.phone,
  }));

  if (redis.status === "ready") {
    void redis
      .set(
        PUBLIC_DEALERS_CACHE_KEY,
        JSON.stringify(result),
        "EX",
        PUBLIC_DEALERS_CACHE_TTL_SECONDS,
      )
      .catch(() => {});
  }

  return result;
}

export async function updateCurrentDealerProfile(
  userId: string,
  input: UpdateDealerProfileInput,
): Promise<DealerProfileDto> {
  const existingProfile = await prisma.dealerProfile.findUnique({
    where: { userId },
    select: { id: true, isVerified: true, verificationStatus: true },
  });

  if (!existingProfile) {
    throw new AppError(
      "Dealer profile not found",
      404,
      "DEALER_PROFILE_NOT_FOUND",
    );
  }

  if (
    !existingProfile.isVerified ||
    existingProfile.verificationStatus !==
      PrismaDealerVerificationStatus.VERIFIED
  ) {
    throw new AppError(
      "Your dealership must be verified by an administrator before editing showroom settings.",
      403,
      "DEALER_NOT_VERIFIED",
    );
  }

  // Strictly whitelist mutable dealership fields; never allow self-modifying
  // isVerified, stripeCustomerId, subscriptionStatus, subscriptionEndsAt, taxNumber, or slug.
  const data: Prisma.DealerProfileUpdateInput = {};

  if (input.companyName !== undefined) {
    data.companyName = input.companyName;
  }

  if (input.city !== undefined) {
    data.city = input.city;
  }

  if (input.district !== undefined) {
    data.district = input.district;
  }

  if (input.address !== undefined) {
    data.address = input.address;
  }

  if (input.logoUrl !== undefined) {
    data.logoUrl = input.logoUrl;
  }

  const updatedProfile = await prisma.dealerProfile.update({
    where: { userId },
    data,
  });

  await invalidatePublicDealersCache();

  return toDealerProfileDto(updatedProfile);
}

export async function upgradeIndividualToDealer(
  userId: string,
  input: UpgradeToDealerInput,
): Promise<UpgradeToDealerResponseDto> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { dealerProfile: true },
  });

  if (!user) {
    throw new AppError("User not found", 404, "USER_NOT_FOUND");
  }

  if (user.role === PrismaUserRole.DEALER || user.dealerProfile) {
    throw new AppError(
      "This account is already registered as a dealership.",
      400,
      "ALREADY_DEALER",
    );
  }

  if (user.role !== PrismaUserRole.INDIVIDUAL) {
    throw new AppError(
      "Only individual accounts can upgrade to a dealership.",
      403,
      "FORBIDDEN",
    );
  }

  const normalizedTaxNumber = input.taxNumber.trim().toUpperCase();

  const existingTax = await prisma.dealerProfile.findUnique({
    where: { taxNumber: normalizedTaxNumber },
    select: { id: true },
  });

  if (existingTax) {
    throw new AppError(
      "A dealership with this tax number already exists.",
      409,
      "TAX_NUMBER_ALREADY_EXISTS",
    );
  }

  // Keep user.role as INDIVIDUAL and preserve any active Individual Pro subscription
  // until an administrator approves the dealership application.
  const { updatedUser, notification } = await prisma.$transaction(
    async (tx) => {
      const slug = await generateUniqueDealerSlug(tx, input.companyName);

      const dealerProfile = await tx.dealerProfile.create({
        data: {
          userId: user.id,
          companyName: input.companyName,
          slug,
          taxNumber: normalizedTaxNumber,
          city: input.city,
          district: input.district,
          address: input.address,
          logoUrl: input.logoUrl ?? null,
          isVerified: false,
          verificationStatus: PrismaDealerVerificationStatus.PENDING,
          rejectionReason: null,
          stripeCustomerId: user.stripeCustomerId,
          subscriptionStatus: PrismaSubscriptionStatus.NONE,
          subscriptionEndsAt: null,
        },
      });

      const createdNotification = await createNotificationInTx(tx, {
        userId: user.id,
        type: NotificationType.DEALER_UPGRADED,
        title: "Dealership application submitted",
        message: `Your dealership application for "${input.companyName}" has been submitted for admin verification. You can continue using your account as an individual until approved.`,
        actionUrl: "/dealerships",
        metadata: {
          dealerProfileId: dealerProfile.id,
          companyName: input.companyName,
          dealerSlug: slug,
        },
      });

      return {
        updatedUser: {
          ...user,
          dealerProfile,
        },
        notification: createdNotification,
      };
    },
  );

  void publishCreatedNotification(user.id, notification);
  await invalidateAuthUserCache(user.id);

  const session = await issueAuthSession({
    ...updatedUser,
    role: UserRole.INDIVIDUAL,
  } as typeof updatedUser);

  return {
    user: session.user,
    dealerProfile: session.user.dealerProfile!,
    tokens: session.tokens,
    subscriptionCancelled: false,
    proratedRefundTry: null,
  };
}

export async function resubmitDealerApplication(
  userId: string,
  input: ResubmitDealerApplicationInput,
): Promise<ResubmitDealerApplicationResponseDto> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { dealerProfile: true },
  });

  if (!user) {
    throw new AppError("User not found", 404, "USER_NOT_FOUND");
  }

  if (!user.dealerProfile) {
    throw new AppError(
      "No dealership application found for this account.",
      404,
      "DEALER_PROFILE_NOT_FOUND",
    );
  }

  if (
    user.dealerProfile.verificationStatus !==
    PrismaDealerVerificationStatus.REJECTED
  ) {
    throw new AppError(
      "Only rejected dealership applications can be edited and resubmitted.",
      400,
      "APPLICATION_NOT_REJECTED",
    );
  }

  const normalizedTaxNumber = input.taxNumber.trim().toUpperCase();

  const existingTax = await prisma.dealerProfile.findFirst({
    where: {
      taxNumber: normalizedTaxNumber,
      id: { not: user.dealerProfile.id },
    },
    select: { id: true },
  });

  if (existingTax) {
    throw new AppError(
      "A dealership with this tax number already exists.",
      409,
      "TAX_NUMBER_ALREADY_EXISTS",
    );
  }

  const { updatedUser, notification } = await prisma.$transaction(
    async (tx) => {
      const slug =
        input.companyName.trim() !== user.dealerProfile!.companyName
          ? await generateUniqueDealerSlug(tx, input.companyName)
          : user.dealerProfile!.slug;

      const updatedProfile = await tx.dealerProfile.update({
        where: { id: user.dealerProfile!.id },
        data: {
          companyName: input.companyName,
          slug,
          taxNumber: normalizedTaxNumber,
          city: input.city,
          district: input.district,
          address: input.address,
          ...(input.logoUrl !== undefined ? { logoUrl: input.logoUrl } : {}),
          isVerified: false,
          verificationStatus: PrismaDealerVerificationStatus.PENDING,
          rejectionReason: null,
        },
      });

      const createdNotification = await createNotificationInTx(tx, {
        userId: user.id,
        type: NotificationType.DEALER_UPGRADED,
        title: "Dealership application resubmitted",
        message: `Your updated dealership application for "${input.companyName}" has been resubmitted and is awaiting admin verification.`,
        actionUrl: "/dealerships",
        metadata: {
          dealerProfileId: updatedProfile.id,
          companyName: input.companyName,
          dealerSlug: slug,
          resubmitted: true,
        },
      });

      return {
        updatedUser: {
          ...user,
          dealerProfile: updatedProfile,
        },
        notification: createdNotification,
      };
    },
  );

  void publishCreatedNotification(user.id, notification);

  const authUser = toAuthUserDto(updatedUser);

  return {
    user: authUser,
    dealerProfile: authUser.dealerProfile!,
  };
}
