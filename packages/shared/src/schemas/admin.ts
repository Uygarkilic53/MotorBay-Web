import { z } from "zod";
import { ListingStatus } from "../enums/index.js";
import {
  bodyTypeSchema,
  emptyStringToUndefined,
  fuelTypeSchema,
  listingStatusSchema,
  paymentStatusSchema,
  paymentTypeSchema,
  queryBooleanSchema,
  transmissionSchema,
  userRoleSchema,
  uuidSchema,
} from "./common.js";
import { FIELD_LIMITS } from "./limits.js";

const allEnumToUndefined = (value: unknown): unknown => {
  if (typeof value !== "string") {
    return value;
  }
  const trimmed = value.trim();
  if (trimmed === "" || trimmed.toUpperCase() === "ALL") {
    return undefined;
  }
  return trimmed.toUpperCase();
};

const dealerVerifiedFilterSchema = z.preprocess((value) => {
  if (value === undefined || value === null) {
    return "all";
  }
  if (value === true || value === "true") {
    return "verified";
  }
  if (value === false || value === "false") {
    return "pending";
  }
  if (typeof value === "string") {
    const trimmed = value.trim().toLowerCase();
    if (trimmed === "" || trimmed === "all") {
      return "all";
    }
    return trimmed;
  }
  return value;
}, z.enum(["all", "pending", "verified", "rejected"]).default("all"));

export const adminAuditTargetTypeSchema = z.enum([
  "LISTING",
  "DEALER",
  "USER",
  "BRAND",
  "MODEL",
  "TRIM",
]);

export const adminAuditActionSchema = z.enum([
  "LISTING_APPROVED",
  "LISTING_REJECTED",
  "LISTING_DELETED",
  "LISTING_FEATURED_TOGGLED",
  "DEALER_VERIFIED",
  "DEALER_UNVERIFIED",
  "DEALER_REJECTED",
  "USER_SUSPENDED",
  "USER_REACTIVATED",
  "USER_ROLE_UPDATED",
  "CATALOG_CREATED",
  "CATALOG_UPDATED",
  "CATALOG_DELETED",
  "CATALOG_IMPORTED",
]);

export interface RejectionReasonPreset {
  id: string;
  label: string;
  text: string;
}

export const REJECTION_REASON_PRESETS: readonly RejectionReasonPreset[] = [
  {
    id: "blurry-photos",
    label: "Blurry / Incomplete Photos",
    text: "Photos must clearly show all exterior angles, interior cabin, and odometer reading.",
  },
  {
    id: "price-mismatch",
    label: "Unrealistic / Incorrect Price",
    text: "The listed vehicle price appears inconsistent with the vehicle specifications. Please verify and update.",
  },
  {
    id: "missing-tramer",
    label: "Missing Damage / Tramer Info",
    text: "Please provide accurate Tramer record and painted/replaced panel information in the damage report.",
  },
  {
    id: "spec-mismatch",
    label: "Mismatched Specs",
    text: "Vehicle year, mileage, trim, or specification details do not match the listing title or photos.",
  },
  {
    id: "duplicate-listing",
    label: "Duplicate Listing",
    text: "A listing for this same vehicle already exists on MotorBay.",
  },
  {
    id: "policy-violation",
    label: "Watermarks / Policy Violation",
    text: "Listing photos or description contain prohibited watermarks, external links, or policy violations.",
  },
];

export const DEALER_REJECTION_REASON_PRESETS: readonly RejectionReasonPreset[] =
  [
    {
      id: "invalid-tax-number",
      label: "Invalid Tax Number",
      text: "The submitted tax number could not be verified. Please double-check your official tax registration ID and resubmit.",
    },
    {
      id: "incomplete-address",
      label: "Incomplete Showroom Address",
      text: "Please provide a complete and verifiable physical showroom street address, city, and district.",
    },
    {
      id: "unverifiable-company",
      label: "Unverifiable Company Info",
      text: "We could not verify your dealership company name against business records. Please provide the registered legal name.",
    },
    {
      id: "duplicate-application",
      label: "Duplicate Application",
      text: "A dealership with this tax number or company details already exists on MotorBay.",
    },
    {
      id: "inappropriate-logo",
      label: "Invalid Logo / Branding",
      text: "The uploaded showroom logo is unclear or violates platform guidelines. Please upload a clean business logo.",
    },
  ];

export const adminAuditLogQuerySchema = z.object({
  targetType: emptyStringToUndefined(adminAuditTargetTypeSchema.optional()),
  action: emptyStringToUndefined(z.string().trim().max(64).optional()),
  page: emptyStringToUndefined(z.coerce.number().int().positive().default(1)),
  limit: emptyStringToUndefined(
    z.coerce.number().int().min(1).max(100).default(20),
  ),
});

