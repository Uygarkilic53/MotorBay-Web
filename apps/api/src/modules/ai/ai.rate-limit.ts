import type { Request, RequestHandler } from "express";
import {
  UserRole,
  type AiChatQuotaDto,
  type AiQuotaTier,
} from "@repo/shared";
import { env } from "../../config/env.js";
import { redis } from "../../config/redis.js";
import { AppError } from "../../middlewares/error-handler.js";
import { resolvePublishFeeEligibility } from "../payments/payments.service.js";

const MINUTE_WINDOW_SECONDS = 60;
const DAY_WINDOW_SECONDS = 86_400;
const TIER_CACHE_TTL_SECONDS = 60;

const INCR_WITH_EXPIRE_LUA = `
local current = redis.call("INCR", KEYS[1])
if current == 1 then
  redis.call("EXPIRE", KEYS[1], ARGV[1])
end
local ttl = redis.call("TTL", KEYS[1])
if ttl < 0 then
  redis.call("EXPIRE", KEYS[1], ARGV[1])
  ttl = tonumber(ARGV[1])
end
return { current, ttl }
`;

const SAFE_DECR_LUA = `
local current = redis.call("GET", KEYS[1])
if current and tonumber(current) > 0 then
  return redis.call("DECR", KEYS[1])
end
return 0
`;

export interface AiTierLimits {
  tier: AiQuotaTier;
  minuteLimit: number;
  dailyLimit: number;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      aiQuota?: AiChatQuotaDto;
    }
  }
}

function getUtcDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function getMinuteKey(userId: string): string {
  return `rl:ai:chat:v2:min:${userId}`;
}

function getDailyKey(userId: string): string {
  return `rl:ai:chat:v2:day:${getUtcDateKey()}:${userId}`;
}

function getGlobalReqKey(): string {
  return `rl:ai:global:req:${getUtcDateKey()}`;
}

function getGlobalTokenKey(): string {
  return `rl:ai:global:tok:${getUtcDateKey()}`;
}

function getTierCacheKey(userId: string): string {
  return `ai:tier:${userId}`;
}

export function getLimitsForTier(tier: AiQuotaTier): AiTierLimits {
  switch (tier) {
    case "ADMIN":
      return {
        tier: "ADMIN",
        minuteLimit: env.AI_RATE_LIMIT_ADMIN_PER_MIN,
        dailyLimit: env.AI_RATE_LIMIT_ADMIN_PER_DAY,
      };
    case "PRO":
      return {
        tier: "PRO",
        minuteLimit: env.AI_RATE_LIMIT_PRO_PER_MIN,
        dailyLimit: env.AI_RATE_LIMIT_PRO_PER_DAY,
      };
    case "FREE":
    default:
      return {
        tier: "FREE",
        minuteLimit: env.AI_RATE_LIMIT_FREE_PER_MIN,
        dailyLimit: env.AI_RATE_LIMIT_FREE_PER_DAY,
      };
  }
}

export async function resolveUserAiTier(
  userId: string,
  role: UserRole,
): Promise<AiQuotaTier> {
  if (role === UserRole.ADMIN) {
    return "ADMIN";
  }

  if (redis.status === "ready") {
    try {
      const cached = await redis.get(getTierCacheKey(userId));
      if (cached === "PRO" || cached === "FREE" || cached === "ADMIN") {
        return cached;
      }
    } catch {
      // ignore cache read failures
    }
  }

  let tier: AiQuotaTier = "FREE";
  try {
    const eligibility = await resolvePublishFeeEligibility(userId);
    if (
      eligibility.plan === "INDIVIDUAL_PRO" ||
      eligibility.plan === "DEALER_PRO"
    ) {
      tier = "PRO";
    }
  } catch (error) {
    if (env.NODE_ENV !== "test") {
      console.warn(
        "[ai-rate-limit] Failed to resolve subscription tier, defaulting to FREE:",
        error instanceof Error ? error.message : error,
      );
    }
  }

  if (redis.status === "ready") {
    void redis
      .set(getTierCacheKey(userId), tier, "EX", TIER_CACHE_TTL_SECONDS)
      .catch(() => {});
  }

  return tier;
}

