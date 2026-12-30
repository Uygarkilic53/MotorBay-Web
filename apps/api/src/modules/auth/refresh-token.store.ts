import { redis } from "../../config/redis.js";
import { REFRESH_TOKEN_TTL_SECONDS } from "./auth.utils.js";

function buildRefreshTokenKey(userId: string, tokenId: string): string {
  return `refresh:${userId}:${tokenId}`;
}

export async function storeRefreshToken(
  userId: string,
  tokenId: string,
): Promise<void> {
  const key = buildRefreshTokenKey(userId, tokenId);
  const value = JSON.stringify({
    userId,
    tokenId,
    createdAt: new Date().toISOString(),
  });

  await redis.set(key, value, "EX", REFRESH_TOKEN_TTL_SECONDS);
}

export async function consumeRefreshToken(
  userId: string,
  tokenId: string,
): Promise<boolean> {
  const key = buildRefreshTokenKey(userId, tokenId);
  const deletedCount = await redis.del(key);
  return deletedCount === 1;
}

export async function deleteRefreshToken(
  userId: string,
  tokenId: string,
): Promise<void> {
  const key = buildRefreshTokenKey(userId, tokenId);
  await redis.del(key);
}

export async function revokeAllUserRefreshTokens(
  userId: string,
): Promise<number> {
  const pattern = `refresh:${userId}:*`;
  let cursor = "0";
  let deletedTotal = 0;

  do {
    const [nextCursor, keys] = await redis.scan(
      cursor,
      "MATCH",
      pattern,
      "COUNT",
      100,
    );
    cursor = nextCursor;

    if (keys.length > 0) {
      const deleted = await redis.del(...keys);
      deletedTotal += deleted;
    }
  } while (cursor !== "0");

  return deletedTotal;
}