export const adminListingQuerySchema = z.object({
  status: z.preprocess(allEnumToUndefined, listingStatusSchema.optional()),
  search: emptyStringToUndefined(
    z.string().trim().max(FIELD_LIMITS.adminSearchQuery.max).optional(),
  ),
  page: emptyStringToUndefined(z.coerce.number().int().positive().default(1)),
  limit: emptyStringToUndefined(
    z.coerce.number().int().min(1).max(100).default(20),
  ),
});

export const adminUpdateListingStatusSchema = z
  .object({
    status: z.enum([ListingStatus.PUBLISHED, ListingStatus.DRAFT]),
    rejectionReason: z
      .string()
      .trim()
      .max(
        FIELD_LIMITS.rejectionReason.max,
        `Rejection reason must be at most ${FIELD_LIMITS.rejectionReason.max} characters`,
      )
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.status === ListingStatus.DRAFT &&
      (!data.rejectionReason || data.rejectionReason.trim().length === 0)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["rejectionReason"],
        message:
          "Rejection reason is required when rejecting a listing to DRAFT",
      });
    }
  });

export const adminBulkListingStatusSchema = z
  .object({
    listingIds: z
      .array(uuidSchema)
      .min(1, "Select at least one listing")
      .max(25, "Maximum 25 listings per batch"),
    status: z.enum([ListingStatus.PUBLISHED, ListingStatus.DRAFT]),
    rejectionReason: z
      .string()
      .trim()
      .max(
        FIELD_LIMITS.rejectionReason.max,
        `Rejection reason must be at most ${FIELD_LIMITS.rejectionReason.max} characters`,
      )
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.status === ListingStatus.DRAFT &&
      (!data.rejectionReason || data.rejectionReason.trim().length === 0)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["rejectionReason"],
        message:
          "Rejection reason is required when rejecting listings to DRAFT",
      });
    }
  });

export const adminToggleFeaturedSchema = z.object({
  isFeatured: z.boolean(),
  featuredUntil: z
    .string()
    .datetime({ message: "featuredUntil must be a valid ISO datetime" })
    .nullable()
    .optional(),
});

export const adminDealerQuerySchema = z.object({
  verified: dealerVerifiedFilterSchema,
  search: emptyStringToUndefined(
    z.string().trim().max(FIELD_LIMITS.adminSearchQuery.max).optional(),
  ),
  page: emptyStringToUndefined(z.coerce.number().int().positive().default(1)),
  limit: emptyStringToUndefined(
    z.coerce.number().int().min(1).max(100).default(20),
  ),
});

export const adminVerifyDealerSchema = z.object({
  isVerified: z.boolean().optional(),
  reason: z
    .string()
    .trim()
    .max(
      FIELD_LIMITS.rejectionReason.max,
      `Reason must be at most ${FIELD_LIMITS.rejectionReason.max} characters`,
    )
    .optional(),
});

export const adminRejectDealerSchema = z.object({
  rejectionReason: z
    .string()
    .trim()
    .min(1, "Rejection reason is required")
    .max(
      FIELD_LIMITS.rejectionReason.max,
      `Rejection reason must be at most ${FIELD_LIMITS.rejectionReason.max} characters`,
    ),
});

export const adminUserQuerySchema = z.object({
  role: z.preprocess(allEnumToUndefined, userRoleSchema.optional()),
  isActive: queryBooleanSchema,
  search: emptyStringToUndefined(
    z.string().trim().max(FIELD_LIMITS.adminSearchQuery.max).optional(),
  ),
  page: emptyStringToUndefined(z.coerce.number().int().positive().default(1)),
  limit: emptyStringToUndefined(
    z.coerce.number().int().min(1).max(100).default(20),
  ),
});

export const adminUpdateUserStatusSchema = z.object({
  isActive: z.boolean().optional(),
});

export const adminUpdateUserRoleSchema = z.object({
  role: userRoleSchema,
});

export const adminPaymentQuerySchema = z.object({
  status: z.preprocess(allEnumToUndefined, paymentStatusSchema.optional()),
  type: z.preprocess(allEnumToUndefined, paymentTypeSchema.optional()),
  page: emptyStringToUndefined(z.coerce.number().int().positive().default(1)),
  limit: emptyStringToUndefined(
    z.coerce.number().int().min(1).max(100).default(20),
  ),
});

