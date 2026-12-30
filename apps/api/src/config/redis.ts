import type { ServiceStatus } from "@repo/shared";
import { Redis } from "ioredis";
import { env } from "./env.js";

export interface RedisConfig {
  url: string;
}

export const redisConfig: RedisConfig = {
  url: env.REDIS_URL,
};

let redisStatus: ServiceStatus = "disconnected";

export const redis = new Redis(env.REDIS_URL, {
  lazyConnect: true,
  maxRetriesPerRequest: 3,
  enableReadyCheck: true,
});

export function createRedisSubscriber(): Redis {
  const sub = redis.duplicate({
    lazyConnect: true,
    maxRetriesPerRequest: null,
    enableReadyCheck: true,
  });

  sub.on("error", (error: Error) => {
    if (env.NODE_ENV !== "test") {
      console.error("[redis:sub] Connection error:", error.message || error);
    }
  });

  return sub;
}

redis.on("ready", () => {
  redisStatus = "connected";
});

redis.on("close", () => {
  redisStatus = "disconnected";
});

redis.on("error", (error: Error) => {
  redisStatus = "disconnected";
  if (env.NODE_ENV !== "test") {
    console.error("[redis] Connection error:", error.message || error);
  }
});

export async function connectRedis(): Promise<void> {
  try {
    if (redis.status === "wait") {
      await redis.connect();
    }
    await redis.ping();
    redisStatus = "connected";
  } catch (error) {
    redisStatus = "disconnected";
    throw error;
  }
}

export async function disconnectRedis(): Promise<void> {
  if (redis.status === "end") {
    redisStatus = "disconnected";
    return;
  }

  try {
    await redis.quit();
  } catch {
    redis.disconnect();
  } finally {
    redisStatus = "disconnected";
  }
}

export async function getRedisHealth(): Promise<ServiceStatus> {
  try {
    const pong = await redis.ping();
    redisStatus = pong === "PONG" ? "connected" : "disconnected";
  } catch {
    redisStatus = "disconnected";
  }

  return redisStatus;
}
