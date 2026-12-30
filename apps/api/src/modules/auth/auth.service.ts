import { randomBytes } from "node:crypto";
import {
  DealerVerificationStatus as PrismaDealerVerificationStatus,
  Prisma,
  UserRole as PrismaUserRole,
} from "@prisma/client";
import {
  NotificationType,
  UserRole,
  type AuthSessionResponse,
  type AuthUserDto,
  type LoginInput,
  type RegisterInput,
} from "@repo/shared";
import { env } from "../../config/env.js";
import { prisma } from "../../config/prisma.js";
import { AppError } from "../../middlewares/error-handler.js";
import {
  createNotificationInTx,
  publishCreatedNotification,
} from "../notifications/index.js";
import {
  hashPassword,
  signAccessToken,
  signRefreshToken,
  slugifyText,
  toAuthUserDto,
  verifyPassword,
  verifyRefreshToken,
  type UserWithDealerProfile,
} from "./auth.utils.js";
import {
  consumeRefreshToken,
  deleteRefreshToken,
  storeRefreshToken,
} from "./refresh-token.store.js";

export async function generateUniqueDealerSlug(
  tx: Prisma.TransactionClient,
  companyName: string,
): Promise<string> {
  const baseSlug = slugifyText(companyName);

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const candidate = attempt === 0 ? baseSlug : `${baseSlug}-${attempt + 1}`;
    const existing = await tx.dealerProfile.findUnique({
      where: { slug: candidate },
      select: { id: true },
    });

    if (!existing) {
      return candidate;
    }
  }

  return `${baseSlug}-${randomBytes(3).toString("hex")}`;
}

export async function issueAuthSession(
  user: UserWithDealerProfile,
): Promise<AuthSessionResponse> {
  const accessToken = signAccessToken({
    id: user.id,
    email: user.email,
    role: user.role as UserRole,
  });
  const { token: refreshToken, tokenId } = signRefreshToken(user.id);

  await storeRefreshToken(user.id, tokenId);

  return {
    user: toAuthUserDto(user),
    tokens: {
      accessToken,
      refreshToken,
      accessTokenExpiresIn: env.JWT_ACCESS_EXPIRES_IN,
      refreshTokenExpiresIn: env.JWT_REFRESH_EXPIRES_IN,
    },
  };
}

export async function registerUser(
  input: RegisterInput,
): Promise<AuthSessionResponse> {
  const existingUser = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true },
  });

  if (existingUser) {
    throw new AppError(
      "An account with this email already exists",
      409,
      "EMAIL_ALREADY_EXISTS",
    );
  }

  const normalizedTaxNumber = input.dealerProfile?.taxNumber
    .trim()
    .toUpperCase();

  if (input.role === UserRole.DEALER) {
    if (!input.dealerProfile || !normalizedTaxNumber) {
      throw new AppError(
        "Dealer profile is required when role is DEALER",
        400,
        "VALIDATION_ERROR",
      );
    }

    const existingTaxNumber = await prisma.dealerProfile.findUnique({
      where: { taxNumber: normalizedTaxNumber },
      select: { id: true },
    });

    if (existingTaxNumber) {
      throw new AppError(
        "A dealership with this tax number already exists",
        409,
        "TAX_NUMBER_ALREADY_EXISTS",
      );
    }
  }

  const passwordHash = await hashPassword(input.password);

  let createdNotification:
    | Awaited<ReturnType<typeof createNotificationInTx>>
    | null = null;

  const createdUser: UserWithDealerProfile =
    input.role === UserRole.DEALER && input.dealerProfile && normalizedTaxNumber
      ? await prisma.$transaction(async (tx) => {
          // Keep user role as INDIVIDUAL until an admin verifies the dealership.
          const user = await tx.user.create({
            data: {
              email: input.email,
              passwordHash,
              fullName: input.fullName,
              phone: input.phone ?? null,
              role: PrismaUserRole.INDIVIDUAL,
            },
          });

          const slug = await generateUniqueDealerSlug(
            tx,
            input.dealerProfile!.companyName,
          );

          const dealerProfile = await tx.dealerProfile.create({
            data: {
              userId: user.id,
              companyName: input.dealerProfile!.companyName,
              slug,
              taxNumber: normalizedTaxNumber,
              city: input.dealerProfile!.city,
              district: input.dealerProfile!.district,
              address: input.dealerProfile!.address,
              isVerified: false,
              verificationStatus: PrismaDealerVerificationStatus.PENDING,
              rejectionReason: null,
            },
          });

          createdNotification = await createNotificationInTx(tx, {
            userId: user.id,
            type: NotificationType.DEALER_UPGRADED,
            title: "Dealership application submitted",
            message: `Your dealership application for "${input.dealerProfile!.companyName}" has been submitted for admin verification. Your account remains an Individual account until approved.`,
            actionUrl: "/dealerships",
            metadata: {
              dealerProfileId: dealerProfile.id,
              companyName: input.dealerProfile!.companyName,
              dealerSlug: slug,
            },
          });

          return {
            ...user,
            dealerProfile,
          };
        })
      : await prisma.user.create({
          data: {
            email: input.email,
            passwordHash,
            fullName: input.fullName,
            phone: input.phone ?? null,
            role: PrismaUserRole.INDIVIDUAL,
          },
          include: {
            dealerProfile: true,
          },
        });

  if (createdNotification) {
    void publishCreatedNotification(createdUser.id, createdNotification);
  }

  return issueAuthSession(createdUser);
}

export async function loginUser(
  input: LoginInput,
): Promise<AuthSessionResponse> {
  const user = await prisma.user.findUnique({
    where: { email: input.email },
    include: { dealerProfile: true },
  });

  if (!user) {
    throw new AppError("Invalid email or password", 401, "INVALID_CREDENTIALS");
  }

  const isPasswordValid = await verifyPassword(
    input.password,
    user.passwordHash,
  );

  if (!isPasswordValid) {
    throw new AppError("Invalid email or password", 401, "INVALID_CREDENTIALS");
  }

  if (!user.isActive) {
    throw new AppError("Account is deactivated", 403, "ACCOUNT_INACTIVE");
  }

  return issueAuthSession(user);
}

export async function refreshSession(
  refreshToken: string | undefined,
): Promise<AuthSessionResponse> {
  if (!refreshToken) {
    throw new AppError("Refresh token is required", 401, "UNAUTHORIZED");
  }

  const payload = verifyRefreshToken(refreshToken);
  if (!payload) {
    throw new AppError(
      "Invalid or expired refresh token",
      401,
      "UNAUTHORIZED",
    );
  }

  const wasActive = await consumeRefreshToken(payload.sub, payload.jti);
  if (!wasActive) {
    throw new AppError(
      "Refresh token has been revoked or expired",
      401,
      "UNAUTHORIZED",
    );
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    include: { dealerProfile: true },
  });

  if (!user) {
    throw new AppError("User account not found", 401, "UNAUTHORIZED");
  }

  if (!user.isActive) {
    throw new AppError("Account is deactivated", 403, "ACCOUNT_INACTIVE");
  }

  return issueAuthSession(user);
}

export async function logoutSession(
  refreshToken: string | undefined,
): Promise<void> {
  if (!refreshToken) {
    return;
  }

  const payload = verifyRefreshToken(refreshToken);
  if (payload) {
    await deleteRefreshToken(payload.sub, payload.jti);
  }
}

export async function getCurrentUser(userId: string): Promise<AuthUserDto> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { dealerProfile: true },
  });

  if (!user) {
    throw new AppError("User not found", 404, "NOT_FOUND");
  }

  return toAuthUserDto(user);
}
