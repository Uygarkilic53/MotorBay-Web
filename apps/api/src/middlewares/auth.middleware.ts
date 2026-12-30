import type { Request, RequestHandler } from "express";
import type { UserRole } from "@repo/shared";
import { prisma } from "../config/prisma.js";
import { redis } from "../config/redis.js";
import {
  ACCESS_TOKEN_COOKIE,
  verifyAccessToken,
} from "../modules/auth/auth.utils.js";
import { AppError } from "./error-handler.js";

const AUTH_USER_CACHE_PREFIX = "auth:user:";
const AUTH_USER_CACHE_TTL_SECONDS = 45;

interface CachedAuthUser {
  id: string;
  email: string;
  role: UserRole;
  isActive: boolean;
}

function authUserCacheKey(userId: string): string {
  return `${AUTH_USER_CACHE_PREFIX}${userId}`;
}

export async function invalidateAuthUserCache(userId: string): Promise<void> {
  if (redis.status !== "ready") {
    return;
  }
  try {
    await redis.del(authUserCacheKey(userId));
  } catch {
    // Fail open if Redis is temporarily unavailable
  }
}

async function resolveAuthUser(userId: string): Promise<CachedAuthUser | null> {
  if (redis.status === "ready") {
    try {
      const cached = await redis.get(authUserCacheKey(userId));
      if (cached) {
        return JSON.parse(cached) as CachedAuthUser;
      }
    } catch {
      // Fail open to database lookup
    }
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      role: true,
      isActive: true,
    },
  });

  if (!user) {
    return null;
  }

  const entry: CachedAuthUser = {
    id: user.id,
    email: user.email,
    role: user.role as UserRole,
    isActive: user.isActive,
  };

  if (redis.status === "ready") {
    void redis
      .set(
        authUserCacheKey(userId),
        JSON.stringify(entry),
        "EX",
        AUTH_USER_CACHE_TTL_SECONDS,
      )
      .catch(() => {});
  }

  return entry;
}

function extractAccessToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token.length > 0) {
      return token;
    }
  }

  const cookieToken = req.cookies?.[ACCESS_TOKEN_COOKIE];
  if (typeof cookieToken === "string" && cookieToken.trim().length > 0) {
    return cookieToken.trim();
  }

  return null;
}

export const requireAuth: RequestHandler = async (req, _res, next) => {
  try {
    const token = extractAccessToken(req);
    if (!token) {
      next(new AppError("Authentication required", 401, "UNAUTHORIZED"));
      return;
    }

    const payload = verifyAccessToken(token);
    if (!payload) {
      next(
        new AppError("Invalid or expired access token", 401, "UNAUTHORIZED"),
      );
      return;
    }

    const user = await resolveAuthUser(payload.sub);

    if (!user) {
      next(new AppError("User account not found", 401, "UNAUTHORIZED"));
      return;
    }

    if (!user.isActive) {
      next(new AppError("Account is deactivated", 403, "ACCOUNT_INACTIVE"));
      return;
    }

    req.user = {
      id: user.id,
      email: user.email,
      role: user.role,
    };

    next();
  } catch (error) {
    next(error);
  }
};

export const optionalAuth: RequestHandler = async (req, _res, next) => {
  try {
    const token = extractAccessToken(req);
    if (!token) {
      next();
      return;
    }

    const payload = verifyAccessToken(token);
    if (!payload) {
      next();
      return;
    }

    const user = await resolveAuthUser(payload.sub);

    if (user && user.isActive) {
      req.user = {
        id: user.id,
        email: user.email,
        role: user.role,
      };
    }

    next();
  } catch {
    next();
  }
};

export function requireRole(...roles: UserRole[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) {
      next(new AppError("Authentication required", 401, "UNAUTHORIZED"));
      return;
    }

    if (!roles.includes(req.user.role)) {
      next(
        new AppError(
          "You do not have permission to access this resource",
          403,
          "FORBIDDEN",
        ),
      );
      return;
    }

    next();
  };
}