export async function getAiQuotaSnapshot(
  userId: string,
  role: UserRole,
): Promise<AiChatQuotaDto> {
  const tier = await resolveUserAiTier(userId, role);
  const limits = getLimitsForTier(tier);

  if (!env.RATE_LIMIT_ENABLED || redis.status !== "ready") {
    return {
      tier,
      minuteLimit: limits.minuteLimit,
      minuteRemaining: limits.minuteLimit,
      minuteResetSeconds: 0,
      dailyLimit: limits.dailyLimit,
      dailyRemaining: limits.dailyLimit,
      dailyResetSeconds: 0,
    };
  }

  try {
    const minKey = getMinuteKey(userId);
    const dayKey = getDailyKey(userId);

    const [minCountRaw, minTtlRaw, dayCountRaw, dayTtlRaw] = await Promise.all([
      redis.get(minKey),
      redis.ttl(minKey),
      redis.get(dayKey),
      redis.ttl(dayKey),
    ]);

    const minCount = Math.max(0, Number(minCountRaw ?? 0));
    const dayCount = Math.max(0, Number(dayCountRaw ?? 0));

    return {
      tier,
      minuteLimit: limits.minuteLimit,
      minuteRemaining: Math.max(0, limits.minuteLimit - minCount),
      minuteResetSeconds: minTtlRaw > 0 ? minTtlRaw : 0,
      dailyLimit: limits.dailyLimit,
      dailyRemaining: Math.max(0, limits.dailyLimit - dayCount),
      dailyResetSeconds: dayTtlRaw > 0 ? dayTtlRaw : 0,
    };
  } catch {
    return {
      tier,
      minuteLimit: limits.minuteLimit,
      minuteRemaining: limits.minuteLimit,
      minuteResetSeconds: 0,
      dailyLimit: limits.dailyLimit,
      dailyRemaining: limits.dailyLimit,
      dailyResetSeconds: 0,
    };
  }
}

export async function recordGlobalAiTokens(totalTokens: number): Promise<void> {
  if (!env.RATE_LIMIT_ENABLED || redis.status !== "ready" || totalTokens <= 0) {
    return;
  }

  try {
    const key = getGlobalTokenKey();
    const updated = await redis.incrby(key, Math.round(totalTokens));
    if (updated === Math.round(totalTokens)) {
      await redis.expire(key, DAY_WINDOW_SECONDS);
    }
  } catch {
    // non-fatal telemetry update
  }
}

function setRateLimitHeaders(
  res: Parameters<RequestHandler>[1],
  limit: number,
  remaining: number,
  resetSeconds: number,
  exceeded: boolean,
): void {
  res.setHeader("RateLimit-Limit", String(limit));
  res.setHeader("RateLimit-Remaining", String(Math.max(0, remaining)));
  res.setHeader("RateLimit-Reset", String(Math.max(1, resetSeconds)));
  if (exceeded) {
    res.setHeader("Retry-After", String(Math.max(1, resetSeconds)));
  }
}

/**
 * Authenticated, plan-tiered Redis rate limiter + global daily circuit breaker
 * for POST /api/ai/chat. Must be mounted AFTER requireAuth.
 */
