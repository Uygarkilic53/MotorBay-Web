import type { RequestHandler } from "express";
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
  ApiResponse,
  BrandDto,
  CatalogBrandInput,
  CatalogImportResultDto,
  CatalogModelInput,
  CatalogTrimInput,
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
  ModelDto,
  PaginatedAdminAuditLogsResponse,
  PaginatedAdminDealersResponse,
  PaginatedAdminListingsResponse,
  PaginatedAdminPaymentsResponse,
  PaginatedAdminUsersResponse,
  TrimDto,
  UpdateCatalogModelInput,
  UpdateCatalogTrimInput,
} from "@repo/shared";
import { AppError } from "../../middlewares/error-handler.js";
import {
  bulkModerateListingStatus,
  createCatalogBrand,
  createCatalogModel,
  createCatalogTrim,
  deleteCatalogBrand,
  deleteCatalogModel,
  deleteCatalogTrim,
  deleteListingByAdmin,
  getAdminListingById,
  getAdminOverview,
  getExternalCatalogProviders,
  importExternalCatalogBrands,
  importExternalCatalogModels,
  importExternalCatalogTrims,
  listAdminAuditLogs,
  listAdminDealers,
  listAdminListings,
  listAdminPayments,
  listAdminUsers,
  moderateListingStatus,
  previewExternalCatalogBrands,
  previewExternalCatalogModels,
  previewExternalCatalogTrims,
  rejectDealerApplication,
  toggleDealerVerification,
  toggleAdminUserStatus,
  toggleListingFeatured,
  updateAdminUserRole,
  updateCatalogBrand,
  updateCatalogModel,
  updateCatalogTrim,
} from "./admin.service.js";

function requireAdminId(userId: string | undefined): string {
  if (!userId) {
    throw new AppError("Authentication required", 401, "UNAUTHORIZED");
  }
  return userId;
}

