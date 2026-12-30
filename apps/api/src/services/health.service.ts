import type { HealthResponse } from "@repo/shared";
import { getDatabaseHealth, getRedisHealth } from "../config/index.js";

export async function getSystemHealth(): Promise<HealthResponse> {
  const [redis, database] = await Promise.all([
    getRedisHealth(),
    getDatabaseHealth(),
  ]);

  const isHealthy = redis === "connected" && database === "connected";

  return {
    status: isHealthy ? "ok" : "degraded",
    timestamp: new Date().toISOString(),
    services: {
      redis,
      database,
    },
  };
}