export const aiTieredRateLimiter: RequestHandler = async (req: Request, res, next) => {
  if (!req.user) {
    next(new AppError("Authentication required", 401, "UNAUTHORIZED"));
    return;
  }

  const tier = await resolveUserAiTier(req.user.id, req.user.role);
  const limits = getLimitsForTier(tier);

  if (!env.RATE_LIMIT_ENABLED || redis.status !== "ready") {
    req.aiQuota = {
      tier,
      minuteLimit: limits.minuteLimit,
      minuteRemaining: Math.max(0, limits.minuteLimit - 1),
      minuteResetSeconds: MINUTE_WINDOW_SECONDS,
      dailyLimit: limits.dailyLimit,
      dailyRemaining: Math.max(0, limits.dailyLimit - 1),
      dailyResetSeconds: DAY_WINDOW_SECONDS,
    };
    next();
    return;
  }

  try {
    // 1. Check global daily token budget BEFORE incrementing user counters
    const globalTokenKey = getGlobalTokenKey();
    const globalTokensUsed = Number((await redis.get(globalTokenKey)) ?? 0);
    if (globalTokensUsed >= env.AI_GLOBAL_DAILY_TOKEN_LIMIT) {
      const ttl = Math.max(60, await redis.ttl(globalTokenKey));
      res.setHeader("Retry-After", String(ttl));
      next(
        new AppError(
          "MotorBay Assistant has reached its platform-wide daily capacity. Please try again tomorrow.",
          503,
          "AI_DAILY_BUDGET_EXCEEDED",
        ),
      );
      return;
    }

    // 2. Check global daily request cap
    const globalReqKey = getGlobalReqKey();
    const globalReqRaw = (await redis.eval(
      INCR_WITH_EXPIRE_LUA,
      1,
      globalReqKey,
      String(DAY_WINDOW_SECONDS),
    )) as [number | string, number | string];
    const globalReqCount = Number(globalReqRaw[0]);
    const globalReqTtl = Math.max(60, Number(globalReqRaw[1]));

    if (globalReqCount > env.AI_GLOBAL_DAILY_REQUEST_LIMIT) {
      void redis.eval(SAFE_DECR_LUA, 1, globalReqKey).catch(() => {});
      res.setHeader("Retry-After", String(globalReqTtl));
      next(
        new AppError(
          "MotorBay Assistant has reached its platform-wide daily request limit. Please try again tomorrow.",
          503,
          "AI_DAILY_BUDGET_EXCEEDED",
        ),
      );
      return;
    }

    // 3. Consume per-user minute & daily windows atomically
    const minKey = getMinuteKey(req.user.id);
    const dayKey = getDailyKey(req.user.id);

    const [minRaw, dayRaw] = (await Promise.all([
      redis.eval(INCR_WITH_EXPIRE_LUA, 1, minKey, String(MINUTE_WINDOW_SECONDS)),
      redis.eval(INCR_WITH_EXPIRE_LUA, 1, dayKey, String(DAY_WINDOW_SECONDS)),
    ])) as [[number | string, number | string], [number | string, number | string]];

    const minCount = Number(minRaw[0]);
    const minTtl = Math.max(1, Number(minRaw[1]));
    const dayCount = Number(dayRaw[0]);
    const dayTtl = Math.max(1, Number(dayRaw[1]));

    const minExceeded = minCount > limits.minuteLimit;
    const dayExceeded = dayCount > limits.dailyLimit;

    if (minExceeded || dayExceeded) {
      // Roll back global request counter and any non-exceeded user counter so rejected calls don't burn daily budget
      void redis.eval(SAFE_DECR_LUA, 1, globalReqKey).catch(() => {});
      if (minExceeded && !dayExceeded) {
        void redis.eval(SAFE_DECR_LUA, 1, dayKey).catch(() => {});
      }
      if (dayExceeded && !minExceeded) {
        void redis.eval(SAFE_DECR_LUA, 1, minKey).catch(() => {});
      }

      if (dayExceeded) {
        setRateLimitHeaders(res, limits.dailyLimit, 0, dayTtl, true);
        next(
          new AppError(
            `Daily MotorBay Assistant limit reached (${limits.dailyLimit}/day for ${tier} tier). Please try again tomorrow.`,
            429,
            "RATE_LIMIT_EXCEEDED",
            [{ path: "quota", message: "daily" }],
          ),
        );
        return;
      }

      setRateLimitHeaders(res, limits.minuteLimit, 0, minTtl, true);
      next(
        new AppError(
          `Too many assistant messages right now (${limits.minuteLimit}/min). Please wait ${minTtl}s and try again.`,
          429,
          "RATE_LIMIT_EXCEEDED",
          [{ path: "quota", message: "minute" }],
        ),
      );
      return;
    }

    const minuteRemaining = Math.max(0, limits.minuteLimit - minCount);
    const dailyRemaining = Math.max(0, limits.dailyLimit - dayCount);

    // Report the tighter remaining ratio in standard RateLimit-* headers
    const minRatio = minuteRemaining / limits.minuteLimit;
    const dayRatio = dailyRemaining / limits.dailyLimit;
    if (minRatio <= dayRatio) {
      setRateLimitHeaders(res, limits.minuteLimit, minuteRemaining, minTtl, false);
    } else {
      setRateLimitHeaders(res, limits.dailyLimit, dailyRemaining, dayTtl, false);
    }

    req.aiQuota = {
      tier,
      minuteLimit: limits.minuteLimit,
      minuteRemaining,
      minuteResetSeconds: minTtl,
      dailyLimit: limits.dailyLimit,
      dailyRemaining,
      dailyResetSeconds: dayTtl,
    };

    // Roll back daily & global request quota if validation (400) or upstream failure (5xx) occurs,
    // while keeping per-minute count incremented to prevent malformed-request flooding.
    res.once("finish", () => {
      if (
        (res.statusCode === 400 || res.statusCode >= 500) &&
        redis.status === "ready"
      ) {
        void redis.eval(SAFE_DECR_LUA, 1, dayKey).catch(() => {});
        void redis.eval(SAFE_DECR_LUA, 1, globalReqKey).catch(() => {});
      }
    });

    next();
  } catch (error) {
    if (env.NODE_ENV !== "test") {
      console.warn(
        "[ai-rate-limit] Redis unavailable, failing open:",
        error instanceof Error ? error.message : error,
      );
    }
    req.aiQuota = {
      tier,
      minuteLimit: limits.minuteLimit,
      minuteRemaining: limits.minuteLimit,
      minuteResetSeconds: 0,
      dailyLimit: limits.dailyLimit,
      dailyRemaining: limits.dailyLimit,
      dailyResetSeconds: 0,
    };
    next();
  }
};
