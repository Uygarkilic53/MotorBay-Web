import { Router } from "express";
import {
  adminAuditLogQuerySchema,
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
  catalogTrimSchema,
  externalCatalogBrandsQuerySchema,
  externalCatalogModelsQuerySchema,
  externalCatalogTrimsQuerySchema,
  importCatalogBrandsSchema,
  importCatalogModelsSchema,
  importCatalogTrimsSchema,
  updateCatalogModelSchema,
  updateCatalogTrimSchema,
  UserRole,
  uuidSchema,
} from "@repo/shared";
import { z } from "zod";
import {
  requireAuth,
  requireRole,
  validateRequest,
} from "../../middlewares/index.js";
import {
  bulkUpdateListingModerationStatus,
  createBrand,
  createModel,
  createTrim,
  deleteBrand,
  deleteModel,
  deleteTrim,
  getAuditLogs,
  getDealersForAdmin,
  getExternalBrands,
  getExternalModels,
  getExternalProviders,
  getExternalTrims,
  getListingDetailForAdmin,
  getListingsForAdmin,
  getOverview,
  getPaymentsForAdmin,
  getUsersForAdmin,
  importExternalBrands,
  importExternalModels,
  importExternalTrims,
  rejectDealer,
  removeListingByAdmin,
  updateBrand,
  updateListingFeatured,
  updateListingModerationStatus,
  updateModel,
  updateTrim,
  updateUserRole,
  updateUserStatus,
  verifyDealer,
} from "./admin.controller.js";

export const adminRouter = Router();

const idParamsSchema = z.object({ id: uuidSchema });

// Enforce authentication and ADMIN RBAC once at the router level
adminRouter.use(requireAuth, requireRole(UserRole.ADMIN));

// Overview & Audit Logs
adminRouter.get("/overview", getOverview);
adminRouter.get(
  "/audit-logs",
  validateRequest({ query: adminAuditLogQuerySchema }),
  getAuditLogs,
);

// Listing Moderation
adminRouter.get(
  "/listings",
  validateRequest({ query: adminListingQuerySchema }),
  getListingsForAdmin,
);
adminRouter.post(
  "/listings/bulk-status",
  validateRequest({ body: adminBulkListingStatusSchema }),
  bulkUpdateListingModerationStatus,
);
adminRouter.get(
  "/listings/:id",
  validateRequest({ params: idParamsSchema }),
  getListingDetailForAdmin,
);
adminRouter.patch(
  "/listings/:id/status",
  validateRequest({
    params: idParamsSchema,
    body: adminUpdateListingStatusSchema,
  }),
  updateListingModerationStatus,
);
adminRouter.patch(
  "/listings/:id/featured",
  validateRequest({
    params: idParamsSchema,
    body: adminToggleFeaturedSchema,
  }),
  updateListingFeatured,
);
adminRouter.delete(
  "/listings/:id",
  validateRequest({ params: idParamsSchema }),
  removeListingByAdmin,
);

// Dealer Verification
adminRouter.get(
  "/dealers",
  validateRequest({ query: adminDealerQuerySchema }),
  getDealersForAdmin,
);
adminRouter.patch(
  "/dealers/:id/verify",
  validateRequest({
    params: idParamsSchema,
    body: adminVerifyDealerSchema.optional().default({}),
  }),
  verifyDealer,
);
adminRouter.patch(
  "/dealers/:id/reject",
  validateRequest({
    params: idParamsSchema,
    body: adminRejectDealerSchema,
  }),
  rejectDealer,
);

// Catalog Management (Brand -> Model -> Trim)
adminRouter.post(
  "/catalog/brands",
  validateRequest({ body: catalogBrandSchema }),
  createBrand,
);
adminRouter.patch(
  "/catalog/brands/:id",
  validateRequest({ params: idParamsSchema, body: catalogBrandSchema }),
  updateBrand,
);
adminRouter.delete(
  "/catalog/brands/:id",
  validateRequest({ params: idParamsSchema }),
  deleteBrand,
);

adminRouter.post(
  "/catalog/models",
  validateRequest({ body: catalogModelSchema }),
  createModel,
);
adminRouter.patch(
  "/catalog/models/:id",
  validateRequest({ params: idParamsSchema, body: updateCatalogModelSchema }),
  updateModel,
);
adminRouter.delete(
  "/catalog/models/:id",
  validateRequest({ params: idParamsSchema }),
  deleteModel,
);

adminRouter.post(
  "/catalog/trims",
  validateRequest({ body: catalogTrimSchema }),
  createTrim,
);
adminRouter.patch(
  "/catalog/trims/:id",
  validateRequest({ params: idParamsSchema, body: updateCatalogTrimSchema }),
  updateTrim,
);
adminRouter.delete(
  "/catalog/trims/:id",
  validateRequest({ params: idParamsSchema }),
  deleteTrim,
);

// External Vehicle Catalog Import
adminRouter.get("/catalog/external/providers", getExternalProviders);
adminRouter.get(
  "/catalog/external/brands",
  validateRequest({ query: externalCatalogBrandsQuerySchema }),
  getExternalBrands,
);
adminRouter.get(
  "/catalog/external/models",
  validateRequest({ query: externalCatalogModelsQuerySchema }),
  getExternalModels,
);
adminRouter.get(
  "/catalog/external/trims",
  validateRequest({ query: externalCatalogTrimsQuerySchema }),
  getExternalTrims,
);
adminRouter.post(
  "/catalog/external/import/brands",
  validateRequest({ body: importCatalogBrandsSchema }),
  importExternalBrands,
);
adminRouter.post(
  "/catalog/external/import/models",
  validateRequest({ body: importCatalogModelsSchema }),
  importExternalModels,
);
adminRouter.post(
  "/catalog/external/import/trims",
  validateRequest({ body: importCatalogTrimsSchema }),
  importExternalTrims,
);

// Users & Payments
adminRouter.get(
  "/users",
  validateRequest({ query: adminUserQuerySchema }),
  getUsersForAdmin,
);
adminRouter.patch(
  "/users/:id/status",
  validateRequest({
    params: idParamsSchema,
    body: adminUpdateUserStatusSchema.optional().default({}),
  }),
  updateUserStatus,
);
adminRouter.patch(
  "/users/:id/role",
  validateRequest({
    params: idParamsSchema,
    body: adminUpdateUserRoleSchema,
  }),
  updateUserRole,
);
adminRouter.get(
  "/payments",
  validateRequest({ query: adminPaymentQuerySchema }),
  getPaymentsForAdmin,
);
