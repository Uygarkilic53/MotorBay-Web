import type { ServiceStatus } from "@repo/shared";
import { env } from "./env.js";
import { prisma } from "./prisma.js";

export interface DatabaseConfig {
  connectionString: string;
}

export const dbConfig: DatabaseConfig = {
  connectionString: env.DATABASE_URL,
};

let databaseStatus: ServiceStatus = "disconnected";

export async function connectDatabase(): Promise<void> {
  try {
    await prisma.$connect();
    await prisma.$queryRaw`SELECT 1`;
    databaseStatus = "connected";
  } catch (error) {
    databaseStatus = "disconnected";
    throw error;
  }
}

export async function disconnectDatabase(): Promise<void> {
  await prisma.$disconnect();
  databaseStatus = "disconnected";
}

export async function getDatabaseHealth(): Promise<ServiceStatus> {
  try {
    await prisma.$queryRaw`SELECT 1`;
    databaseStatus = "connected";
  } catch {
    databaseStatus = "disconnected";
  }

  return databaseStatus;
}
