import {
  SubscriptionStatus,
  LanguagePreference,
  ThemePreference,
  UserRole,
} from "@repo/shared";
import type { JsonObject } from "swagger-ui-express";
import { env } from "../config/env.js";
import { adminPaths, adminSchemas } from "./admin.openapi.js";
import {
  marketplacePaths,
  marketplaceSchemas,
  marketplaceTags,
} from "./marketplace.openapi.js";
import {
  notificationsPaths,
  notificationsSchemas,
  notificationsTags,
} from "./notifications.openapi.js";

const errorDetailSchema = {
  type: "object",
  required: ["path", "message"],
  properties: {
    path: { type: "string", example: "email" },
    message: { type: "string", example: "Invalid email address" },
  },
};

const apiErrorResponseSchema = {
  type: "object",
  required: ["success", "error"],
  properties: {
    success: { type: "boolean", enum: [false], example: false },
    error: {
      type: "object",
      required: ["code", "message"],
      properties: {
        code: { type: "string", example: "VALIDATION_ERROR" },
        message: { type: "string", example: "Request validation failed" },
        details: {
          type: "array",
          items: { $ref: "#/components/schemas/ApiErrorDetail" },
        },
      },
    },
  },
};

function errorResponse(description: string, code: string, message: string) {
  return {
    description,
    content: {
      "application/json": {
        schema: { $ref: "#/components/schemas/ApiErrorResponse" },
        example: {
          success: false,
          error: {
            code,
            message,
          },
        },
      },
    },
  };
}

