import type { ErrorRequestHandler, RequestHandler } from "express";
import { Prisma } from "@prisma/client";
import type { ApiErrorDetail, ApiErrorResponse } from "@repo/shared";
import multer from "multer";
import { ZodError } from "zod";
import { env } from "../config/env.js";

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: ApiErrorDetail[];

  constructor(
    message: string,
    statusCode = 500,
    code = "INTERNAL_SERVER_ERROR",
    details?: ApiErrorDetail[],
  ) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(
    new AppError(
      `Route not found: ${req.method} ${req.originalUrl}`,
      404,
      "NOT_FOUND",
    ),
  );
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (
    err instanceof SyntaxError &&
    "status" in err &&
    (err as { status?: number }).status === 400 &&
    "body" in err
  ) {
    const payload: ApiErrorResponse = {
      success: false,
      error: {
        code: "INVALID_JSON",
        message: "Malformed JSON request body",
      },
    };

    res.status(400).json(payload);
    return;
  }

  const isZodError =
    err instanceof ZodError ||
    (typeof err === "object" &&
      err !== null &&
      (err as { name?: string }).name === "ZodError" &&
      Array.isArray((err as { issues?: unknown }).issues));

  if (isZodError) {
    const zodErr = err as ZodError;
    const details: ApiErrorDetail[] = zodErr.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message,
    }));

    const payload: ApiErrorResponse = {
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Request validation failed",
        details,
      },
    };

    res.status(400).json(payload);
    return;
  }

  if (err instanceof multer.MulterError) {
    const message =
      err.code === "LIMIT_FILE_SIZE"
        ? "Each image must be at most 5MB"
        : err.code === "LIMIT_FILE_COUNT"
          ? "You can upload up to 10 images at once"
          : err.message;

    const payload: ApiErrorResponse = {
      success: false,
      error: {
        code: "UPLOAD_ERROR",
        message,
      },
    };

    res.status(400).json(payload);
    return;
  }

  if (err instanceof AppError) {
    const payload: ApiErrorResponse = {
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
    };

    res.status(err.statusCode).json(payload);
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") {
      const target = Array.isArray(err.meta?.target)
        ? err.meta.target.join(", ")
        : "resource";
      const payload: ApiErrorResponse = {
        success: false,
        error: {
          code: "CONFLICT",
          message: `A record with this ${target} already exists`,
        },
      };

      res.status(409).json(payload);
      return;
    }

    if (err.code === "P2025") {
      const payload: ApiErrorResponse = {
        success: false,
        error: {
          code: "NOT_FOUND",
          message: "Requested record was not found",
        },
      };

      res.status(404).json(payload);
      return;
    }
  }

  if (env.NODE_ENV !== "test") {
    console.error("Unhandled error:", err);
  }

  const payload: ApiErrorResponse = {
    success: false,
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message:
        env.NODE_ENV === "production"
          ? "An unexpected error occurred"
          : err instanceof Error
            ? err.message
            : "Unknown error",
    },
  };

  res.status(500).json(payload);
};
