import { Router } from "express";
import {
  externalCatalogBrandsQuerySchema,
  resolveCatalogSelectionSchema,
  userExternalCatalogModelsQuerySchema,
  userExternalCatalogTrimsQuerySchema,
  uuidSchema,
} from "@repo/shared";
import { z } from "zod";
import { requireAuth, validateRequest } from "../../middlewares/index.js";
import {
  getBrandModels,
  getBrands,
  getExternalCatalogBrands,
  getExternalCatalogModels,
  getExternalCatalogProviders,
  getExternalCatalogTrims,
  getModelTrims,
  resolveCatalog,
} from "./catalog.controller.js";

export const catalogRouter = Router();

const brandParamsSchema = z.object({ brandId: uuidSchema });
const modelParamsSchema = z.object({ modelId: uuidSchema });

catalogRouter.get("/brands", getBrands);

catalogRouter.get(
  "/brands/:brandId/models",
  validateRequest({ params: brandParamsSchema }),
  getBrandModels,
);

catalogRouter.get(
  "/models/:modelId/trims",
  validateRequest({ params: modelParamsSchema }),
  getModelTrims,
);

// Authenticated external catalog browsing & on-demand resolution for sellers
catalogRouter.get(
  "/external/providers",
  requireAuth,
  getExternalCatalogProviders,
);

catalogRouter.get(
  "/external/brands",
  requireAuth,
  validateRequest({ query: externalCatalogBrandsQuerySchema }),
  getExternalCatalogBrands,
);

catalogRouter.get(
  "/external/models",
  requireAuth,
  validateRequest({ query: userExternalCatalogModelsQuerySchema }),
  getExternalCatalogModels,
);

catalogRouter.get(
  "/external/trims",
  requireAuth,
  validateRequest({ query: userExternalCatalogTrimsQuerySchema }),
  getExternalCatalogTrims,
);

catalogRouter.post(
  "/resolve",
  requireAuth,
  validateRequest({ body: resolveCatalogSelectionSchema }),
  resolveCatalog,
);