export const openApiDocument: JsonObject = {
  openapi: "3.0.3",
  info: {
    title: "MotorBay API",
    version: "0.1.0",
    description:
      "REST API documentation for the MotorBay automotive marketplace and dealership platform.\n\n" +
      "### Conventions\n" +
      "- Standard endpoints return `{ success: true, data: ... }` on success and `{ success: false, error: { code, message, details? } }` on failure.\n" +
      "- Protected endpoints accept either an `Authorization: Bearer <accessToken>` header or the `accessToken` HttpOnly cookie set on login/register/refresh.\n" +
      "- `/api/health` returns an unwrapped health check payload for infrastructure probes.",
  },
  servers: [
    {
      url: `http://localhost:${env.API_PORT}`,
      description: `Local API server (${env.NODE_ENV})`,
    },
  ],
  tags: [
    { name: "Health", description: "System and infrastructure health probes" },
    {
      name: "Auth",
      description:
        "Registration, login, JWT/cookie session refresh, logout, and current user lookup",
    },
    { name: "Users", description: "Authenticated user profile management" },
    {
      name: "Dealers",
      description: "Dealership directory & profile management (DEALER role for /me)",
    },
    ...marketplaceTags,
    ...notificationsTags,
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
        description: "JWT access token supplied via Authorization header.",
      },
      cookieAuth: {
        type: "apiKey",
        in: "cookie",
        name: "accessToken",
        description:
          "HttpOnly accessToken cookie automatically set by /api/auth/register, /api/auth/login, and /api/auth/refresh.",
      },
    },
    schemas: {
      ApiErrorDetail: errorDetailSchema,
      ApiErrorResponse: apiErrorResponseSchema,
      ServiceStatus: {
        type: "string",
        enum: ["connected", "disconnected", "placeholder"],
      },
      HealthResponse: {
        type: "object",
        required: ["status", "timestamp", "services"],
        properties: {
          status: { type: "string", enum: ["ok", "degraded"], example: "ok" },
          timestamp: {
            type: "string",
            format: "date-time",
            example: "2026-12-17T15:00:00.000Z",
          },
          services: {
            type: "object",
            required: ["redis", "database"],
            properties: {
              redis: { $ref: "#/components/schemas/ServiceStatus" },
              database: { $ref: "#/components/schemas/ServiceStatus" },
            },
          },
        },
      },
      UserRole: {
        type: "string",
        enum: Object.values(UserRole),
        example: UserRole.INDIVIDUAL,
      },
      RegisterRole: {
        type: "string",
        enum: [UserRole.INDIVIDUAL, UserRole.DEALER],
        default: UserRole.INDIVIDUAL,
        example: UserRole.INDIVIDUAL,
      },
      ThemePreference: {
        type: "string",
        enum: Object.values(ThemePreference),
        example: ThemePreference.DARK,
      },
      LanguagePreference: {
        type: "string",
        enum: Object.values(LanguagePreference),
        example: LanguagePreference.EN,
      },
      SubscriptionStatus: {
        type: "string",
        enum: Object.values(SubscriptionStatus),
        example: SubscriptionStatus.NONE,
      },
      DealerVerificationStatus: {
        type: "string",
        enum: ["PENDING", "VERIFIED", "REJECTED"],
        example: "PENDING",
      },
      RegisterDealerProfileInput: {
        type: "object",
        required: ["companyName", "taxNumber", "city", "district", "address"],
        properties: {
          companyName: {
            type: "string",
            minLength: 2,
            maxLength: 120,
            example: "Anatolia Auto Gallery",
          },
          taxNumber: {
            type: "string",
            minLength: 5,
            maxLength: 20,
            pattern: "^[A-Z0-9]+$",
            example: "DE292929291",
          },
          city: {
            type: "string",
            minLength: 2,
            maxLength: 60,
            example: "Istanbul",
          },
          district: {
            type: "string",
            minLength: 2,
            maxLength: 60,
            example: "Kadikoy",
          },
          address: {
            type: "string",
            minLength: 5,
            maxLength: 300,
            example: "Bagdat Caddesi No: 142, Kadikoy, Istanbul",
          },
        },
      },
      RegisterInput: {
        type: "object",
        required: ["email", "password", "fullName"],
        properties: {
          email: {
            type: "string",
            format: "email",
            maxLength: 255,
            example: "driver@motorbay.com",
          },
          password: {
            type: "string",
            format: "password",
            minLength: 8,
            maxLength: 128,
            example: "SuperSecret123!",
          },
          fullName: {
            type: "string",
            minLength: 2,
            maxLength: 100,
            example: "Ahmet Yilmaz",
          },
          phone: {
            type: "string",
            minLength: 7,
            maxLength: 20,
            pattern: "^\\+?[0-9\\s().-]+$",
            example: "+49 170 1234567",
          },
          role: { $ref: "#/components/schemas/RegisterRole" },
          dealerProfile: {
            $ref: "#/components/schemas/RegisterDealerProfileInput",
            description: "Required when role is DEALER.",
          },
        },
      },
      LoginInput: {
        type: "object",
        required: ["email", "password"],
        properties: {
          email: {
            type: "string",
            format: "email",
            maxLength: 255,
            example: "driver@motorbay.com",
          },
          password: {
            type: "string",
            format: "password",
            maxLength: 128,
            example: "SuperSecret123!",
          },
        },
      },
      RefreshTokenInput: {
        type: "object",
        properties: {
          refreshToken: {
            type: "string",
            minLength: 1,
            description:
              "Optional when the HttpOnly refreshToken cookie is present.",
          },
        },
      },
      UpdateProfileInput: {
        type: "object",
        minProperties: 1,
        description: "At least one field must be provided.",
        properties: {
          fullName: {
            type: "string",
            minLength: 2,
            maxLength: 100,
            example: "Ahmet Yilmaz",
          },
          phone: {
            type: "string",
            minLength: 7,
            maxLength: 20,
            pattern: "^\\+?[0-9\\s().-]+$",
            nullable: true,
            example: "+90 555 123 4567",
          },
          themePreference: { $ref: "#/components/schemas/ThemePreference" },
          languagePreference: {
            $ref: "#/components/schemas/LanguagePreference",
          },
        },
      },
      UpdateDealerProfileInput: {
        type: "object",
        minProperties: 1,
        description:
          "At least one mutable dealership field must be provided. Verification, subscription, taxNumber, and slug cannot be modified through this endpoint.",
        properties: {
          companyName: {
            type: "string",
            minLength: 2,
            maxLength: 120,
            example: "Anatolia Premium Motors",
          },
          city: {
            type: "string",
            minLength: 2,
            maxLength: 60,
            example: "Istanbul",
          },
          district: {
            type: "string",
            minLength: 2,
            maxLength: 60,
            example: "Besiktas",
          },
          address: {
            type: "string",
            minLength: 5,
            maxLength: 300,
            example: "Barbaros Bulvari No: 88, Besiktas, Istanbul",
          },
          logoUrl: {
            type: "string",
            format: "uri",
            maxLength: 500,
            nullable: true,
            example: "https://cdn.motorbay.com/dealers/anatolia-logo.png",
          },
        },
      },
      DealerProfileDto: {
        type: "object",
        required: [
          "id",
          "userId",
          "companyName",
          "slug",
          "taxNumber",
          "logoUrl",
          "city",
          "district",
          "address",
          "isVerified",
          "verificationStatus",
          "rejectionReason",
          "subscriptionStatus",
          "subscriptionEndsAt",
          "createdAt",
          "updatedAt",
        ],
        properties: {
          id: { type: "string", format: "uuid" },
          userId: { type: "string", format: "uuid" },
          companyName: { type: "string", example: "Anatolia Auto Gallery" },
          slug: { type: "string", example: "anatolia-auto-gallery" },
          taxNumber: { type: "string", example: "1234567890" },
          logoUrl: { type: "string", format: "uri", nullable: true },
          city: { type: "string", example: "Istanbul" },
          district: { type: "string", example: "Kadikoy" },
          address: {
            type: "string",
            example: "Bagdat Caddesi No: 142, Kadikoy, Istanbul",
          },
          isVerified: { type: "boolean", example: false },
          verificationStatus: {
            $ref: "#/components/schemas/DealerVerificationStatus",
          },
          rejectionReason: {
            type: "string",
            nullable: true,
            example: null,
          },
          subscriptionStatus: {
            $ref: "#/components/schemas/SubscriptionStatus",
          },
          subscriptionEndsAt: {
            type: "string",
            format: "date-time",
            nullable: true,
          },
          createdAt: { type: "string", format: "date-time" },
          updatedAt: { type: "string", format: "date-time" },
        },
      },
      ResubmitDealerApplicationInput: {
        type: "object",
        required: ["companyName", "taxNumber", "city", "district", "address"],
        properties: {
          companyName: {
            type: "string",
            minLength: 2,
            maxLength: 120,
            example: "Bosphorus & Söhne Oto A.Ş.",
          },
          taxNumber: {
            type: "string",
            minLength: 5,
            maxLength: 20,
            pattern: "^[A-Z0-9]+$",
            example: "DE292929291",
          },
          city: {
            type: "string",
            minLength: 2,
            maxLength: 60,
            example: "Istanbul",
          },
          district: {
            type: "string",
            minLength: 2,
            maxLength: 60,
            example: "Besiktas",
          },
          address: {
            type: "string",
            minLength: 5,
            maxLength: 300,
            example: "Barbaros Bulvari No: 88, Besiktas, Istanbul",
          },
          logoUrl: {
            type: "string",
            format: "uri",
            maxLength: 500,
            nullable: true,
          },
        },
      },
      AuthUserDto: {
        type: "object",
        required: [
          "id",
          "email",
          "fullName",
          "phone",
          "role",
          "themePreference",
          "languagePreference",
          "isActive",
          "subscriptionStatus",
          "subscriptionEndsAt",
          "subscriptionCancelAtPeriodEnd",
          "createdAt",
          "updatedAt",
          "dealerProfile",
        ],
        properties: {
          id: { type: "string", format: "uuid" },
          email: {
            type: "string",
            format: "email",
            example: "driver@motorbay.com",
          },
          fullName: { type: "string", example: "Ahmet Yilmaz" },
          phone: { type: "string", nullable: true, example: "+905551234567" },
          role: { $ref: "#/components/schemas/UserRole" },
          themePreference: { $ref: "#/components/schemas/ThemePreference" },
          languagePreference: {
            $ref: "#/components/schemas/LanguagePreference",
          },
          isActive: { type: "boolean", example: true },
          subscriptionStatus: {
            $ref: "#/components/schemas/SubscriptionStatus",
          },
          subscriptionEndsAt: {
            type: "string",
            format: "date-time",
            nullable: true,
          },
          subscriptionCancelAtPeriodEnd: {
            type: "boolean",
            example: false,
          },
          createdAt: { type: "string", format: "date-time" },
          updatedAt: { type: "string", format: "date-time" },
          dealerProfile: {
            allOf: [{ $ref: "#/components/schemas/DealerProfileDto" }],
            nullable: true,
          },
        },
      },
      AuthTokensDto: {
        type: "object",
        required: [
          "accessToken",
          "refreshToken",
          "accessTokenExpiresIn",
          "refreshTokenExpiresIn",
        ],
        properties: {
          accessToken: { type: "string" },
          refreshToken: { type: "string" },
          accessTokenExpiresIn: { type: "string", example: "15m" },
          refreshTokenExpiresIn: { type: "string", example: "7d" },
        },
      },
      AuthSessionResponse: {
        type: "object",
        required: ["user", "tokens"],
        properties: {
          user: { $ref: "#/components/schemas/AuthUserDto" },
          tokens: { $ref: "#/components/schemas/AuthTokensDto" },
        },
      },
      AuthSessionApiResponse: {
        type: "object",
        required: ["success", "data"],
        properties: {
          success: { type: "boolean", enum: [true], example: true },
          data: { $ref: "#/components/schemas/AuthSessionResponse" },
        },
      },
      CurrentUserApiResponse: {
        type: "object",
        required: ["success", "data"],
        properties: {
          success: { type: "boolean", enum: [true], example: true },
          data: {
            type: "object",
            required: ["user"],
            properties: {
              user: { $ref: "#/components/schemas/AuthUserDto" },
            },
          },
        },
      },
      DealerProfileApiResponse: {
        type: "object",
        required: ["success", "data"],
        properties: {
          success: { type: "boolean", enum: [true], example: true },
          data: {
            type: "object",
            required: ["dealerProfile"],
            properties: {
              dealerProfile: { $ref: "#/components/schemas/DealerProfileDto" },
            },
          },
        },
      },
      LogoutApiResponse: {
        type: "object",
        required: ["success", "data"],
        properties: {
          success: { type: "boolean", enum: [true], example: true },
          data: {
            type: "object",
            required: ["message"],
            properties: {
              message: { type: "string", example: "Logged out successfully" },
            },
          },
        },
      },
      ...marketplaceSchemas,
      ...notificationsSchemas,
      ...adminSchemas,
    },
    responses: {
      ValidationError: {
        description: "Validation failed or malformed JSON body",
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/ApiErrorResponse" },
            example: {
              success: false,
              error: {
                code: "VALIDATION_ERROR",
                message: "Request validation failed",
                details: [{ path: "email", message: "Invalid email address" }],
              },
            },
          },
        },
      },
      UnauthorizedError: errorResponse(
        "Missing, invalid, or expired authentication credentials",
        "UNAUTHORIZED",
        "Authentication required",
      ),
      ForbiddenError: errorResponse(
        "Authenticated user lacks required role or account is inactive",
        "FORBIDDEN",
        "You do not have permission to access this resource",
      ),
      NotFoundError: errorResponse(
        "Requested resource was not found",
        "NOT_FOUND",
        "Requested record was not found",
      ),
      RateLimitError: {
        description: "Too many requests — rate limit exceeded",
        headers: {
          "RateLimit-Limit": {
            schema: { type: "integer" },
            description: "Maximum requests allowed in the current window",
          },
          "RateLimit-Remaining": {
            schema: { type: "integer" },
            description: "Remaining requests in the current window",
          },
          "RateLimit-Reset": {
            schema: { type: "integer" },
            description: "Seconds until the rate limit window resets",
          },
          "Retry-After": {
            schema: { type: "integer" },
            description: "Seconds to wait before retrying",
          },
        },
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/ApiErrorResponse" },
            example: {
              success: false,
              error: {
                code: "RATE_LIMIT_EXCEEDED",
                message: "Too many requests. Please try again later.",
              },
            },
          },
        },
      },
    },
  },
  paths: {
    "/api/health": {
      get: {
        tags: ["Health"],
        summary: "Check API, PostgreSQL, and Redis health",
        description:
          "Returns live connectivity status for PostgreSQL and Redis dependencies.",
        responses: {
          "200": {
            description: "Health status payload",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/HealthResponse" },
              },
            },
          },
        },
      },
    },
    "/api/auth/register": {
      post: {
        tags: ["Auth"],
        summary: "Register a new individual or dealer account",
        description:
          "Creates a new user (and linked dealer profile when `role` is `DEALER`), sets HttpOnly auth cookies, and returns the session payload.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/RegisterInput" },
            },
          },
        },
        responses: {
          "201": {
            description: "Account registered and session issued",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/AuthSessionApiResponse" },
              },
            },
          },
          "400": { $ref: "#/components/responses/ValidationError" },
          "409": errorResponse(
            "Email or dealership tax number is already registered",
            "EMAIL_ALREADY_EXISTS",
            "An account with this email already exists",
          ),
          "429": { $ref: "#/components/responses/RateLimitError" },
        },
      },
    },
    "/api/auth/login": {
      post: {
        tags: ["Auth"],
        summary: "Authenticate with email and password",
        description:
          "Verifies credentials, stores a refresh token in Redis, sets HttpOnly cookies, and returns user details plus tokens.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/LoginInput" },
            },
          },
        },
        responses: {
          "200": {
            description: "Login successful",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/AuthSessionApiResponse" },
              },
            },
          },
          "400": { $ref: "#/components/responses/ValidationError" },
          "401": errorResponse(
            "Invalid email or password",
            "INVALID_CREDENTIALS",
            "Invalid email or password",
          ),
          "403": errorResponse(
            "Account is deactivated",
            "ACCOUNT_INACTIVE",
            "Account is deactivated",
          ),
          "429": { $ref: "#/components/responses/RateLimitError" },
        },
      },
    },
    "/api/auth/refresh": {
      post: {
        tags: ["Auth"],
        summary: "Rotate refresh token and issue a new session",
        description:
          "Accepts a refresh token in the JSON body or the `refreshToken` HttpOnly cookie, revokes the consumed token in Redis, and issues a fresh token pair.",
        requestBody: {
          required: false,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/RefreshTokenInput" },
            },
          },
        },
        responses: {
          "200": {
            description: "Session refreshed",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/AuthSessionApiResponse" },
              },
            },
          },
          "400": { $ref: "#/components/responses/ValidationError" },
          "401": { $ref: "#/components/responses/UnauthorizedError" },
          "403": errorResponse(
            "Account is deactivated",
            "ACCOUNT_INACTIVE",
            "Account is deactivated",
          ),
          "429": { $ref: "#/components/responses/RateLimitError" },
        },
      },
    },
    "/api/auth/logout": {
      post: {
        tags: ["Auth"],
        summary: "Revoke refresh token and clear auth cookies",
        description:
          "Revokes the provided refresh token (body or cookie) from Redis and clears HttpOnly auth cookies.",
        requestBody: {
          required: false,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/RefreshTokenInput" },
            },
          },
        },
        responses: {
          "200": {
            description: "Logged out successfully",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/LogoutApiResponse" },
              },
            },
          },
          "400": { $ref: "#/components/responses/ValidationError" },
        },
      },
    },
    "/api/auth/me": {
      get: {
        tags: ["Auth"],
        summary: "Get the currently authenticated user",
        security: [{ bearerAuth: [] }, { cookieAuth: [] }],
        responses: {
          "200": {
            description: "Authenticated user profile",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/CurrentUserApiResponse" },
              },
            },
          },
          "401": { $ref: "#/components/responses/UnauthorizedError" },
          "403": { $ref: "#/components/responses/ForbiddenError" },
          "404": { $ref: "#/components/responses/NotFoundError" },
        },
      },
    },
    "/api/users/me": {
      patch: {
        tags: ["Users"],
        summary: "Update the authenticated user's profile",
        description:
          "Updates `fullName`, `phone`, `themePreference`, and/or `languagePreference` for the currently authenticated user.",
        security: [{ bearerAuth: [] }, { cookieAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/UpdateProfileInput" },
            },
          },
        },
        responses: {
          "200": {
            description: "Updated user profile",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/CurrentUserApiResponse" },
              },
            },
          },
          "400": { $ref: "#/components/responses/ValidationError" },
          "401": { $ref: "#/components/responses/UnauthorizedError" },
          "403": { $ref: "#/components/responses/ForbiddenError" },
        },
      },
    },
    "/api/dealers/logo": {
      post: {
        tags: ["Dealers"],
        summary: "Upload a dealership showroom logo image to Cloudinary",
        description:
          "Requires authentication. Accepts a single JPG, PNG, or WebP image (up to 5 MB) in multipart field `logo`, uploads it to Cloudinary under `motorbay/dealers`, and returns the hosted `logoUrl`.",
        security: [{ bearerAuth: [] }, { cookieAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "multipart/form-data": {
              schema: {
                type: "object",
                required: ["logo"],
                properties: {
                  logo: {
                    type: "string",
                    format: "binary",
                  },
                },
              },
            },
          },
        },
        responses: {
          "201": {
            description: "Logo uploaded to Cloudinary",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    success: { type: "boolean" },
                    data: {
                      type: "object",
                      properties: {
                        logoUrl: { type: "string", format: "uri" },
                        publicId: { type: "string" },
                      },
                    },
                  },
                },
              },
            },
          },
          "400": { $ref: "#/components/responses/ValidationError" },
          "401": { $ref: "#/components/responses/UnauthorizedError" },
        },
      },
    },
    "/api/dealers/upgrade": {
      post: {
        tags: ["Dealers"],
        summary: "Submit a dealership application as an INDIVIDUAL user",
        description:
          "Requires `INDIVIDUAL` role. Creates a `DealerProfile` with `verificationStatus: PENDING` while keeping the user's `INDIVIDUAL` role and any active Individual Pro subscription until an administrator approves the dealership.",
        security: [{ bearerAuth: [] }, { cookieAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["companyName", "taxNumber", "city", "district", "address"],
                properties: {
                  companyName: {
                    type: "string",
                    minLength: 2,
                    maxLength: 120,
                    example: "Bosphorus & Söhne Oto A.Ş.",
                  },
                  taxNumber: {
                    type: "string",
                    minLength: 5,
                    maxLength: 20,
                    pattern: "^[A-Z0-9]+$",
                    example: "DE292929291",
                  },
                  city: {
                    type: "string",
                    minLength: 2,
                    maxLength: 60,
                    example: "München",
                  },
                  district: {
                    type: "string",
                    minLength: 2,
                    maxLength: 60,
                    example: "Schwabing-West",
                  },
                  address: {
                    type: "string",
                    minLength: 5,
                    maxLength: 300,
                    example: "Leopoldstraße 42, 80802 München",
                  },
                  logoUrl: { type: "string", maxLength: 500, nullable: true },
                },
              },
            },
          },
        },
        responses: {
          "201": { description: "Account upgraded to dealership" },
          "400": { $ref: "#/components/responses/ValidationError" },
          "401": { $ref: "#/components/responses/UnauthorizedError" },
          "403": { $ref: "#/components/responses/ForbiddenError" },
          "409": errorResponse(
            "Tax number conflict",
            "TAX_NUMBER_ALREADY_EXISTS",
            "A dealership with this tax number already exists.",
          ),
        },
      },
    },
    "/api/dealers/application": {
      patch: {
        tags: ["Dealers"],
        summary: "Edit and resubmit a rejected dealership application",
        description:
          "Requires authentication. Allows an applicant whose dealership application has `verificationStatus: REJECTED` to update details, clear `rejectionReason`, and return status to `PENDING` for admin review.",
        security: [{ bearerAuth: [] }, { cookieAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/ResubmitDealerApplicationInput",
              },
            },
          },
        },
        responses: {
          "200": {
            description: "Application resubmitted for verification",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["success", "data"],
                  properties: {
                    success: { type: "boolean", enum: [true] },
                    data: {
                      type: "object",
                      required: ["user", "dealerProfile"],
                      properties: {
                        user: { $ref: "#/components/schemas/AuthUserDto" },
                        dealerProfile: {
                          $ref: "#/components/schemas/DealerProfileDto",
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          "400": { $ref: "#/components/responses/ValidationError" },
          "401": { $ref: "#/components/responses/UnauthorizedError" },
          "404": errorResponse(
            "Dealership application not found",
            "DEALER_PROFILE_NOT_FOUND",
            "No dealership application found for this account.",
          ),
          "409": errorResponse(
            "Tax number conflict",
            "TAX_NUMBER_ALREADY_EXISTS",
            "A dealership with this tax number already exists.",
          ),
        },
      },
    },
    "/api/dealers/me": {
      patch: {
        tags: ["Dealers"],
        summary: "Update the authenticated dealer's profile",
        description:
          "Requires `DEALER` role. Updates whitelisted dealership profile fields (`companyName`, `city`, `district`, `address`, `logoUrl`).",
        security: [{ bearerAuth: [] }, { cookieAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/UpdateDealerProfileInput" },
            },
          },
        },
        responses: {
          "200": {
            description: "Updated dealer profile",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/DealerProfileApiResponse",
                },
              },
            },
          },
          "400": { $ref: "#/components/responses/ValidationError" },
          "401": { $ref: "#/components/responses/UnauthorizedError" },
          "403": { $ref: "#/components/responses/ForbiddenError" },
          "404": errorResponse(
            "Dealer profile not found",
            "DEALER_PROFILE_NOT_FOUND",
            "Dealer profile not found",
          ),
        },
      },
    },
    ...marketplacePaths,
    ...notificationsPaths,
    ...adminPaths,
  },
};
