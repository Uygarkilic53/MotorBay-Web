import {
  randomBytes,
  randomUUID,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import type { CookieOptions, Response } from "express";
import type {
  DealerProfile as PrismaDealerProfile,
  User as PrismaUser,
} from "@prisma/client";
import type {
  AuthUserDto,
  DealerProfileDto,
  DealerVerificationStatus,
  LanguagePreference,
  SubscriptionStatus,
  ThemePreference,
  UserRole,
} from "@repo/shared";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { env } from "../../config/env.js";

const scryptAsync = promisify(scrypt);
const SCRYPT_KEY_LENGTH = 64;
const SCRYPT_SALT_BYTES = 16;

export const ACCESS_TOKEN_COOKIE = "accessToken";
export const REFRESH_TOKEN_COOKIE = "refreshToken";

export interface AccessTokenPayload {
  sub: string;
  email: string;
  role: UserRole;
  typ: "access";
}

export interface RefreshTokenPayload {
  sub: string;
  jti: string;
  typ: "refresh";
}

const DURATION_MULTIPLIERS_SECONDS: Record<string, number> = {
  s: 1,
  m: 60,
  h: 60 * 60,
  d: 60 * 60 * 24,
  w: 60 * 60 * 24 * 7,
};

export function parseDurationToSeconds(duration: string): number {
  const match = /^(\d+)([smhdw]?)$/i.exec(duration.trim());
  const rawAmount = match?.[1];
  if (!match || !rawAmount) {
    throw new Error(`Invalid duration string: ${duration}`);
  }

  const amount = Number.parseInt(rawAmount, 10);
  const unit = (match[2] ?? "s").toLowerCase();
  const multiplier = DURATION_MULTIPLIERS_SECONDS[unit];

  if (!multiplier || amount <= 0) {
    throw new Error(`Invalid duration value: ${duration}`);
  }

  return amount * multiplier;
}

export const ACCESS_TOKEN_TTL_SECONDS = parseDurationToSeconds(
  env.JWT_ACCESS_EXPIRES_IN,
);
export const REFRESH_TOKEN_TTL_SECONDS = parseDurationToSeconds(
  env.JWT_REFRESH_EXPIRES_IN,
);

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SCRYPT_SALT_BYTES).toString("hex");
  const derivedKey = (await scryptAsync(
    password,
    salt,
    SCRYPT_KEY_LENGTH,
  )) as Buffer;
  return `scrypt$${salt}$${derivedKey.toString("hex")}`;
}

export async function verifyPassword(
  password: string,
  passwordHash: string,
): Promise<boolean> {
  // Async scrypt offloads hashing to libuv's threadpool (non-blocking under load)
  if (passwordHash.startsWith("scrypt$")) {
    const parts = passwordHash.split("$");
    const salt = parts[1];
    const storedHex = parts[2];
    if (parts.length !== 3 || !salt || !storedHex) {
      return false;
    }
    const derived = (await scryptAsync(
      password,
      salt,
      SCRYPT_KEY_LENGTH,
    )) as Buffer;
    const stored = Buffer.from(storedHex, "hex");
    if (derived.length !== stored.length) {
      return false;
    }
    return timingSafeEqual(derived, stored);
  }

  // Backward compatibility for any legacy bcrypt hashes
  return bcrypt.compare(password, passwordHash);
}

export function signAccessToken(payload: {
  id: string;
  email: string;
  role: UserRole;
}): string {
  const tokenPayload: AccessTokenPayload = {
    sub: payload.id,
    email: payload.email,
    role: payload.role,
    typ: "access",
  };

  return jwt.sign(tokenPayload, env.JWT_ACCESS_SECRET, {
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
  });
}

export function signRefreshToken(userId: string): {
  token: string;
  tokenId: string;
} {
  const tokenId = randomUUID();
  const tokenPayload: RefreshTokenPayload = {
    sub: userId,
    jti: tokenId,
    typ: "refresh",
  };

  const token = jwt.sign(tokenPayload, env.JWT_REFRESH_SECRET, {
    expiresIn: REFRESH_TOKEN_TTL_SECONDS,
  });

  return { token, tokenId };
}

