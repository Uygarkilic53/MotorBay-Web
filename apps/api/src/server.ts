import { app } from "./app.js";
import {
  connectDatabase,
  connectRedis,
  disconnectDatabase,
  disconnectRedis,
  env,
} from "./config/index.js";
import {
  startListingExpirationScheduler,
  stopListingExpirationScheduler,
} from "./modules/listings/index.js";
import {
  startListingEmbeddingScheduler,
  stopListingEmbeddingScheduler,
} from "./modules/ai/ai.embeddings.js";
import { shutdownNotificationPubSub } from "./modules/notifications/index.js";
import {
  startSubscriptionLifecycleScheduler,
  stopSubscriptionLifecycleScheduler,
} from "./modules/payments/index.js";

async function bootstrap(): Promise<void> {
  await Promise.all([connectDatabase(), connectRedis()]);
  startListingExpirationScheduler();
  startSubscriptionLifecycleScheduler();
  startListingEmbeddingScheduler();

  const server = app.listen(env.API_PORT, () => {
    console.log(
      `[api] Server listening on http://localhost:${env.API_PORT} (${env.NODE_ENV})`,
    );
    console.log(
      `[api] Swagger docs available at http://localhost:${env.API_PORT}/api/docs`,
    );
  });

  const shutdown = async (signal: string): Promise<void> => {
    console.log(`[api] Received ${signal}, shutting down gracefully...`);
    stopListingExpirationScheduler();
    stopSubscriptionLifecycleScheduler();
    stopListingEmbeddingScheduler();
    server.close(async () => {
      await Promise.all([
        shutdownNotificationPubSub(),
        disconnectDatabase(),
        disconnectRedis(),
      ]);
      process.exit(0);
    });
  };

  process.on("SIGINT", () => {
    void shutdown("SIGINT");
  });

  process.on("SIGTERM", () => {
    void shutdown("SIGTERM");
  });
}

bootstrap().catch((error: unknown) => {
  console.error("[api] Failed to start server:", error);
  process.exit(1);
});
