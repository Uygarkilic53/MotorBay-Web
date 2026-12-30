import type { Request, RequestHandler } from "express";
import { env } from "../config/env.js";
import { redis } from "../config/redis.js";
import { AppError } from "./error-handler.js";

export interface RateLimitRule {
  keyPrefix: string;
  windowSeconds: number;
  maxRequests: number;
  keyGenerator?: (req: Request) => string;
  skip?: (req: Request) => boolean;
  skipSuccessfulRequests?: boolean;
}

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

interface CheckResult {
  rule: RateLimitRule;
  redisKey: string;
  count: number;
  remaining: number;
  ttlSeconds: number;
  exceeded: boolean;
}

function defaultKeyGenerator(req: Request): string {
  return `ip:${req.ip || "unknown"}`;
}

function aiChatKeyGenerator(req: Request): string {
  return req.user ? `user:${req.user.id}` : `ip:${req.ip || "unknown"}`;
}

async function consumeRule(
  rule: RateLimitRule,
  req: Request,
): Promise<CheckResult> {
  const keyPart = (rule.keyGenerator ?? defaultKeyGenerator)(req);
  const redisKey = `${rule.keyPrefix}:${keyPart}`;
  const raw = (await redis.eval(
    INCR_WITH_EXPIRE_LUA,
    1,
    redisKey,
    String(rule.windowSeconds),
  )) as [number | string, number | string];

  const count = Number(raw[0]);
  const ttlSeconds = Math.max(1, Number(raw[1]));
  const remaining = Math.max(0, rule.maxRequests - count);

  return {
    rule,
    redisKey,
    count,
    remaining,
    ttlSeconds,
    exceeded: count > rule.maxRequests,
  };
}

function setRateLimitHeaders(
  res: Parameters<RequestHandler>[1],
  result: CheckResult,
): void {
  res.setHeader("RateLimit-Limit", String(result.rule.maxRequests));
  res.setHeader("RateLimit-Remaining", String(result.remaining));
  res.setHeader("RateLimit-Reset", String(result.ttlSeconds));
  if (result.exceeded) {
    res.setHeader("Retry-After", String(result.ttlSeconds));
  }
}

export function createRateLimiter(rule: RateLimitRule): RequestHandler {
  return createMultiRateLimiter([rule]);
}

export function createMultiRateLimiter(rules: RateLimitRule[]): RequestHandler {
  return async (req, res, next) => {
    if (!env.RATE_LIMIT_ENABLED || rules.length === 0) {
      next();
      return;
    }

    const applicableRules = rules.filter((rule) => !rule.skip?.(req));
    if (applicableRules.length === 0) {
      next();
      return;
    }

    if (redis.status !== "ready") {
      next();
      return;
    }

    try {
      const results: CheckResult[] = [];
      for (const rule of applicableRules) {
        const result = await consumeRule(rule, req);
        results.push(result);
      }

      const failing = results
        .filter((r) => r.exceeded)
        .sort((a, b) => b.ttlSeconds - a.ttlSeconds)[0];

      if (failing) {
        setRateLimitHeaders(res, failing);
        next(
          new AppError(
            "Too many requests. Please try again later.",
            429,
            "RATE_LIMIT_EXCEEDED",
          ),
        );
        return;
      }

      const mostConstrained = [...results].sort((a, b) => {
        const ratioA = a.remaining / a.rule.maxRequests;
        const ratioB = b.remaining / b.rule.maxRequests;
        return ratioA - ratioB;
      })[0];

      if (mostConstrained) {
        setRateLimitHeaders(res, mostConstrained);
      }

      for (const result of results) {
        if (result.rule.skipSuccessfulRequests) {
          res.once("finish", () => {
            if (res.statusCode < 400 && redis.status === "ready") {
              void redis.eval(SAFE_DECR_LUA, 1, result.redisKey).catch(() => {});
            }
          });
        }
      }

      next();
    } catch (error) {
      if (env.NODE_ENV !== "test") {
        console.warn(
          "[rate-limit] Redis unavailable, failing open:",
          error instanceof Error ? error.message : error,
        );
      }
      next();
    }
  };
}

function shouldSkipGlobalLimit(req: Request): boolean {
  const path = req.path;
  return (
    path === "/health" ||
    path.startsWith("/health/") ||
    path === "/payments/webhook" ||
    path === "/notifications/stream"
  );
}

export const globalApiRateLimiter = createRateLimiter({
  keyPrefix: "rl:api:global",
  windowSeconds: 60,
  maxRequests: 300,
  skip: shouldSkipGlobalLimit,
});

export const authLoginRateLimiter = createMultiRateLimiter([
  {
    keyPrefix: "rl:auth:login:failed",
    windowSeconds: 900,
    maxRequests: 15,
    skipSuccessfulRequests: true,
  },
  {
    keyPrefix: "rl:auth:login:total",
    windowSeconds: 900,
    maxRequests: 60,
  },
]);

export const authRegisterRateLimiter = createRateLimiter({
  keyPrefix: "rl:auth:register",
  windowSeconds: 900,
  maxRequests: 15,
});

export const authRefreshRateLimiter = createRateLimiter({
  keyPrefix: "rl:auth:refresh",
  windowSeconds: 900,
  maxRequests: 15,
});

export const aiChatRateLimiter = createMultiRateLimiter([
  {
    keyPrefix: "rl:ai:chat:min",
    windowSeconds: 60,
    maxRequests: 10,
    keyGenerator: aiChatKeyGenerator,
  },
  {
    keyPrefix: "rl:ai:chat:day",
    windowSeconds: 86_400,
    maxRequests: 100,
    keyGenerator: aiChatKeyGenerator,
  },
]);
