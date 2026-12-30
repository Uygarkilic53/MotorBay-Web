import type { z } from "zod";
import type {
  DealerVerificationStatus,
  LanguagePreference,
  SubscriptionStatus,
  ThemePreference,
  UserRole,
} from "../enums/index.js";
import type {
  loginSchema,
  refreshTokenSchema,
  registerDealerProfileSchema,
  registerSchema,
  resubmitDealerApplicationSchema,
  updateDealerProfileSchema,
  updateProfileSchema,
  upgradeToDealerSchema,
} from "../schemas/auth.js";

export type RegisterDealerProfileInput = z.infer<
  typeof registerDealerProfileSchema
>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type RefreshTokenInput = z.infer<typeof refreshTokenSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type UpdateDealerProfileInput = z.infer<
  typeof updateDealerProfileSchema
>;
export type UpgradeToDealerInput = z.infer<typeof upgradeToDealerSchema>;
export type ResubmitDealerApplicationInput = z.infer<
  typeof resubmitDealerApplicationSchema
>;

export interface UpgradeToDealerResponseDto {
  user: AuthUserDto;
  dealerProfile: DealerProfileDto;
  tokens: AuthTokensDto;
  subscriptionCancelled: boolean;
  proratedRefundTry: number | null;
}

export interface ResubmitDealerApplicationResponseDto {
  user: AuthUserDto;
  dealerProfile: DealerProfileDto;
}

export interface DealerProfileDto {
  id: string;
  userId: string;
  companyName: string;
  slug: string;
  taxNumber: string;
  logoUrl: string | null;
  city: string;
  district: string;
  address: string;
  isVerified: boolean;
  verificationStatus: DealerVerificationStatus;
  rejectionReason: string | null;
  subscriptionStatus: SubscriptionStatus;
  subscriptionEndsAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuthUserDto {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: UserRole;
  themePreference: ThemePreference;
  languagePreference: LanguagePreference;
  isActive: boolean;
  subscriptionStatus: SubscriptionStatus;
  subscriptionEndsAt: string | null;
  subscriptionCancelAtPeriodEnd: boolean;
  createdAt: string;
  updatedAt: string;
  dealerProfile: DealerProfileDto | null;
}

export interface AuthTokensDto {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresIn: string;
  refreshTokenExpiresIn: string;
}

export interface AuthSessionResponse {
  user: AuthUserDto;
  tokens: AuthTokensDto;
}
