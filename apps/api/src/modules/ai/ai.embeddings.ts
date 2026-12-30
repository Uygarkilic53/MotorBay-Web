import { env, resolveEffectiveAiProvider } from "../../config/env.js";
import { prisma } from "../../config/prisma.js";
import { AppError } from "../../middlewares/error-handler.js";
import {
  EMBEDDING_VECTOR_DIMENSIONS,
  getAiProvider,
} from "../../providers/ai/index.js";

const DEFAULT_SWEEP_INTERVAL_MS = 120_000;
const STARTUP_DELAY_MS = 5_000;
const RATE_LIMIT_BACKOFF_MS = 15 * 60 * 1000; // 15 minutes backoff on free-tier 429

let startupTimer: NodeJS.Timeout | null = null;
let schedulerTimer: NodeJS.Timeout | null = null;
let syncInFlight: Promise<{ synced: number; failed: number }> | null = null;
let rateLimitBackoffUntil = 0;

interface PendingEmbeddingRow {
  listing_id: string;
  content: string;
}

export function formatPgVectorLiteral(vector: number[]): string {
  if (vector.length !== EMBEDDING_VECTOR_DIMENSIONS) {
    throw new Error(
      `Invalid vector dimension: expected ${EMBEDDING_VECTOR_DIMENSIONS}, got ${vector.length}`,
    );
  }
  const safeValues = vector.map((n) => {
    if (!Number.isFinite(n)) {
      throw new Error("Non-finite number in embedding vector");
    }
    return Number(n.toFixed(7));
  });
  return `[${safeValues.join(",")}]`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runEmbeddingSyncBatch(options?: {
  listingId?: string;
  batchSize?: number;
}): Promise<{ synced: number; failed: number }> {
  if (!env.AI_EMBEDDING_SYNC_ENABLED) {
    return { synced: 0, failed: 0 };
  }

  if (resolveEffectiveAiProvider(env) !== "gemini") {
    return { synced: 0, failed: 0 };
  }

  if (Date.now() < rateLimitBackoffUntil) {
    return { synced: 0, failed: 0 };
  }

  const provider = getAiProvider();
  if (!(await provider.isAvailable())) {
    return { synced: 0, failed: 0 };
  }

  const limit = Math.max(
    1,
    Math.min(50, options?.batchSize ?? env.AI_EMBEDDING_BATCH_SIZE),
  );

  const rows = options?.listingId
    ? await prisma.$queryRaw<PendingEmbeddingRow[]>`
        SELECT le.listing_id::text AS listing_id, le.content
        FROM listing_embeddings le
        INNER JOIN listings l ON l.id = le.listing_id
        INNER JOIN users u ON u.id = l.seller_id
        WHERE le.listing_id = ${options.listingId}::uuid
          AND le.embedding IS NULL
          AND l.status = 'PUBLISHED'
          AND (l.expires_at IS NULL OR l.expires_at > NOW())
          AND u.is_active = true
        LIMIT 1
      `
    : await prisma.$queryRaw<PendingEmbeddingRow[]>`
        SELECT le.listing_id::text AS listing_id, le.content
        FROM listing_embeddings le
        INNER JOIN listings l ON l.id = le.listing_id
        INNER JOIN users u ON u.id = l.seller_id
        WHERE le.embedding IS NULL
          AND l.status = 'PUBLISHED'
          AND (l.expires_at IS NULL OR l.expires_at > NOW())
          AND u.is_active = true
        ORDER BY le.updated_at DESC
        LIMIT ${limit}
      `;

  if (rows.length === 0) {
    return { synced: 0, failed: 0 };
  }

  let synced = 0;
  let failed = 0;

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i]!;
    if (Date.now() < rateLimitBackoffUntil) {
      break;
    }

    try {
      const result = await provider.generateEmbedding(
        row.content,
        "RETRIEVAL_DOCUMENT",
      );
      const vectorLiteral = formatPgVectorLiteral(result.embedding);

      await prisma.$executeRaw`
        UPDATE listing_embeddings
        SET embedding = ${vectorLiteral}::vector(768), updated_at = NOW()
        WHERE listing_id = ${row.listing_id}::uuid
      `;

      synced += 1;
    } catch (error) {
      failed += 1;
      if (
        error instanceof AppError &&
        error.code === "AI_UPSTREAM_RATE_LIMITED"
      ) {
        rateLimitBackoffUntil = Date.now() + RATE_LIMIT_BACKOFF_MS;
        console.warn(
          "[ai-embeddings] Gemini free-tier quota hit; pausing embedding sync for 15 minutes.",
        );
        break;
      }

      if (env.NODE_ENV !== "test") {
        console.warn(
          `[ai-embeddings] Failed to embed listing ${row.listing_id}:`,
          error instanceof Error ? error.message : error,
        );
      }
    }

    // Gentle pacing between embedding calls to stay well inside free-tier RPM limits
    if (i < rows.length - 1 && env.AI_EMBEDDING_DELAY_MS > 0) {
      await sleep(env.AI_EMBEDDING_DELAY_MS);
    }
  }

  if (synced > 0 && env.NODE_ENV !== "test") {
    console.log(
      `[ai-embeddings] Synced ${synced} listing embedding vector(s)${failed > 0 ? ` (${failed} failed)` : ""}.`,
    );
  }

  return { synced, failed };
}

export async function syncPendingListingEmbeddings(options?: {
  listingId?: string;
  batchSize?: number;
}): Promise<{ synced: number; failed: number }> {
  if (syncInFlight) {
    return syncInFlight;
  }

  syncInFlight = runEmbeddingSyncBatch(options).finally(() => {
    syncInFlight = null;
  });

  return syncInFlight;
}

export function triggerListingEmbeddingSync(listingId?: string): void {
  if (
    env.NODE_ENV === "test" ||
    !env.AI_EMBEDDING_SYNC_ENABLED ||
    resolveEffectiveAiProvider(env) !== "gemini"
  ) {
    return;
  }

  void syncPendingListingEmbeddings(listingId ? { listingId } : undefined).catch(
    (error: unknown) => {
      console.warn(
        "[ai-embeddings] Background trigger failed:",
        error instanceof Error ? error.message : error,
      );
    },
  );
}

export function startListingEmbeddingScheduler(
  intervalMs = DEFAULT_SWEEP_INTERVAL_MS,
): void {
  if (
    schedulerTimer ||
    startupTimer ||
    !env.AI_EMBEDDING_SYNC_ENABLED ||
    resolveEffectiveAiProvider(env) !== "gemini"
  ) {
    return;
  }

  startupTimer = setTimeout(() => {
    startupTimer = null;
    void syncPendingListingEmbeddings().catch((error: unknown) => {
      console.warn(
        "[ai-embeddings] Startup sweep failed:",
        error instanceof Error ? error.message : error,
      );
    });
  }, STARTUP_DELAY_MS);

  schedulerTimer = setInterval(() => {
    void syncPendingListingEmbeddings().catch((error: unknown) => {
      console.warn(
        "[ai-embeddings] Scheduled sweep failed:",
        error instanceof Error ? error.message : error,
      );
    });
  }, intervalMs);
}

export function stopListingEmbeddingScheduler(): void {
  if (startupTimer) {
    clearTimeout(startupTimer);
    startupTimer = null;
  }
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
}
