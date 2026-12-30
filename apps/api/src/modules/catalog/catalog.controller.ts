import type { RequestHandler } from "express";
import type {
  ApiResponse,
  BrandDto,
  ExternalBrandCandidateDto,
  ExternalCatalogBrandsQueryInput,
  ExternalCatalogProvidersResponseDto,
  ExternalModelCandidateDto,
  ExternalTrimCandidateDto,
  ModelDto,
  ResolveCatalogSelectionInput,
  ResolveCatalogSelectionResponseDto,
  TrimDto,
  UserExternalCatalogModelsQueryInput,
  UserExternalCatalogTrimsQueryInput,
} from "@repo/shared";
import {
  getUserExternalCatalogProviders,
  listBrands,
  listModelsByBrand,
  listTrimsByModel,
  previewUserExternalCatalogBrands,
  previewUserExternalCatalogModels,
  previewUserExternalCatalogTrims,
  resolveCatalogSelection,
} from "./catalog.service.js";

export const getBrands: RequestHandler = async (_req, res, next) => {
  try {
    const brands = await listBrands();
    const response: ApiResponse<{ brands: BrandDto[] }> = {
      success: true,
      data: { brands },
    };
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const getBrandModels: RequestHandler = async (req, res, next) => {
  try {
    const { brandId } = req.params as { brandId: string };
    const models = await listModelsByBrand(brandId);
    const response: ApiResponse<{ models: ModelDto[] }> = {
      success: true,
      data: { models },
    };
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const getModelTrims: RequestHandler = async (req, res, next) => {
  try {
    const { modelId } = req.params as { modelId: string };
    const trims = await listTrimsByModel(modelId);
    const response: ApiResponse<{ trims: TrimDto[] }> = {
      success: true,
      data: { trims },
    };
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const getExternalCatalogProviders: RequestHandler = (_req, res) => {
  const data = getUserExternalCatalogProviders();
  const response: ApiResponse<ExternalCatalogProvidersResponseDto> = {
    success: true,
    data,
  };
  res.status(200).json(response);
};

export const getExternalCatalogBrands: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const data = await previewUserExternalCatalogBrands(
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

export const getExternalCatalogModels: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const data = await previewUserExternalCatalogModels(
      req.query as unknown as UserExternalCatalogModelsQueryInput,
    );
    const response: ApiResponse<{
      provider: string;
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

export const getExternalCatalogTrims: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const data = await previewUserExternalCatalogTrims(
      req.query as unknown as UserExternalCatalogTrimsQueryInput,
    );
    const response: ApiResponse<{
      provider: string;
      supportsTrims: boolean;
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

export const resolveCatalog: RequestHandler = async (req, res, next) => {
  try {
    const data = await resolveCatalogSelection(
      req.body as ResolveCatalogSelectionInput,
    );
    const response: ApiResponse<ResolveCatalogSelectionResponseDto> = {
      success: true,
      data,
    };
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};
