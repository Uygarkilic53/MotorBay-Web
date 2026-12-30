import type { z } from "zod";
import type {
  BodyType,
  FuelType,
  ListingStatus,
  PaymentStatus,
  PaymentType,
  SubscriptionStatus,
  Transmission,
  UserRole,
} from "../enums/index.js";
import type {
  aiChatHistoryItemSchema,
  aiChatPageContextSchema,
  aiChatSchema,
  bodyPartDamageEntrySchema,
  boostCheckoutSchema,
  cancelBoostCheckoutSchema,
  createListingSchema,
  damageReportSchema,
  listingFilterSchema,
  listingSortSchema,
  publishCheckoutSchema,
  updateListingSchema,
  verifyCheckoutSessionSchema,
} from "../schemas/listings.js";
import type { DealerProfileDto } from "./auth.js";

export type CreateListingInput = z.infer<typeof createListingSchema>;
export type UpdateListingInput = z.infer<typeof updateListingSchema>;
export type ListingFilterInput = z.infer<typeof listingFilterSchema>;
export type ListingSort = z.infer<typeof listingSortSchema>;
export type BodyPartDamageEntry = z.infer<typeof bodyPartDamageEntrySchema>;
export type ListingDamageReport = z.infer<typeof damageReportSchema>;
export type BoostCheckoutInput = z.infer<typeof boostCheckoutSchema>;
export type PublishCheckoutInput = z.infer<typeof publishCheckoutSchema>;
export type VerifyCheckoutSessionInput = z.infer<
  typeof verifyCheckoutSessionSchema
>;
export type CancelBoostCheckoutInput = z.infer<
  typeof cancelBoostCheckoutSchema
>;
export type AiChatHistoryItem = z.infer<typeof aiChatHistoryItemSchema>;
export type AiChatPageContext = z.infer<typeof aiChatPageContextSchema>;
export type AiChatInput = z.input<typeof aiChatSchema>;
export type AiChatParsedInput = z.infer<typeof aiChatSchema>;

export interface BrandDto {
  id: string;
  name: string;
  slug: string;
  logoUrl?: string | null;
}

export interface ModelDto {
  id: string;
  brandId: string;
  name: string;
  slug: string;
}

export interface TrimDto {
  id: string;
  modelId: string;
  name: string;
  slug: string;
  defaultFuelType?: FuelType | null;
  defaultTransmission?: Transmission | null;
  defaultBodyType?: BodyType | null;
  yearFrom?: number | null;
  yearTo?: number | null;
}

export interface ListingImageDto {
  id: string;
  listingId: string;
  url: string;
  publicId: string | null;
  displayOrder: number;
  isCover: boolean;
}

export interface ListingSellerDealerDto {
  id: string;
  companyName: string;
  slug: string;
  logoUrl: string | null;
  city: string;
  district: string;
  address: string;
  isVerified: boolean;
  subscriptionStatus: SubscriptionStatus;
}

export interface ListingSellerDto {
  id: string;
  fullName: string;
  phone: string | null;
  role: UserRole;
  dealerProfile: ListingSellerDealerDto | null;
}

export interface ListingDto {
  id: string;
  sellerId: string;
  brandId: string;
  modelId: string;
  trimId: string | null;
  title: string;
  slug: string;
  description: string;
  price: number;
  currency: string;
  year: number;
  mileage: number;
  fuelType: FuelType;
  transmission: Transmission;
  bodyType: BodyType;
  color: string;
  city: string;
  district: string;
  features: Record<string, boolean>;
  damageReport: ListingDamageReport;
  status: ListingStatus;
  rejectionReason: string | null;
  publishedAt: string | null;
  expiresAt: string | null;
  pendingFeaturedBoost: boolean;
  isFeatured: boolean;
  featuredUntil: string | null;
  viewsCount: number;
  createdAt: string;
  updatedAt: string;
  brand: BrandDto;
  model: ModelDto;
  trim: TrimDto | null;
  images: ListingImageDto[];
  seller: ListingSellerDto;
}

export interface ListingsPaginationDto {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface PaginatedListingsResponse {
  items: ListingDto[];
  spotlight?: ListingDto[];
  pagination: ListingsPaginationDto;
}

export interface PublicDealerDto extends DealerProfileDto {
  listingsCount: number;
  ownerName: string;
  phone: string | null;
}

export interface PaymentDto {
  id: string;
  userId: string;
  listingId: string | null;
  stripePaymentIntentId: string;
  stripeRefundId?: string | null;
  refundedAt?: string | null;
  amount: number;
  currency: string;
  type: PaymentType;
  status: PaymentStatus;
  createdAt: string;
  listingTitle?: string | null;
}

export interface CheckoutSessionDto {
  sessionId: string;
  url: string;
}

export interface SubscriptionSummaryDto {
  plan: "INDIVIDUAL_PRO" | "DEALER_PRO" | "NONE";
  status: SubscriptionStatus;
  endsAt: string | null;
  cancelAtPeriodEnd: boolean;
  monthlyPriceTry: number;
  freePublishQuota: number | null;
  activeListingsUsed: number;
  freePublishAvailable: boolean;
}

export interface PublishCheckoutResponseDto {
  freeSubmission: boolean;
  sessionId: string | null;
  url: string | null;
  listingStatus: ListingStatus | null;
  totalAmountTry: number;
}

export interface CancelSubmissionResponseDto {
  listing: ListingDto;
  refunded: boolean;
  refundedAmount: number | null;
  currency: string | null;
}

export interface VerifyCheckoutSessionResponseDto {
  status: "succeeded" | "pending" | "failed";
  type: PaymentType | null;
  listingId: string | null;
  isFeatured: boolean;
  featuredUntil: string | null;
  expiresAt: string | null;
  pendingFeaturedBoost: boolean;
  listingStatus: ListingStatus | null;
  source: "wizard" | "dashboard" | null;
  mode: "publish" | "refresh" | "boost" | null;
}

export type AiQuotaTier = "FREE" | "PRO" | "ADMIN";

export interface AiChatQuotaDto {
  tier: AiQuotaTier;
  minuteLimit: number;
  minuteRemaining: number;
  minuteResetSeconds: number;
  dailyLimit: number;
  dailyRemaining: number;
  dailyResetSeconds: number;
}

export interface AiListingCardDto {
  id: string;
  slug: string;
  title: string;
  price: number;
  currency: string;
  year: number;
  mileage: number;
  fuelType: FuelType;
  transmission: Transmission;
  bodyType: BodyType;
  city: string;
  district: string;
  coverImageUrl: string | null;
  brandName: string;
  modelName: string;
  isFeatured: boolean;
  isVerifiedDealer: boolean;
  dealerName: string | null;
  tramerRecordTry: number;
  isAccidentFree: boolean;
}

export interface AiNavigationActionDto {
  label: string;
  href: string;
  kind: "filter" | "listing" | "route";
}

export interface AiQuotaResponseDto {
  quota: AiChatQuotaDto;
  provider: string;
  ready: boolean;
}

export interface AiChatResponseDto {
  reply: string;
  provider: string;
  ready: boolean;
  listings: AiListingCardDto[];
  actions: AiNavigationActionDto[];
  quota: AiChatQuotaDto;
}
