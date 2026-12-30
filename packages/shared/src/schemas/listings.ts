import { z } from "zod";
import {
  BodyPartCondition,
  CarBodyPartId,
  ListingStatus,
} from "../enums/index.js";
import {
  bodyTypeSchema,
  emptyStringToUndefined,
  fuelTypeSchema,
  languagePreferenceSchema,
  queryBooleanSchema,
  transmissionSchema,
  uuidSchema,
} from "./common.js";
import {
  COLOR_REGEX,
  FIELD_LIMITS,
  getMaxVehicleYear,
  LOCATION_NAME_REGEX,
} from "./limits.js";

const MAX_VEHICLE_YEAR = getMaxVehicleYear();

export const listingFeaturesSchema = z.record(z.string(), z.boolean()).default({});

export const bodyPartConditionSchema = z.nativeEnum(BodyPartCondition);

export const carBodyPartIdSchema = z.nativeEnum(CarBodyPartId);

export const bodyPartDamageEntrySchema = z.object({
  condition: bodyPartConditionSchema,
  comment: z
    .string()
    .trim()
    .max(
      FIELD_LIMITS.partComment.max,
      `Part comment must be at most ${FIELD_LIMITS.partComment.max} characters`,
    )
    .default(""),
});

const VALID_CAR_BODY_PART_IDS = new Set<string>(Object.values(CarBodyPartId));

export const damageReportSchema = z
  .object({
    tramerRecordTry: z.coerce
      .number()
      .min(FIELD_LIMITS.tramerRecordTry.min, "Tramer record cannot be negative")
      .max(FIELD_LIMITS.tramerRecordTry.max)
      .default(0),
    paintedParts: z.array(z.string().trim().min(1).max(100)).default([]),
    replacedParts: z.array(z.string().trim().min(1).max(100)).default([]),
    summary: z.string().trim().max(FIELD_LIMITS.damageSummary.max).default(""),
    parts: z
      .record(z.string(), bodyPartDamageEntrySchema)
      .refine(
        (record) =>
          Object.keys(record).every((key) => VALID_CAR_BODY_PART_IDS.has(key)),
        "Invalid car body part identifier",
      )
      .default({}),
  })
  .default({});

export const createListingStatusSchema = z
  .enum([ListingStatus.DRAFT, ListingStatus.PENDING])
  .default(ListingStatus.DRAFT);

const baseListingFieldsSchema = z.object({
  brandId: uuidSchema,
  modelId: uuidSchema,
  trimId: uuidSchema.nullable().optional(),
  title: z
    .string()
    .trim()
    .min(
      FIELD_LIMITS.listingTitle.min,
      `Title must be at least ${FIELD_LIMITS.listingTitle.min} characters`,
    )
    .max(
      FIELD_LIMITS.listingTitle.max,
      `Title must be at most ${FIELD_LIMITS.listingTitle.max} characters`,
    ),
  description: z
    .string()
    .trim()
    .min(
      FIELD_LIMITS.listingDescription.min,
      `Description must be at least ${FIELD_LIMITS.listingDescription.min} characters`,
    )
    .max(
      FIELD_LIMITS.listingDescription.max,
      `Description must be at most ${FIELD_LIMITS.listingDescription.max} characters`,
    ),
  price: z.coerce
    .number()
    .positive("Price must be greater than 0")
    .max(FIELD_LIMITS.listingPrice.max, "Price exceeds maximum allowed value"),
  currency: z
    .string()
    .trim()
    .length(3, "Currency must be a 3-letter ISO code")
    .transform((value) => value.toUpperCase())
    .default("TRY"),
  year: z.coerce
    .number()
    .int("Year must be an integer")
    .min(FIELD_LIMITS.listingYear.min, `Year must be ${FIELD_LIMITS.listingYear.min} or later`)
    .max(MAX_VEHICLE_YEAR, `Year cannot exceed ${MAX_VEHICLE_YEAR}`),
  mileage: z.coerce
    .number()
    .int("Mileage must be an integer")
    .min(FIELD_LIMITS.listingMileage.min, "Mileage cannot be negative")
    .max(FIELD_LIMITS.listingMileage.max, "Mileage exceeds maximum allowed value"),
  fuelType: fuelTypeSchema,
  transmission: transmissionSchema,
  bodyType: bodyTypeSchema,
  color: z
    .string()
    .trim()
    .min(
      FIELD_LIMITS.listingColor.min,
      `Color must be at least ${FIELD_LIMITS.listingColor.min} characters`,
    )
    .max(
      FIELD_LIMITS.listingColor.max,
      `Color must be at most ${FIELD_LIMITS.listingColor.max} characters`,
    )
    .regex(
      COLOR_REGEX,
      "Color may only contain letters, spaces, hyphens, slashes, and parentheses",
    ),
  city: z
    .string()
    .trim()
    .min(
      FIELD_LIMITS.city.min,
      `City must be at least ${FIELD_LIMITS.city.min} characters`,
    )
    .max(
      FIELD_LIMITS.city.max,
      `City must be at most ${FIELD_LIMITS.city.max} characters`,
    )
    .regex(
      LOCATION_NAME_REGEX,
      "City may only contain letters, spaces, hyphens, apostrophes, slashes, dots, and parentheses",
    ),
  district: z
    .string()
    .trim()
    .min(
      FIELD_LIMITS.district.min,
      `District must be at least ${FIELD_LIMITS.district.min} characters`,
    )
    .max(
      FIELD_LIMITS.district.max,
      `District must be at most ${FIELD_LIMITS.district.max} characters`,
    )
    .regex(
      LOCATION_NAME_REGEX,
      "District may only contain letters, spaces, hyphens, apostrophes, slashes, dots, and parentheses",
    ),
  features: listingFeaturesSchema,
  damageReport: damageReportSchema,
  status: createListingStatusSchema,
});

