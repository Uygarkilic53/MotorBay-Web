import type {
  AdminAuditLogQueryInput,
  AdminBulkListingStatusInput,
  AdminBulkListingStatusResultDto,
  AdminDealerDto,
  AdminDealerQueryInput,
  AdminListingDetailDto,
  AdminListingQueryInput,
  AdminOverviewDto,
  AdminPaymentQueryInput,
  AdminRejectDealerInput,
  AdminToggleFeaturedInput,
  AdminUpdateListingStatusInput,
  AdminUpdateUserRoleInput,
  AdminUpdateUserStatusInput,
  AdminUserDto,
  AdminUserQueryInput,
  AdminVerifyDealerInput,
  AiChatInput,
  AiChatResponseDto,
  AiQuotaResponseDto,
  ApiErrorDetail,
  ApiErrorResponse,
  ApiResponse,
  AuthSessionResponse,
  AuthUserDto,
  BrandDto,
  CancelSubmissionResponseDto,
  CatalogBrandInput,
  CatalogImportResultDto,
  CatalogModelInput,
  CatalogTrimInput,
  CheckoutSessionDto,
  CreateListingInput,
  DealerProfileDto,
  ExternalBrandCandidateDto,
  ExternalCatalogBrandsQueryInput,
  ExternalCatalogModelsQueryInput,
  ExternalCatalogProvidersResponseDto,
  ExternalCatalogTrimsQueryInput,
  ExternalModelCandidateDto,
  ExternalTrimCandidateDto,
  ImportCatalogBrandsInput,
  ImportCatalogModelsInput,
  ImportCatalogTrimsInput,
  ListingDto,
  ListingFilterInput,
  ListingImageDto,
  LoginInput,
  ModelDto,
  NotificationDto,
  NotificationQueryInput,
  PaginatedAdminAuditLogsResponse,
  PaginatedAdminDealersResponse,
  PaginatedAdminListingsResponse,
  PaginatedAdminPaymentsResponse,
  PaginatedAdminUsersResponse,
  PaginatedListingsResponse,
  PaginatedNotificationsResponse,
  PaymentDto,
  PublicDealerDto,
  PublishCheckoutInput,
  PublishCheckoutResponseDto,
  RegisterInput,
  ResolveCatalogSelectionInput,
  ResolveCatalogSelectionResponseDto,
  ResubmitDealerApplicationInput,
  ResubmitDealerApplicationResponseDto,
  SubscriptionSummaryDto,
  TrimDto,
  UpdateCatalogModelInput,
  UpdateCatalogTrimInput,
  UpdateDealerProfileInput,
  UpdateListingInput,
  UpdateProfileInput,
  UpgradeToDealerInput,
  UpgradeToDealerResponseDto,
  UserExternalCatalogModelsQueryInput,
  UserExternalCatalogTrimsQueryInput,
  VerifyCheckoutSessionResponseDto,
} from "@repo/shared";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: ApiErrorDetail[];
  public readonly retryAfterSeconds?: number;

  constructor(
    message: string,
    status: number,
    code = "API_ERROR",
    details?: ApiErrorDetail[],
    retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    this.details = details;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

let activeRefreshPromise: Promise<boolean> | null = null;

async function tryRefreshSession(): Promise<boolean> {
  if (typeof window === "undefined") {
    return false;
  }

  if (!activeRefreshPromise) {
    activeRefreshPromise = (async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/api/auth/refresh`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        });
        return response.ok;
      } catch {
        return false;
      } finally {
        activeRefreshPromise = null;
      }
    })();
  }

  return activeRefreshPromise;
}

export async function refreshAuthSession(): Promise<boolean> {
  return tryRefreshSession();
}

const SKIP_REFRESH_PATHS = new Set([
  "/api/auth/login",
  "/api/auth/register",
  "/api/auth/refresh",
  "/api/auth/logout",
]);

interface ApiFetchOptions extends RequestInit {
  retryOnUnauthorized?: boolean;
}

async function parseJsonSafe<T>(response: Response): Promise<T | null> {
  try {
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

export async function apiFetch<T>(
  path: string,
  options: ApiFetchOptions = {},
): Promise<T> {
  const { retryOnUnauthorized = true, headers, body, ...rest } = options;
  const isFormData =
    typeof FormData !== "undefined" && body instanceof FormData;

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...rest,
    body,
    credentials: "include",
    headers: {
      ...(isFormData ? {} : { "Content-Type": "application/json" }),
      ...headers,
    },
  });

  if (
    response.status === 401 &&
    retryOnUnauthorized &&
    !SKIP_REFRESH_PATHS.has(path) &&
    typeof window !== "undefined"
  ) {
    const refreshed = await tryRefreshSession();
    if (refreshed) {
      return apiFetch<T>(path, {
        ...options,
        retryOnUnauthorized: false,
      });
    }
  }

  const payload = await parseJsonSafe<ApiResponse<T> | ApiErrorResponse>(
    response,
  );

  if (!response.ok || !payload || !payload.success) {
    const errorBody =
      payload && !payload.success
        ? payload.error
        : {
            code: "REQUEST_FAILED",
            message: `Request failed with status ${response.status}`,
          };

    const retryAfterHeader = response.headers.get("Retry-After");
    const parsedRetryAfter = retryAfterHeader ? Number(retryAfterHeader) : NaN;
    const retryAfterSeconds =
      Number.isFinite(parsedRetryAfter) && parsedRetryAfter > 0
        ? Math.ceil(parsedRetryAfter)
        : undefined;

    throw new ApiClientError(
      errorBody.message,
      response.status,
      errorBody.code,
      errorBody.details,
      retryAfterSeconds,
    );
  }

  return payload.data;
}

export interface ServerFetchOptions {
  cookieHeader?: string;
  forwardedFor?: string;
}

export async function serverFetch<T>(
  path: string,
  options: ServerFetchOptions = {},
): Promise<T> {
  const baseUrl = process.env.INTERNAL_API_URL ?? API_BASE_URL;
  const headers: Record<string, string> = {};
  if (options.cookieHeader) {
    headers.Cookie = options.cookieHeader;
  }
  if (options.forwardedFor) {
    headers["X-Forwarded-For"] = options.forwardedFor;
  }
  const response = await fetch(`${baseUrl}${path}`, {
    method: "GET",
    cache: "no-store",
    headers,
  });

  const payload = await parseJsonSafe<ApiResponse<T> | ApiErrorResponse>(
    response,
  );

  if (!response.ok || !payload || !payload.success) {
    const errorBody =
      payload && !payload.success
        ? payload.error
        : {
            code: "REQUEST_FAILED",
            message: `Request failed with status ${response.status}`,
          };

    const retryAfterHeader = response.headers.get("Retry-After");
    const parsedRetryAfter = retryAfterHeader ? Number(retryAfterHeader) : NaN;
    const retryAfterSeconds =
      Number.isFinite(parsedRetryAfter) && parsedRetryAfter > 0
        ? Math.ceil(parsedRetryAfter)
        : undefined;

    throw new ApiClientError(
      errorBody.message,
      response.status,
      errorBody.code,
      errorBody.details,
      retryAfterSeconds,
    );
  }

  return payload.data;
}

export function buildQueryString(
  params: Record<string, string | number | boolean | null | undefined>,
): string {
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") {
      continue;
    }
    searchParams.set(key, String(value));
  }
  const query = searchParams.toString();
  return query ? `?${query}` : "";
}

export function buildListingQueryString(
  filters: Partial<ListingFilterInput>,
): string {
  return buildQueryString(
    filters as Record<string, string | number | boolean | null | undefined>,
  );
}

export const authApi = {
  register: (input: RegisterInput) =>
    apiFetch<AuthSessionResponse>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  login: (input: LoginInput) =>
    apiFetch<AuthSessionResponse>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  logout: () =>
    apiFetch<{ message: string }>("/api/auth/logout", {
      method: "POST",
      body: JSON.stringify({}),
    }),
  me: () =>
    apiFetch<{ user: AuthUserDto }>("/api/auth/me", {
      method: "GET",
    }),
};

export const usersApi = {
  updateMe: (input: UpdateProfileInput) =>
    apiFetch<{ user: AuthUserDto }>("/api/users/me", {
      method: "PATCH",
      body: JSON.stringify(input),
    }),
};

export const dealersApi = {
  list: () =>
    apiFetch<{ dealers: PublicDealerDto[] }>("/api/dealers", {
      method: "GET",
    }),
  uploadLogo: (file: File) => {
    const formData = new FormData();
    formData.append("logo", file);
    return apiFetch<{ logoUrl: string; publicId: string }>(
      "/api/dealers/logo",
      {
        method: "POST",
        body: formData,
      },
    );
  },
  updateMe: (input: UpdateDealerProfileInput) =>
    apiFetch<{ dealerProfile: DealerProfileDto }>("/api/dealers/me", {
      method: "PATCH",
      body: JSON.stringify(input),
    }),
  upgrade: (input: UpgradeToDealerInput) =>
    apiFetch<UpgradeToDealerResponseDto>("/api/dealers/upgrade", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  resubmitApplication: (input: ResubmitDealerApplicationInput) =>
    apiFetch<ResubmitDealerApplicationResponseDto>("/api/dealers/application", {
      method: "PATCH",
      body: JSON.stringify(input),
    }),
};

export const catalogApi = {
  brands: () =>
    apiFetch<{ brands: BrandDto[] }>("/api/catalog/brands", {
      method: "GET",
    }),
  models: (brandId: string) =>
    apiFetch<{ models: ModelDto[] }>(`/api/catalog/brands/${brandId}/models`, {
      method: "GET",
    }),
  trims: (modelId: string) =>
    apiFetch<{ trims: TrimDto[] }>(`/api/catalog/models/${modelId}/trims`, {
      method: "GET",
    }),
  externalProviders: () =>
    apiFetch<ExternalCatalogProvidersResponseDto>(
      "/api/catalog/external/providers",
      { method: "GET" },
    ),
  externalBrands: (query: Partial<ExternalCatalogBrandsQueryInput> = {}) =>
    apiFetch<{ provider: string; items: ExternalBrandCandidateDto[] }>(
      `/api/catalog/external/brands${buildQueryString(query)}`,
      { method: "GET" },
    ),
  externalModels: (query: UserExternalCatalogModelsQueryInput) =>
    apiFetch<{ provider: string; items: ExternalModelCandidateDto[] }>(
      `/api/catalog/external/models${buildQueryString(query)}`,
      { method: "GET" },
    ),
  externalTrims: (query: UserExternalCatalogTrimsQueryInput) =>
    apiFetch<{
      provider: string;
      supportsTrims: boolean;
      items: ExternalTrimCandidateDto[];
    }>(`/api/catalog/external/trims${buildQueryString(query)}`, {
      method: "GET",
    }),
  resolve: (input: ResolveCatalogSelectionInput) =>
    apiFetch<ResolveCatalogSelectionResponseDto>("/api/catalog/resolve", {
      method: "POST",
      body: JSON.stringify(input),
    }),
};

export const listingsApi = {
  search: (filters: Partial<ListingFilterInput> = {}) =>
    apiFetch<PaginatedListingsResponse>(
      `/api/listings${buildListingQueryString(filters)}`,
      { method: "GET" },
    ),
  getBySlug: (slug: string) =>
    apiFetch<{ listing: ListingDto }>(
      `/api/listings/${encodeURIComponent(slug)}`,
      { method: "GET" },
    ),
  similar: (slug: string, limit = 4) =>
    apiFetch<{ items: ListingDto[] }>(
      `/api/listings/${encodeURIComponent(slug)}/similar?limit=${limit}`,
      { method: "GET" },
    ),
  myAll: () =>
    apiFetch<{ items: ListingDto[] }>("/api/listings/my/all", {
      method: "GET",
    }),
  create: (input: CreateListingInput) =>
    apiFetch<{ listing: ListingDto }>("/api/listings", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  update: (id: string, input: UpdateListingInput) =>
    apiFetch<{ listing: ListingDto }>(`/api/listings/${id}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    }),
  remove: (id: string) =>
    apiFetch<{ message: string }>(`/api/listings/${id}`, {
      method: "DELETE",
    }),
  cancelSubmission: (id: string) =>
    apiFetch<CancelSubmissionResponseDto>(
      `/api/listings/${id}/cancel-submission`,
      {
        method: "POST",
      },
    ),
  uploadImages: (id: string, files: File[]) => {
    const formData = new FormData();
    for (const file of files) {
      formData.append("images", file);
    }
    return apiFetch<{ images: ListingImageDto[] }>(
      `/api/listings/${id}/images`,
      {
        method: "POST",
        body: formData,
      },
    );
  },
  removeImage: (id: string, imageId: string) =>
    apiFetch<{ message: string }>(`/api/listings/${id}/images/${imageId}`, {
      method: "DELETE",
    }),
};

export const adminApi = {
  overview: () =>
    apiFetch<AdminOverviewDto>("/api/admin/overview", {
      method: "GET",
    }),
  auditLogs: (query: Partial<AdminAuditLogQueryInput> = {}) =>
    apiFetch<PaginatedAdminAuditLogsResponse>(
      `/api/admin/audit-logs${buildQueryString(query)}`,
      { method: "GET" },
    ),
  listings: (query: Partial<AdminListingQueryInput> = {}) =>
    apiFetch<PaginatedAdminListingsResponse>(
      `/api/admin/listings${buildQueryString(query)}`,
      { method: "GET" },
    ),
  listingById: (id: string) =>
    apiFetch<{ listing: AdminListingDetailDto }>(`/api/admin/listings/${id}`, {
      method: "GET",
    }),
  updateListingStatus: (id: string, input: AdminUpdateListingStatusInput) =>
    apiFetch<{ listing: AdminListingDetailDto }>(
      `/api/admin/listings/${id}/status`,
      {
        method: "PATCH",
        body: JSON.stringify(input),
      },
    ),
  bulkUpdateListingStatus: (input: AdminBulkListingStatusInput) =>
    apiFetch<AdminBulkListingStatusResultDto>(
      "/api/admin/listings/bulk-status",
      {
        method: "POST",
        body: JSON.stringify(input),
      },
    ),
  toggleListingFeatured: (id: string, input: AdminToggleFeaturedInput) =>
    apiFetch<{ listing: AdminListingDetailDto }>(
      `/api/admin/listings/${id}/featured`,
      {
        method: "PATCH",
        body: JSON.stringify(input),
      },
    ),
  deleteListing: (id: string) =>
    apiFetch<{ message: string }>(`/api/admin/listings/${id}`, {
      method: "DELETE",
    }),
  dealers: (query: Partial<AdminDealerQueryInput> = {}) =>
    apiFetch<PaginatedAdminDealersResponse>(
      `/api/admin/dealers${buildQueryString(query)}`,
      { method: "GET" },
    ),
  verifyDealer: (id: string, input: AdminVerifyDealerInput = {}) =>
    apiFetch<{ dealer: AdminDealerDto }>(`/api/admin/dealers/${id}/verify`, {
      method: "PATCH",
      body: JSON.stringify(input),
    }),
  rejectDealer: (id: string, input: AdminRejectDealerInput) =>
    apiFetch<{ dealer: AdminDealerDto }>(`/api/admin/dealers/${id}/reject`, {
      method: "PATCH",
      body: JSON.stringify(input),
    }),
  createBrand: (input: CatalogBrandInput) =>
    apiFetch<{ brand: BrandDto }>("/api/admin/catalog/brands", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  updateBrand: (id: string, input: CatalogBrandInput) =>
    apiFetch<{ brand: BrandDto }>(`/api/admin/catalog/brands/${id}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    }),
  deleteBrand: (id: string) =>
    apiFetch<{ message: string }>(`/api/admin/catalog/brands/${id}`, {
      method: "DELETE",
    }),
  createModel: (input: CatalogModelInput) =>
    apiFetch<{ model: ModelDto }>("/api/admin/catalog/models", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  updateModel: (id: string, input: UpdateCatalogModelInput) =>
    apiFetch<{ model: ModelDto }>(`/api/admin/catalog/models/${id}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    }),
  deleteModel: (id: string) =>
    apiFetch<{ message: string }>(`/api/admin/catalog/models/${id}`, {
      method: "DELETE",
    }),
  createTrim: (input: CatalogTrimInput) =>
    apiFetch<{ trim: TrimDto }>("/api/admin/catalog/trims", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  updateTrim: (id: string, input: UpdateCatalogTrimInput) =>
    apiFetch<{ trim: TrimDto }>(`/api/admin/catalog/trims/${id}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    }),
  deleteTrim: (id: string) =>
    apiFetch<{ message: string }>(`/api/admin/catalog/trims/${id}`, {
      method: "DELETE",
    }),
  externalCatalogProviders: () =>
    apiFetch<ExternalCatalogProvidersResponseDto>(
      "/api/admin/catalog/external/providers",
      { method: "GET" },
    ),
  externalCatalogBrands: (query: Partial<ExternalCatalogBrandsQueryInput> = {}) =>
    apiFetch<{ provider: string; items: ExternalBrandCandidateDto[] }>(
      `/api/admin/catalog/external/brands${buildQueryString(query)}`,
      { method: "GET" },
    ),
  externalCatalogModels: (query: ExternalCatalogModelsQueryInput) =>
    apiFetch<{
      provider: string;
      brand: BrandDto;
      items: ExternalModelCandidateDto[];
    }>(`/api/admin/catalog/external/models${buildQueryString(query)}`, {
      method: "GET",
    }),
  externalCatalogTrims: (query: ExternalCatalogTrimsQueryInput) =>
    apiFetch<{
      provider: string;
      supportsTrims: boolean;
      model: ModelDto;
      items: ExternalTrimCandidateDto[];
    }>(`/api/admin/catalog/external/trims${buildQueryString(query)}`, {
      method: "GET",
    }),
  importExternalBrands: (input: ImportCatalogBrandsInput) =>
    apiFetch<CatalogImportResultDto<BrandDto>>(
      "/api/admin/catalog/external/import/brands",
      {
        method: "POST",
        body: JSON.stringify(input),
      },
    ),
  importExternalModels: (input: ImportCatalogModelsInput) =>
    apiFetch<CatalogImportResultDto<ModelDto>>(
      "/api/admin/catalog/external/import/models",
      {
        method: "POST",
        body: JSON.stringify(input),
      },
    ),
  importExternalTrims: (input: ImportCatalogTrimsInput) =>
    apiFetch<CatalogImportResultDto<TrimDto>>(
      "/api/admin/catalog/external/import/trims",
      {
        method: "POST",
        body: JSON.stringify(input),
      },
    ),
  users: (query: Partial<AdminUserQueryInput> = {}) =>
    apiFetch<PaginatedAdminUsersResponse>(
      `/api/admin/users${buildQueryString(query)}`,
      { method: "GET" },
    ),
  updateUserStatus: (id: string, input: AdminUpdateUserStatusInput = {}) =>
    apiFetch<{ user: AdminUserDto }>(`/api/admin/users/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify(input),
    }),
  updateUserRole: (id: string, input: AdminUpdateUserRoleInput) =>
    apiFetch<{ user: AdminUserDto }>(`/api/admin/users/${id}/role`, {
      method: "PATCH",
      body: JSON.stringify(input),
    }),
  payments: (query: Partial<AdminPaymentQueryInput> = {}) =>
    apiFetch<PaginatedAdminPaymentsResponse>(
      `/api/admin/payments${buildQueryString(query)}`,
      { method: "GET" },
    ),
};

export const paymentsApi = {
  publishCheckout: (input: PublishCheckoutInput) =>
    apiFetch<PublishCheckoutResponseDto>("/api/payments/publish-checkout", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  boostCheckout: (
    listingId: string,
    options?: { source?: "wizard" | "dashboard"; publishOnSuccess?: boolean },
  ) =>
    apiFetch<CheckoutSessionDto>("/api/payments/boost-checkout", {
      method: "POST",
      body: JSON.stringify({
        listingId,
        source: options?.source ?? "dashboard",
        publishOnSuccess: options?.publishOnSuccess ?? false,
      }),
    }),
  verifySession: (sessionId: string) =>
    apiFetch<VerifyCheckoutSessionResponseDto>("/api/payments/verify-session", {
      method: "POST",
      body: JSON.stringify({ sessionId }),
    }),
  cancelBoost: (listingId: string) =>
    apiFetch<{ updatedCount: number }>("/api/payments/cancel-boost", {
      method: "POST",
      body: JSON.stringify({ listingId }),
    }),
  dealerSubscription: () =>
    apiFetch<CheckoutSessionDto>("/api/payments/dealer-subscription", {
      method: "POST",
      body: JSON.stringify({}),
    }),
  individualSubscription: () =>
    apiFetch<CheckoutSessionDto>("/api/payments/individual-subscription", {
      method: "POST",
      body: JSON.stringify({}),
    }),
  subscription: () =>
    apiFetch<{ subscription: SubscriptionSummaryDto }>(
      "/api/payments/subscription",
      {
        method: "GET",
      },
    ),
  cancelSubscription: () =>
    apiFetch<{ subscription: SubscriptionSummaryDto }>(
      "/api/payments/subscription/cancel",
      {
        method: "POST",
        body: JSON.stringify({}),
      },
    ),
  resumeSubscription: () =>
    apiFetch<{ subscription: SubscriptionSummaryDto }>(
      "/api/payments/subscription/resume",
      {
        method: "POST",
        body: JSON.stringify({}),
      },
    ),
  myPayments: () =>
    apiFetch<{ items: PaymentDto[] }>("/api/payments/my", {
      method: "GET",
    }),
};

export const aiApi = {
  quota: () =>
    apiFetch<AiQuotaResponseDto>("/api/ai/quota", {
      method: "GET",
    }),
  chat: (input: AiChatInput | string) => {
    const body = typeof input === "string" ? { message: input } : input;
    return apiFetch<AiChatResponseDto>("/api/ai/chat", {
      method: "POST",
      body: JSON.stringify(body),
    });
  },
};

export const notificationsApi = {
  list: (query: Partial<NotificationQueryInput> = {}) =>
    apiFetch<PaginatedNotificationsResponse>(
      `/api/notifications${buildQueryString(query)}`,
      { method: "GET" },
    ),
  unreadCount: () =>
    apiFetch<{ unreadCount: number }>("/api/notifications/unread-count", {
      method: "GET",
    }),
  getById: (id: string) =>
    apiFetch<{ notification: NotificationDto }>(`/api/notifications/${id}`, {
      method: "GET",
    }),
  markRead: (id: string) =>
    apiFetch<{ notification: NotificationDto }>(
      `/api/notifications/${id}/read`,
      { method: "PATCH" },
    ),
  markAllRead: () =>
    apiFetch<{ updatedCount: number }>("/api/notifications/read-all", {
      method: "PATCH",
    }),
  remove: (id: string) =>
    apiFetch<{ message: string }>(`/api/notifications/${id}`, {
      method: "DELETE",
    }),
  clearRead: () =>
    apiFetch<{ deletedCount: number }>("/api/notifications/read", {
      method: "DELETE",
    }),
};