export function verifyAccessToken(token: string): AccessTokenPayload | null {
  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET);
    if (
      typeof decoded !== "object" ||
      decoded === null ||
      decoded.typ !== "access" ||
      typeof decoded.sub !== "string" ||
      typeof decoded.email !== "string" ||
      typeof decoded.role !== "string"
    ) {
      return null;
    }

    return {
      sub: decoded.sub,
      email: decoded.email,
      role: decoded.role as UserRole,
      typ: "access",
    };
  } catch {
    return null;
  }
}

export function verifyRefreshToken(token: string): RefreshTokenPayload | null {
  try {
    const decoded = jwt.verify(token, env.JWT_REFRESH_SECRET);
    if (
      typeof decoded !== "object" ||
      decoded === null ||
      decoded.typ !== "refresh" ||
      typeof decoded.sub !== "string" ||
      typeof decoded.jti !== "string"
    ) {
      return null;
    }

    return {
      sub: decoded.sub,
      jti: decoded.jti,
      typ: "refresh",
    };
  } catch {
    return null;
  }
}

function getBaseCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: env.NODE_ENV === "production",
    path: "/",
  };
}

export function setAuthCookies(
  res: Response,
  accessToken: string,
  refreshToken: string,
): void {
  const baseOptions = getBaseCookieOptions();

  res.cookie(ACCESS_TOKEN_COOKIE, accessToken, {
    ...baseOptions,
    maxAge: ACCESS_TOKEN_TTL_SECONDS * 1000,
  });

  res.cookie(REFRESH_TOKEN_COOKIE, refreshToken, {
    ...baseOptions,
    maxAge: REFRESH_TOKEN_TTL_SECONDS * 1000,
  });
}

export function clearAuthCookies(res: Response): void {
  const baseOptions = getBaseCookieOptions();
  res.clearCookie(ACCESS_TOKEN_COOKIE, baseOptions);
  res.clearCookie(REFRESH_TOKEN_COOKIE, baseOptions);
}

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

export function slugifyText(input: string): string {
  const transliterated = input.replace(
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

  return slug || "dealer";
}

export function toDealerProfileDto(
  profile: PrismaDealerProfile,
): DealerProfileDto {
  return {
    id: profile.id,
    userId: profile.userId,
    companyName: profile.companyName,
    slug: profile.slug,
    taxNumber: profile.taxNumber,
    logoUrl: profile.logoUrl,
    city: profile.city,
    district: profile.district,
    address: profile.address,
    isVerified: profile.isVerified,
    verificationStatus: profile.verificationStatus as DealerVerificationStatus,
    rejectionReason: profile.rejectionReason ?? null,
    subscriptionStatus: profile.subscriptionStatus as SubscriptionStatus,
    subscriptionEndsAt: profile.subscriptionEndsAt
      ? profile.subscriptionEndsAt.toISOString()
      : null,
    createdAt: profile.createdAt.toISOString(),
    updatedAt: profile.updatedAt.toISOString(),
  };
}

export type UserWithDealerProfile = PrismaUser & {
  dealerProfile?: PrismaDealerProfile | null;
};

export function toAuthUserDto(user: UserWithDealerProfile): AuthUserDto {
  const effectiveStatus =
    user.subscriptionStatus !== "NONE"
      ? user.subscriptionStatus
      : (user.dealerProfile?.subscriptionStatus ?? "NONE");
  const effectiveEndsAt =
    user.subscriptionEndsAt ?? user.dealerProfile?.subscriptionEndsAt ?? null;

  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    phone: user.phone,
    role: user.role as UserRole,
    themePreference: user.themePreference as ThemePreference,
    languagePreference: user.languagePreference as LanguagePreference,
    isActive: user.isActive,
    subscriptionStatus: effectiveStatus as SubscriptionStatus,
    subscriptionEndsAt: effectiveEndsAt ? effectiveEndsAt.toISOString() : null,
    subscriptionCancelAtPeriodEnd: user.subscriptionCancelAtPeriodEnd,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
    dealerProfile: user.dealerProfile
      ? toDealerProfileDto(user.dealerProfile)
      : null,
  };
}
