import { randomUUID } from "node:crypto";
import compression from "compression";
import cookieParser from "cookie-parser";
import cors from "cors";
import express, { type Express } from "express";
import helmet from "helmet";
import { env } from "./config/index.js";
import { errorHandler, notFoundHandler } from "./middlewares/index.js";
import { handleStripeWebhook } from "./modules/payments/index.js";
import { apiRouter } from "./routers/index.js";

function shouldCompressResponse(
  req: express.Request,
  res: express.Response,
): boolean {
  if (
    req.path === "/api/notifications/stream" ||
    req.originalUrl.startsWith("/api/notifications/stream") ||
    req.headers.accept?.includes("text/event-stream")
  ) {
    return false;
  }
  return compression.filter(req, res);
}

export function createApp(): Express {
  const app = express();
  app.set("trust proxy", 1);

  app.use((req, res, next) => {
    const startNs = process.hrtime.bigint();
    const incomingId = req.headers["x-request-id"];
    const requestId =
      typeof incomingId === "string" && incomingId.trim().length > 0
        ? incomingId.trim().slice(0, 128)
        : randomUUID();

    res.setHeader("X-Request-Id", requestId);

    const originalWriteHead = res.writeHead;
    res.writeHead = function writeHead(
      this: express.Response,
      ...args: Parameters<typeof originalWriteHead>
    ) {
      if (!res.headersSent) {
        const elapsedMs = Number(process.hrtime.bigint() - startNs) / 1e6;
        res.setHeader("X-Response-Time", `${elapsedMs.toFixed(2)}ms`);
      }
      return Reflect.apply(originalWriteHead, this, args);
    } as typeof res.writeHead;

    next();
  });

  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN,
      credentials: true,
      exposedHeaders: [
        "Retry-After",
        "RateLimit-Limit",
        "RateLimit-Remaining",
        "RateLimit-Reset",
        "X-Request-Id",
        "X-Response-Time",
      ],
    }),
  );

  app.use(compression({ filter: shouldCompressResponse }));

  // Stripe webhook requires the raw request body before express.json() parses it.
  app.post(
    "/api/payments/webhook",
    express.raw({ type: "application/json" }),
    handleStripeWebhook,
  );

  app.use(cookieParser());
  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: true }));

  app.use("/api", apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export const app = createApp();
