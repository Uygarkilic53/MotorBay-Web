import { z } from "zod";
import { UserRole } from "../enums/index.js";
import { languagePreferenceSchema, themePreferenceSchema } from "./common.js";
import {
  ADDRESS_REGEX,
  COMPANY_NAME_REGEX,
  FIELD_LIMITS,
  FULL_NAME_REGEX,
  LOCATION_NAME_REGEX,
  PHONE_REGEX,
  TAX_NUMBER_REGEX,
} from "./limits.js";

const emailSchema = z
  .string()
  .trim()
  .min(1, "Email is required")
  .email("Invalid email address")
  .max(FIELD_LIMITS.email.max, `Email must be at most ${FIELD_LIMITS.email.max} characters`)
  .transform((value) => value.toLowerCase());

const phoneSchema = z
  .string()
  .trim()
  .min(
    FIELD_LIMITS.phone.min,
    `Phone number must be at least ${FIELD_LIMITS.phone.min} characters`,
  )
  .max(
    FIELD_LIMITS.phone.max,
    `Phone number must be at most ${FIELD_LIMITS.phone.max} characters`,
  )
  .regex(
    PHONE_REGEX,
    "Phone number may only contain digits, +, spaces, hyphens, dots, and parentheses",
  )
  .refine((value) => {
    const digits = value.replace(/\D/g, "").length;
    return (
      digits >= FIELD_LIMITS.phone.minDigits &&
      digits <= FIELD_LIMITS.phone.maxDigits
    );
  }, `Phone number must contain between ${FIELD_LIMITS.phone.minDigits} and ${FIELD_LIMITS.phone.maxDigits} digits`);

const fullNameSchema = z
  .string()
  .trim()
  .min(
    FIELD_LIMITS.fullName.min,
    `Full name must be at least ${FIELD_LIMITS.fullName.min} characters`,
  )
  .max(
    FIELD_LIMITS.fullName.max,
    `Full name must be at most ${FIELD_LIMITS.fullName.max} characters`,
  )
  .regex(
    FULL_NAME_REGEX,
    "Full name may only contain letters, spaces, hyphens, apostrophes, and dots",
  );

const companyNameSchema = z
  .string()
  .trim()
  .min(
    FIELD_LIMITS.companyName.min,
    `Company name must be at least ${FIELD_LIMITS.companyName.min} characters`,
  )
  .max(
    FIELD_LIMITS.companyName.max,
    `Company name must be at most ${FIELD_LIMITS.companyName.max} characters`,
  )
  .regex(
    COMPANY_NAME_REGEX,
    "Company name contains unsupported characters",
  );

const locationCitySchema = z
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
  );

const locationDistrictSchema = z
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
  );

const addressSchema = z
  .string()
  .trim()
  .min(
    FIELD_LIMITS.address.min,
    `Address must be at least ${FIELD_LIMITS.address.min} characters`,
  )
  .max(
    FIELD_LIMITS.address.max,
    `Address must be at most ${FIELD_LIMITS.address.max} characters`,
  )
  .regex(ADDRESS_REGEX, "Address contains unsupported characters");

export const registerRoleSchema = z.enum([
  UserRole.INDIVIDUAL,
  UserRole.DEALER,
]);

export const TAX_NUMBER_MIN_LENGTH = FIELD_LIMITS.taxNumber.min;
export const TAX_NUMBER_MAX_LENGTH = FIELD_LIMITS.taxNumber.max;
export { TAX_NUMBER_REGEX };

export const registerDealerProfileSchema = z.object({
  companyName: companyNameSchema,
  taxNumber: z
    .string()
    .trim()
    .min(
      TAX_NUMBER_MIN_LENGTH,
      `Tax number must be at least ${TAX_NUMBER_MIN_LENGTH} characters`,
    )
    .max(
      TAX_NUMBER_MAX_LENGTH,
      `Tax number must be at most ${TAX_NUMBER_MAX_LENGTH} characters`,
    )
    .regex(
      TAX_NUMBER_REGEX,
      "Tax number may only contain letters and numbers (e.g. 1234567890 or DE292929291)",
    )
    .transform((value) => value.toUpperCase()),
  city: locationCitySchema,
  district: locationDistrictSchema,
  address: addressSchema,
});

export const registerSchema = z
  .object({
    email: emailSchema,
    password: z
      .string()
      .min(
        FIELD_LIMITS.password.min,
        `Password must be at least ${FIELD_LIMITS.password.min} characters`,
      )
      .max(
        FIELD_LIMITS.password.max,
        `Password must be at most ${FIELD_LIMITS.password.max} characters`,
      ),
    fullName: fullNameSchema,
    phone: phoneSchema.optional(),
    role: registerRoleSchema.default(UserRole.INDIVIDUAL),
    dealerProfile: registerDealerProfileSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (data.role === UserRole.DEALER && !data.dealerProfile) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["dealerProfile"],
        message: "Dealer profile is required when role is DEALER",
      });
    }
  });

export const loginSchema = z.object({
  email: emailSchema,
  password: z
    .string()
    .min(1, "Password is required")
    .max(FIELD_LIMITS.password.max),
});

export const refreshTokenSchema = z
  .object({
    refreshToken: z.string().min(1).optional(),
  })
  .optional()
  .default({});

export const updateProfileSchema = z
  .object({
    fullName: fullNameSchema.optional(),
    phone: phoneSchema.nullable().optional(),
    themePreference: themePreferenceSchema.optional(),
    languagePreference: languagePreferenceSchema.optional(),
  })
  .refine(
    (data) =>
      data.fullName !== undefined ||
      data.phone !== undefined ||
      data.themePreference !== undefined ||
      data.languagePreference !== undefined,
    {
      message: "At least one profile field must be provided",
    },
  );

export const upgradeToDealerSchema = registerDealerProfileSchema.extend({
  logoUrl: z
    .string()
    .trim()
    .url("Logo URL must be a valid URL")
    .max(
      FIELD_LIMITS.logoUrl.max,
      `Logo URL must be at most ${FIELD_LIMITS.logoUrl.max} characters`,
    )
    .nullable()
    .optional(),
});

export const resubmitDealerApplicationSchema = upgradeToDealerSchema;

export const updateDealerProfileSchema = z
  .object({
    companyName: companyNameSchema.optional(),
    city: locationCitySchema.optional(),
    district: locationDistrictSchema.optional(),
    address: addressSchema.optional(),
    logoUrl: z
      .string()
      .trim()
      .url("Logo URL must be a valid URL")
      .max(
        FIELD_LIMITS.logoUrl.max,
        `Logo URL must be at most ${FIELD_LIMITS.logoUrl.max} characters`,
      )
      .nullable()
      .optional(),
  })
  .refine(
    (data) =>
      data.companyName !== undefined ||
      data.city !== undefined ||
      data.district !== undefined ||
      data.address !== undefined ||
      data.logoUrl !== undefined,
    {
      message: "At least one dealer profile field must be provided",
    },
  );
