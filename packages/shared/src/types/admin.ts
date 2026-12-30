import type { z } from "zod";
import type {
  BodyType,
  DealerVerificationStatus,
  FuelType,
  ListingStatus,
  PaymentStatus,
  PaymentType,
  SubscriptionStatus,
  Transmission,
  UserRole,
} from "../enums/index.js";
import type {
  adminAuditActionSchema,
  adminAuditLogQuerySchema,
  adminAuditTargetTypeSchema,
  adminBulkListingStatusSchema,
  adminDealerQuerySchema,
  adminListingQuerySchema,
  adminPaymentQuerySchema,
  adminRejectDealerSchema,
  adminToggleFeaturedSchema,
  adminUpdateListingStatusSchema,
  adminUpdateUserRoleSchema,
  adminUpdateUserStatusSchema,
  adminUserQuerySchema,
  adminVerifyDealerSchema,
  catalogBrandSchema,
  catalogModelSchema,
  catalogProviderNameSchema,
  catalogTrimSchema,
  externalCatalogBrandsQuerySchema,
  externalCatalogModelsQuerySchema,
  externalCatalogTrimsQuerySchema,
  userExternalCatalogModelsQuerySchema,
  userExternalCatalogTrimsQuerySchema,
  resolveCatalogSelectionSchema,
  importCatalogBrandsSchema,
  importCatalogModelsSchema,
  importCatalogTrimsSchema,
  updateCatalogModelSchema,
  updateCatalogTrimSchema,
} from "../schemas/admin.js";
import type { DealerProfileDto } from "./auth.js";
import type {
  BrandDto,
  ListingDto,
  ListingSellerDealerDto,
  ListingSellerDto,
  ListingsPaginationDto,
  ModelDto,
  TrimDto,
} from "./listings.js";

export type AdminAuditTargetType = z.infer<typeof adminAuditTargetTypeSchema>;
export type AdminAuditAction = z.infer<typeof adminAuditActionSchema>;
export type AdminAuditLogQueryInput = z.infer<typeof adminAuditLogQuerySchema>;
export type AdminListingQueryInput = z.infer<typeof adminListingQuerySchema>;
export type AdminUpdateListingStatusInput = z.infer<
  typeof adminUpdateListingStatusSchema
>;
export type AdminBulkListingStatusInput = z.infer<
  typeof adminBulkListingStatusSchema
>;
export type AdminToggleFeaturedInput = z.infer<
  typeof adminToggleFeaturedSchema
>;
export type AdminDealerQueryInput = z.infer<typeof adminDealerQuerySchema>;
export type AdminVerifyDealerInput = z.infer<typeof adminVerifyDealerSchema>;
export type AdminRejectDealerInput = z.infer<typeof adminRejectDealerSchema>;
export type AdminUserQueryInput = z.infer<typeof adminUserQuerySchema>;
export type AdminUpdateUserStatusInput = z.infer<
  typeof adminUpdateUserStatusSchema
>;
export type AdminUpdateUserRoleInput = z.infer<
  typeof adminUpdateUserRoleSchema
>;
export type AdminPaymentQueryInput = z.infer<typeof adminPaymentQuerySchema>;
export type CatalogBrandInput = z.infer<typeof catalogBrandSchema>;
export type CatalogModelInput = z.infer<typeof catalogModelSchema>;
export type UpdateCatalogModelInput = z.infer<typeof updateCatalogModelSchema>;
export type CatalogTrimInput = z.infer<typeof catalogTrimSchema>;
export type UpdateCatalogTrimInput = z.infer<typeof updateCatalogTrimSchema>;
export type CatalogProviderName = z.infer<typeof catalogProviderNameSchema>;
export type ExternalCatalogBrandsQueryInput = z.infer<
  typeof externalCatalogBrandsQuerySchema
>;
export type ExternalCatalogModelsQueryInput = z.infer<
  typeof externalCatalogModelsQuerySchema
>;
export type ExternalCatalogTrimsQueryInput = z.infer<
  typeof externalCatalogTrimsQuerySchema
>;
export type UserExternalCatalogModelsQueryInput = z.infer<
  typeof userExternalCatalogModelsQuerySchema
>;
export type UserExternalCatalogTrimsQueryInput = z.infer<
  typeof userExternalCatalogTrimsQuerySchema
>;
export type ResolveCatalogSelectionInput = z.infer<
  typeof resolveCatalogSelectionSchema
>;
export type ImportCatalogBrandsInput = z.infer<
  typeof importCatalogBrandsSchema
>;
export type ImportCatalogModelsInput = z.infer<
  typeof importCatalogModelsSchema