export const getOverview: RequestHandler = async (_req, res, next) => {
  try {
    const overview = await getAdminOverview();
    const response: ApiResponse<AdminOverviewDto> = {
      success: true,
      data: overview,
    };
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const getAuditLogs: RequestHandler = async (req, res, next) => {
  try {
    const data = await listAdminAuditLogs(
      req.query as unknown as AdminAuditLogQueryInput,
    );
    const response: ApiResponse<PaginatedAdminAuditLogsResponse> = {
      success: true,
      data,
    };
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const getListingsForAdmin: RequestHandler = async (req, res, next) => {
  try {
    const data = await listAdminListings(
      req.query as unknown as AdminListingQueryInput,
    );
    const response: ApiResponse<PaginatedAdminListingsResponse> = {
      success: true,
      data,
    };
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const getListingDetailForAdmin: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const { id } = req.params as { id: string };
    const listing = await getAdminListingById(id);
    const response: ApiResponse<{ listing: AdminListingDetailDto }> = {
      success: true,
      data: { listing },
    };
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const updateListingModerationStatus: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const adminId = requireAdminId(req.user?.id);
    const { id } = req.params as { id: string };
    const listing = await moderateListingStatus(
      adminId,
      id,
      req.body as AdminUpdateListingStatusInput,
    );
    const response: ApiResponse<{ listing: AdminListingDetailDto }> = {
      success: true,
      data: { listing },
    };
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const bulkUpdateListingModerationStatus: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const adminId = requireAdminId(req.user?.id);
    const result = await bulkModerateListingStatus(
      adminId,
      req.body as AdminBulkListingStatusInput,
    );
    const response: ApiResponse<AdminBulkListingStatusResultDto> = {
      success: true,
      data: result,
    };
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const updateListingFeatured: RequestHandler = async (req, res, next) => {
  try {
    const adminId = requireAdminId(req.user?.id);
    const { id } = req.params as { id: string };
    const listing = await toggleListingFeatured(
      adminId,
      id,
      req.body as AdminToggleFeaturedInput,
    );
    const response: ApiResponse<{ listing: AdminListingDetailDto }> = {
      success: true,
      data: { listing },
    };
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const removeListingByAdmin: RequestHandler = async (req, res, next) => {
  try {
    const adminId = requireAdminId(req.user?.id);
    const { id } = req.params as { id: string };
    await deleteListingByAdmin(adminId, id);
    const response: ApiResponse<{ message: string }> = {
      success: true,
      data: { message: "Listing deleted successfully" },
    };
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const getDealersForAdmin: RequestHandler = async (req, res, next) => {
  try {
    const data = await listAdminDealers(
      req.query as unknown as AdminDealerQueryInput,
    );
    const response: ApiResponse<PaginatedAdminDealersResponse> = {
      success: true,
      data,
    };
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const verifyDealer: RequestHandler = async (req, res, next) => {
  try {
    const adminId = requireAdminId(req.user?.id);
    const { id } = req.params as { id: string };
    const dealer = await toggleDealerVerification(
      adminId,
      id,
      (req.body as AdminVerifyDealerInput | undefined) ?? {},
    );
    const response: ApiResponse<{ dealer: AdminDealerDto }> = {
      success: true,
      data: { dealer },
    };
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const rejectDealer: RequestHandler = async (req, res, next) => {
  try {
    const adminId = requireAdminId(req.user?.id);
    const { id } = req.params as { id: string };
    const dealer = await rejectDealerApplication(
      adminId,
      id,
      req.body as AdminRejectDealerInput,
    );
    const response: ApiResponse<{ dealer: AdminDealerDto }> = {
      success: true,
      data: { dealer },
    };
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const createBrand: RequestHandler = async (req, res, next) => {
  try {
    const adminId = requireAdminId(req.user?.id);
    const brand = await createCatalogBrand(
      adminId,
      req.body as CatalogBrandInput,
    );
    const response: ApiResponse<{ brand: BrandDto }> = {
      success: true,
      data: { brand },
    };
    res.status(201).json(response);
  } catch (error) {
    next(error);
  }
};

export const updateBrand: RequestHandler = async (req, res, next) => {
  try {
    const adminId = requireAdminId(req.user?.id);
    const { id } = req.params as { id: string };
    const brand = await updateCatalogBrand(
      adminId,
      id,
      req.body as CatalogBrandInput,
    );
    const response: ApiResponse<{ brand: BrandDto }> = {
      success: true,
      data: { brand },
    };
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const deleteBrand: RequestHandler = async (req, res, next) => {
  try {
    const adminId = requireAdminId(req.user?.id);
    const { id } = req.params as { id: string };
    await deleteCatalogBrand(adminId, id);
    const response: ApiResponse<{ message: string }> = {
      success: true,
      data: { message: "Brand deleted successfully" },
    };
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const createModel: RequestHandler = async (req, res, next) => {
  try {
    const adminId = requireAdminId(req.user?.id);
    const model = await createCatalogModel(
      adminId,
      req.body as CatalogModelInput,
    );
    const response: ApiResponse<{ model: ModelDto }> = {
      success: true,
      data: { model },
    };
    res.status(201).json(response);
  } catch (error) {
    next(error);
  }
};

export const updateModel: RequestHandler = async (req, res, next) => {
  try {
    const adminId = requireAdminId(req.user?.id);
    const { id } = req.params as { id: string };
    const model = await updateCatalogModel(
      adminId,
      id,
      req.body as UpdateCatalogModelInput,
    );
    const response: ApiResponse<{ model: ModelDto }> = {
      success: true,
      data: { model },
    };
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const deleteModel: RequestHandler = async (req, res, next) => {
  try {
    const adminId = requireAdminId(req.user?.id);
    const { id } = req.params as { id: string };
    await deleteCatalogModel(adminId, id);
    const response: ApiResponse<{ message: string }> = {
      success: true,
      data: { message: "Model deleted successfully" },
    };
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const createTrim: RequestHandler = async (req, res, next) => {
  try {
    const adminId = requireAdminId(req.user?.id);
    const trim = await createCatalogTrim(adminId, req.body as CatalogTrimInput);
    const response: ApiResponse<{ trim: TrimDto }> = {
      success: true,
      data: { trim },
    };
    res.status(201).json(response);
  } catch (error) {
    next(error);
  }
};

export const updateTrim: RequestHandler = async (req, res, next) => {
  try {
    const adminId = requireAdminId(req.user?.id);
    const { id } = req.params as { id: string };
    const trim = await updateCatalogTrim(
      adminId,
      id,
      req.body as UpdateCatalogTrimInput,
    );
    const response: ApiResponse<{ trim: TrimDto }> = {
      success: true,
      data: { trim },
    };
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const deleteTrim: RequestHandler = async (req, res, next) => {
  try {
    const adminId = requireAdminId(req.user?.id);
    const { id } = req.params as { id: string };
    await deleteCatalogTrim(adminId, id);
    const response: ApiResponse<{ message: string }> = {
      success: true,
      data: { message: "Trim deleted successfully" },
    };
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const getExternalProviders: RequestHandler = (_req, res) => {
  const data = getExternalCatalogProviders();
  const response: ApiResponse<ExternalCatalogProvidersResponseDto> = {
    success: true,
    data,
  };
  res.status(200).json(response);
};

export const getExternalBrands: RequestHandler = async (req, res, next) => {
  try {
    const data = await previewExternalCatalogBrands(
      req.query as unknown as ExternalCatalogBrandsQueryInput,
    );
    const response: ApiResponse<{
      provider: string;
      items: ExternalBrandCandidateDto[];
    }> = {
      success: true,
      data,
    };
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const getExternalModels: RequestHandler = async (req, res, next) => {
  try {
    const data = await previewExternalCatalogModels(
      req.query as unknown as ExternalCatalogModelsQueryInput,
    );
    const response: ApiResponse<{
      provider: string;
      brand: BrandDto;
      items: ExternalModelCandidateDto[];
    }> = {
      success: true,
      data,
    };
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const getExternalTrims: RequestHandler = async (req, res, next) => {
  try {
    const data = await previewExternalCatalogTrims(
      req.query as unknown as ExternalCatalogTrimsQueryInput,
    );
    const response: ApiResponse<{
      provider: string;
      supportsTrims: boolean;
      model: ModelDto;
      items: ExternalTrimCandidateDto[];
    }> = {
      success: true,
      data,
    };
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const importExternalBrands: RequestHandler = async (req, res, next) => {
  try {
    const adminId = requireAdminId(req.user?.id);
    const data = await importExternalCatalogBrands(
      adminId,
      req.body as ImportCatalogBrandsInput,
    );
    const response: ApiResponse<CatalogImportResultDto<BrandDto>> = {
      success: true,
      data,
    };
    res.status(201).json(response);
  } catch (error) {
    next(error);
  }
};

export const importExternalModels: RequestHandler = async (req, res, next) => {
  try {
    const adminId = requireAdminId(req.user?.id);
    const data = await importExternalCatalogModels(
      adminId,
      req.body as ImportCatalogModelsInput,
    );
    const response: ApiResponse<CatalogImportResultDto<ModelDto>> = {
      success: true,
      data,
    };
    res.status(201).json(response);
  } catch (error) {
    next(error);
  }
};

export const importExternalTrims: RequestHandler = async (req, res, next) => {
  try {
    const adminId = requireAdminId(req.user?.id);
    const data = await importExternalCatalogTrims(
      adminId,
      req.body as ImportCatalogTrimsInput,
    );
    const response: ApiResponse<CatalogImportResultDto<TrimDto>> = {
      success: true,
      data,
    };
    res.status(201).json(response);
  } catch (error) {
    next(error);
  }
};

export const getUsersForAdmin: RequestHandler = async (req, res, next) => {
  try {
    const data = await listAdminUsers(
      req.query as unknown as AdminUserQueryInput,
    );
    const response: ApiResponse<PaginatedAdminUsersResponse> = {
      success: true,
      data,
    };
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const updateUserStatus: RequestHandler = async (req, res, next) => {
  try {
    const adminId = requireAdminId(req.user?.id);
    const { id } = req.params as { id: string };
    const user = await toggleAdminUserStatus(
      adminId,
      id,
      (req.body as AdminUpdateUserStatusInput | undefined) ?? {},
    );
    const response: ApiResponse<{ user: AdminUserDto }> = {
      success: true,
      data: { user },
    };
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const updateUserRole: RequestHandler = async (req, res, next) => {
  try {
    const adminId = requireAdminId(req.user?.id);
    const { id } = req.params as { id: string };
    const user = await updateAdminUserRole(
      adminId,
      id,
      req.body as AdminUpdateUserRoleInput,
    );
    const response: ApiResponse<{ user: AdminUserDto }> = {
      success: true,
      data: { user },
    };
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const getPaymentsForAdmin: RequestHandler = async (req, res, next) => {
  try {
    const data = await listAdminPayments(
      req.query as unknown as AdminPaymentQueryInput,
    );
    const response: ApiResponse<PaginatedAdminPaymentsResponse> = {
      success: true,
      data,
    };
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};