export const catalogBrandSchema = z.object({
  name: z
    .string()
    .trim()
    .min(FIELD_LIMITS.catalogBrandName.min, "Brand name is required")
    .max(
      FIELD_LIMITS.catalogBrandName.max,
      `Brand name must be at most ${FIELD_LIMITS.catalogBrandName.max} characters`,
    ),
  logoUrl: z
    .string()
    .trim()
    .url("Logo URL must be a valid URL")
    .max(FIELD_LIMITS.logoUrl.max)
    .nullable()
    .optional(),
});

export const catalogModelSchema = z.object({
  brandId: uuidSchema,
  name: z
    .string()
    .trim()
    .min(FIELD_LIMITS.catalogModelName.min, "Model name is required")
    .max(
      FIELD_LIMITS.catalogModelName.max,
      `Model name must be at most ${FIELD_LIMITS.catalogModelName.max} characters`,
    ),
});

export const updateCatalogModelSchema = z.object({
  brandId: uuidSchema.optional(),
  name: z
    .string()
    .trim()
    .min(FIELD_LIMITS.catalogModelName.min, "Model name is required")
    .max(
      FIELD_LIMITS.catalogModelName.max,
      `Model name must be at most ${FIELD_LIMITS.catalogModelName.max} characters`,
    ),
});

export const catalogTrimSchema = z.object({
  modelId: uuidSchema,
  name: z
    .string()
    .trim()
    .min(FIELD_LIMITS.catalogTrimName.min, "Trim name is required")
    .max(
      FIELD_LIMITS.catalogTrimName.max,
      `Trim name must be at most ${FIELD_LIMITS.catalogTrimName.max} characters`,
    ),
  defaultFuelType: fuelTypeSchema.nullable().optional(),
  defaultTransmission: transmissionSchema.nullable().optional(),
  defaultBodyType: bodyTypeSchema.nullable().optional(),
  yearFrom: z.number().int().min(1900).max(2100).nullable().optional(),
  yearTo: z.number().int().min(1900).max(2100).nullable().optional(),
});

export const updateCatalogTrimSchema = z.object({
  modelId: uuidSchema.optional(),
  name: z
    .string()
    .trim()
    .min(FIELD_LIMITS.catalogTrimName.min, "Trim name is required")
    .max(
      FIELD_LIMITS.catalogTrimName.max,
      `Trim name must be at most ${FIELD_LIMITS.catalogTrimName.max} characters`,
    ),
  defaultFuelType: fuelTypeSchema.nullable().optional(),
  defaultTransmission: transmissionSchema.nullable().optional(),
  defaultBodyType: bodyTypeSchema.nullable().optional(),
  yearFrom: z.number().int().min(1900).max(2100).nullable().optional(),
  yearTo: z.number().int().min(1900).max(2100).nullable().optional(),
});

export const catalogProviderNameSchema = z.enum(["nhtsa", "carapi"]);

export const externalCatalogBrandsQuerySchema = z.object({
  provider: emptyStringToUndefined(catalogProviderNameSchema.optional()),
  search: emptyStringToUndefined(
    z.string().trim().max(FIELD_LIMITS.adminSearchQuery.max).optional(),
  ),
});

export const externalCatalogModelsQuerySchema = z.object({
  brandId: uuidSchema,
  provider: emptyStringToUndefined(catalogProviderNameSchema.optional()),
  search: emptyStringToUndefined(
    z.string().trim().max(FIELD_LIMITS.adminSearchQuery.max).optional(),
  ),
});

export const externalCatalogTrimsQuerySchema = z.object({
  modelId: uuidSchema,
  provider: emptyStringToUndefined(catalogProviderNameSchema.optional()),
  year: emptyStringToUndefined(
    z.coerce.number().int().min(1900).max(2100).optional(),
  ),
  search: emptyStringToUndefined(
    z.string().trim().max(FIELD_LIMITS.adminSearchQuery.max).optional(),
  ),
});

export const userExternalCatalogModelsQuerySchema = z
  .object({
    brandId: emptyStringToUndefined(uuidSchema.optional()),
    brandName: emptyStringToUndefined(
      z.string().trim().min(1).max(FIELD_LIMITS.catalogBrandName.max).optional(),
    ),
    externalBrandId: emptyStringToUndefined(
      z.string().trim().min(1).max(120).optional(),
    ),
    provider: emptyStringToUndefined(catalogProviderNameSchema.optional()),
    search: emptyStringToUndefined(
      z.string().trim().max(FIELD_LIMITS.adminSearchQuery.max).optional(),
    ),
  })
  .refine((d) => Boolean(d.brandId || d.brandName), {
    message: "Either brandId or brandName is required",
    path: ["brandName"],
  });

