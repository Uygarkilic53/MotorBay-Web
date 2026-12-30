import { z } from "zod";
import {
  BodyType,
  FuelType,
  LanguagePreference,
  ListingStatus,
  NotificationType,
  PaymentStatus,
  PaymentType,
  SubscriptionStatus,
  ThemePreference,
  Transmission,
  UserRole,
} from "../enums/index.js";

export const userRoleSchema = z.nativeEnum(UserRole);
export const themePreferenceSchema = z.nativeEnum(ThemePreference);
export const languagePreferenceSchema = z.nativeEnum(LanguagePreference);
export const listingStatusSchema = z.nativeEnum(ListingStatus);
export const fuelTypeSchema = z.nativeEnum(FuelType);
export const transmissionSchema = z.nativeEnum(Transmission);
export const bodyTypeSchema = z.nativeEnum(BodyType);
export const paymentTypeSchema = z.nativeEnum(PaymentType);
export const paymentStatusSchema = z.nativeEnum(PaymentStatus);
export const subscriptionStatusSchema = z.nativeEnum(SubscriptionStatus);
export const notificationTypeSchema = z.nativeEnum(NotificationType);
export const uuidSchema = z.string().uuid("Invalid UUID format");

export const emptyStringToUndefined = <T extends z.ZodTypeAny>(schema: T) =>
  z.preprocess(
    (value) =>
      typeof value === "string" && value.trim() === "" ? undefined : value,
    schema,
  );

export const queryBooleanSchema = z.preprocess((value) => {
  if (value === true || value === "true" || value === "1") {
    return true;
  }
  if (value === false || value === "false" || value === "0") {
    return false;
  }
  return undefined;
}, z.boolean().optional());

export const serviceStatusSchema = z.enum([
  "connected",
  "disconnected",
  "placeholder",
]);

export const healthResponseSchema = z.object({
  status: z.enum(["ok", "degraded"]),
  timestamp: z.string().datetime(),
  services: z.object({
    redis: serviceStatusSchema,
    database: serviceStatusSchema,
  }),
});

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