>;
export type ImportCatalogTrimsInput = z.infer<typeof importCatalogTrimsSchema>;

export interface AdminBulkListingStatusResultDto {
  succeeded: Array<{ id: string; title: string; status: ListingStatus }>;
  failed: Array<{ id: string; code: string; message: string }>;
}

export interface CatalogProviderInfoDto {
  name: CatalogProviderName;
  label: string;
  configured: boolean;
  supportsTrims: boolean;
  supportsSpecs: boolean;
  description: string;
}

export interface ExternalCatalogProvidersResponseDto {
  activeProvider: CatalogProviderName;
  providers: CatalogProviderInfoDto[];
}

export interface ExternalBrandCandidateDto {
  externalId: string;
  name: string;
  slug: string;
  logoUrl: string;
  alreadyImported: boolean;
  existingId: string | null;
}

export interface ExternalModelCandidateDto {
  externalId: string;
  name: string;
  slug: string;
  alreadyImported: boolean;
  existingId: string | null;
}

export interface ExternalTrimCandidateDto {
  externalId: string;
  name: string;
  slug: string;
  alreadyImported: boolean;
  existingId: string | null;
  defaultFuelType: FuelType | null;
  defaultTransmission: Transmission | null;
  defaultBodyType: BodyType | null;
  yearFrom: number | null;
  yearTo: number | null;
}

export interface CatalogImportResultDto<T> {
  importedCount: number;
  skippedCount: number;
  items: T[];
}

export interface ResolveCatalogSelectionResponseDto {
  brand: BrandDto;
  model: ModelDto;
  trim: TrimDto | null;
}

export interface AdminAuditLogDto {
  id: string;
  adminId: string;
  admin: {
    id: string;
    fullName: string;
    email: string;
  };
  action: AdminAuditAction | string;
  targetType: AdminAuditTargetType | string;
  targetId: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface AdminOverviewDto {
  pendingListings: number;
  publishedListings: number;
  pendingDealers: number;
  verifiedDealers: number;
  totalUsers: number;
  succeededRevenueTRY: number;
  recentAuditLogs: AdminAuditLogDto[];
}

export interface PaginatedAdminAuditLogsResponse {
  items: AdminAuditLogDto[];
  pagination: ListingsPaginationDto;
}

export interface AdminListingSummaryDto {
  id: string;
  title: string;
  slug: string;
  price: number;
  currency: string;
  year: number;
  mileage: number;
  city: string;
  district: string;
  status: ListingStatus;
  publishedAt: string | null;
  expiresAt: string | null;
  pendingFeaturedBoost: boolean;
  isFeatured: boolean;
  featuredUntil: string | null;
  rejectionReason: string | null;
  viewsCount: number;
  createdAt: string;
  updatedAt: string;
  coverImageUrl: string | null;
  brand: BrandDto;
  model: ModelDto;
  trim: TrimDto | null;
  seller: {
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
    role: UserRole;
    dealerProfile: {
      id: string;
      companyName: string;
      slug: string;
      isVerified: boolean;
    } | null;
  };
}

export interface PaginatedAdminListingsResponse {
  items: AdminListingSummaryDto[];
  pagination: ListingsPaginationDto;
}

export interface AdminListingDetailDto extends Omit<ListingDto, "seller"> {
  seller: ListingSellerDto & {
    email: string;
    dealerProfile: (ListingSellerDealerDto & { taxNumber: string }) | null;
  };
}

export interface AdminDealerDto extends DealerProfileDto {
  activeListingsCount: number;
  totalListingsCount: number;
  user: {
    id: string;
    email: string;
    fullName: string;
    phone: string | null;
    isActive: boolean;
  };
}

export interface PaginatedAdminDealersResponse {
  items: AdminDealerDto[];
  pagination: ListingsPaginationDto;
}

export interface AdminUserDto {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  listingsCount: number;
  dealerProfile: {
    id: string;
    companyName: string;
    slug: string;
    isVerified: boolean;
    verificationStatus?: DealerVerificationStatus;
    subscriptionStatus: SubscriptionStatus;
  } | null;
}

export interface PaginatedAdminUsersResponse {
  items: AdminUserDto[];
  pagination: ListingsPaginationDto;
}

export interface AdminPaymentDto {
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
  user: {
    id: string;
    fullName: string;
    email: string;
    role: UserRole;
    companyName: string | null;
  };
  listing: {
    id: string;
    title: string;
    slug: string;
  } | null;
}

export interface PaginatedAdminPaymentsResponse {
  items: AdminPaymentDto[];
  pagination: ListingsPaginationDto;
}