export const userExternalCatalogTrimsQuerySchema = z
  .object({
    modelId: emptyStringToUndefined(uuidSchema.optional()),
    brandName: emptyStringToUndefined(
      z.string().trim().min(1).max(FIELD_LIMITS.catalogBrandName.max).optional(),
    ),
    modelName: emptyStringToUndefined(
      z.string().trim().min(1).max(FIELD_LIMITS.catalogModelName.max).optional(),
    ),
    externalModelId: emptyStringToUndefined(
      z.string().trim().min(1).max(120).optional(),
    ),
    provider: emptyStringToUndefined(catalogProviderNameSchema.optional()),
    year: emptyStringToUndefined(
      z.coerce.number().int().min(1900).max(2100).optional(),
    ),
    search: emptyStringToUndefined(
      z.string().trim().max(FIELD_LIMITS.adminSearchQuery.max).optional(),
    ),
  })
  .refine((d) => Boolean(d.modelId || (d.brandName && d.modelName)), {
    message: "Either modelId or both brandName and modelName are required",
    path: ["modelName"],
  });

export const resolveCatalogSelectionSchema = z.object({
  provider: catalogProviderNameSchema.optional(),
  brand: z.object({
    id: uuidSchema.optional(),
    name: z
      .string()
      .trim()
      .min(FIELD_LIMITS.catalogBrandName.min, "Brand name is required")
      .max(
        FIELD_LIMITS.catalogBrandName.max,
        `Brand name must be at most ${FIELD_LIMITS.catalogBrandName.max} characters`,
      ),
    externalId: z.string().trim().min(1).max(120).nullable().optional(),
    logoUrl: z
      .string()
      .trim()
      .url("Logo URL must be a valid URL")
      .max(FIELD_LIMITS.logoUrl.max)
      .nullable()
      .optional(),
  }),
  model: z.object({
    id: uuidSchema.optional(),
    name: z
      .string()
      .trim()
      .min(FIELD_LIMITS.catalogModelName.min, "Model name is required")
      .max(
        FIELD_LIMITS.catalogModelName.max,
        `Model name must be at most ${FIELD_LIMITS.catalogModelName.max} characters`,
      ),
    externalId: z.string().trim().min(1).max(120).nullable().optional(),
  }),
  trim: z
    .object({
      id: uuidSchema.optional(),
      name: z
        .string()
        .trim()
        .min(FIELD_LIMITS.catalogTrimName.min, "Trim name is required")
        .max(
          FIELD_LIMITS.catalogTrimName.max,
          `Trim name must be at most ${FIELD_LIMITS.catalogTrimName.max} characters`,
        ),
      externalId: z.string().trim().min(1).max(120).nullable().optional(),
      defaultFuelType: fuelTypeSchema.nullable().optional(),
      defaultTransmission: transmissionSchema.nullable().optional(),
      defaultBodyType: bodyTypeSchema.nullable().optional(),
      yearFrom: z.number().int().min(1900).max(2100).nullable().optional(),
      yearTo: z.number().int().min(1900).max(2100).nullable().optional(),
    })
    .nullable()
    .optional(),
});

export const importCatalogBrandsSchema = z.object({
  provider: catalogProviderNameSchema,
  items: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(FIELD_LIMITS.catalogBrandName.max),
        externalId: z.string().trim().min(1).max(120),
        logoUrl: z.string().trim().url().max(FIELD_LIMITS.logoUrl.max).nullable().optional(),
      }),
    )
    .min(1, "Select at least one brand to import")
    .max(100, "Maximum 100 brands per import"),
});

export const importCatalogModelsSchema = z.object({
  provider: catalogProviderNameSchema,
  brandId: uuidSchema,
  items: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(FIELD_LIMITS.catalogModelName.max),
        externalId: z.string().trim().min(1).max(120),
      }),
    )
    .min(1, "Select at least one model to import")
    .max(100, "Maximum 100 models per import"),
});

export const importCatalogTrimsSchema = z.object({
  provider: catalogProviderNameSchema,
  modelId: uuidSchema,
  items: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(FIELD_LIMITS.catalogTrimName.max),
        externalId: z.string().trim().min(1).max(120),
        defaultFuelType: fuelTypeSchema.nullable().optional(),
        defaultTransmission: transmissionSchema.nullable().optional(),
        defaultBodyType: bodyTypeSchema.nullable().optional(),
        yearFrom: z.number().int().min(1900).max(2100).nullable().optional(),
        yearTo: z.number().int().min(1900).max(2100).nullable().optional(),
      }),
    )
    .min(1, "Select at least one trim to import")
    .max(100, "Maximum 100 trims per import"),
});