export const createListingSchema = baseListingFieldsSchema;

export const updateListingStatusSchema = z.enum([
  ListingStatus.DRAFT,
  ListingStatus.PENDING,
  ListingStatus.SOLD,
]);

export const updateListingSchema = baseListingFieldsSchema
  .omit({ status: true })
  .partial()
  .extend({
    status: updateListingStatusSchema.optional(),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: "At least one listing field must be provided",
  });

export const listingSortSchema = z
  .enum(["featured", "price_asc", "price_desc", "newest"])
  .default("featured");

export const listingFilterSchema = z.object({
  q: emptyStringToUndefined(
    z.string().trim().max(FIELD_LIMITS.searchQuery.max).optional(),
  ),
  brandId: emptyStringToUndefined(uuidSchema.optional()),
  modelId: emptyStringToUndefined(uuidSchema.optional()),
  trimId: emptyStringToUndefined(uuidSchema.optional()),
  minPrice: emptyStringToUndefined(
    z.coerce.number().min(0).max(FIELD_LIMITS.listingPrice.max).optional(),
  ),
  maxPrice: emptyStringToUndefined(
    z.coerce.number().min(0).max(FIELD_LIMITS.listingPrice.max).optional(),
  ),
  minYear: emptyStringToUndefined(
    z.coerce
      .number()
      .int()
      .min(FIELD_LIMITS.listingYear.min)
      .max(MAX_VEHICLE_YEAR)
      .optional(),
  ),
  maxYear: emptyStringToUndefined(
    z.coerce
      .number()
      .int()
      .min(FIELD_LIMITS.listingYear.min)
      .max(MAX_VEHICLE_YEAR)
      .optional(),
  ),
  maxMileage: emptyStringToUndefined(
    z.coerce.number().int().min(0).max(FIELD_LIMITS.listingMileage.max).optional(),
  ),
  fuelType: emptyStringToUndefined(fuelTypeSchema.optional()),
  transmission: emptyStringToUndefined(transmissionSchema.optional()),
  bodyType: emptyStringToUndefined(bodyTypeSchema.optional()),
  city: emptyStringToUndefined(
    z.string().trim().max(FIELD_LIMITS.city.max).optional(),
  ),
  dealerSlug: emptyStringToUndefined(z.string().trim().max(100).optional()),
  verifiedDealersOnly: queryBooleanSchema,
  sort: emptyStringToUndefined(listingSortSchema),
  page: emptyStringToUndefined(z.coerce.number().int().positive().default(1)),
  limit: emptyStringToUndefined(
    z.coerce.number().int().min(1).max(50).default(12),
  ),
});

export const boostCheckoutSchema = z.object({
  listingId: uuidSchema,
  source: z.enum(["wizard", "dashboard"]).default("dashboard"),
  publishOnSuccess: z.boolean().default(false),
});

export const publishCheckoutSchema = z.object({
  listingId: uuidSchema,
  includeBoost: z.boolean().default(false),
  source: z.enum(["wizard", "dashboard"]).default("wizard"),
  mode: z.enum(["publish", "refresh"]).default("publish"),
});

export const verifyCheckoutSessionSchema = z.object({
  sessionId: z.string().trim().min(1, "Checkout session ID is required"),
});

export const cancelBoostCheckoutSchema = z.object({
  listingId: uuidSchema,
});

export const aiChatHistoryItemSchema = z.object({
  role: z.enum(["user", "assistant"]),
  text: z
    .string()
    .trim()
    .min(FIELD_LIMITS.aiChatHistoryMessage.min)
    .max(FIELD_LIMITS.aiChatHistoryMessage.max),
});

export const aiChatPageContextSchema = z.object({
  pathname: z.string().trim().min(1).max(200),
  listingSlug: z.string().trim().max(120).optional(),
  searchQuery: z.string().trim().max(500).optional(),
});

export const aiChatSchema = z.object({
  message: z
    .string()
    .trim()
    .min(FIELD_LIMITS.aiChatMessage.min, "Message is required")
    .max(
      FIELD_LIMITS.aiChatMessage.max,
      `Message must be at most ${FIELD_LIMITS.aiChatMessage.max} characters`,
    ),
  history: z
    .array(aiChatHistoryItemSchema)
    .max(FIELD_LIMITS.aiChatHistoryMaxItems)
    .default([]),
  pageContext: aiChatPageContextSchema.optional(),
  language: languagePreferenceSchema.optional(),
});
