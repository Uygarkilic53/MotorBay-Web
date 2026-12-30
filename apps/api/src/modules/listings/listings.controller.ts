import type { RequestHandler } from "express";
import type {
  ApiResponse,
  CancelSubmissionResponseDto,
  CreateListingInput,
  ListingDto,
  ListingFilterInput,
  ListingImageDto,
  PaginatedListingsResponse,
  UpdateListingInput,
} from "@repo/shared";
import { AppError } from "../../middlewares/error-handler.js";
import {
  cancelListingSubmission,
  createListing,
  deleteListing,
  deleteListingImage,
  getListingBySlug,
  getSimilarListingsBySlug,
  listMyListings,
  searchListings,
  updateListing,
  uploadListingImages,
} from "./listings.service.js";

export const getListings: RequestHandler = async (req, res, next) => {
  try {
    const result = await searchListings(
      req.query as unknown as ListingFilterInput,
    );
    const response: ApiResponse<PaginatedListingsResponse> = {
      success: true,
      data: result,
    };
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const getSimilarListings: RequestHandler = async (req, res, next) => {
  try {
    const { slug } = req.params as { slug: string };
    const limit = Number((req.query as { limit?: number }).limit ?? 4);
    const items = await getSimilarListingsBySlug(slug, limit);
    const response: ApiResponse<{ items: ListingDto[] }> = {
      success: true,
      data: { items },
    };
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const getListingDetail: RequestHandler = async (req, res, next) => {
  try {
    const { slug } = req.params as { slug: string };
    const listing = await getListingBySlug(
      slug,
      req.user ? { id: req.user.id, role: req.user.role } : undefined,
      req.ip,
    );
    const response: ApiResponse<{ listing: ListingDto }> = {
      success: true,
      data: { listing },
    };
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const getMyListings: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }

    const items = await listMyListings(req.user.id);
    const response: ApiResponse<{ items: ListingDto[] }> = {
      success: true,
      data: { items },
    };
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const createNewListing: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }

    const listing = await createListing(
      req.user.id,
      req.user.role,
      req.body as CreateListingInput,
    );
    const response: ApiResponse<{ listing: ListingDto }> = {
      success: true,
      data: { listing },
    };
    res.status(201).json(response);
  } catch (error) {
    next(error);
  }
};

export const updateExistingListing: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }

    const { id } = req.params as { id: string };
    const listing = await updateListing(
      id,
      { id: req.user.id, role: req.user.role },
      req.body as UpdateListingInput,
    );
    const response: ApiResponse<{ listing: ListingDto }> = {
      success: true,
      data: { listing },
    };
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const cancelPendingListingSubmission: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    if (!req.user) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }

    const { id } = req.params as { id: string };
    const result = await cancelListingSubmission(id, {
      id: req.user.id,
      role: req.user.role,
    });
    const response: ApiResponse<CancelSubmissionResponseDto> = {
      success: true,
      data: result,
    };
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const deleteExistingListing: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }

    const { id } = req.params as { id: string };
    await deleteListing(id, { id: req.user.id, role: req.user.role });
    const response: ApiResponse<{ message: string }> = {
      success: true,
      data: { message: "Listing deleted successfully" },
    };
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const uploadImagesForListing: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    if (!req.user) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }

    const { id } = req.params as { id: string };
    const files = Array.isArray(req.files) ? req.files : [];
    const images = await uploadListingImages(id, req.user.id, files);
    const response: ApiResponse<{ images: ListingImageDto[] }> = {
      success: true,
      data: { images },
    };
    res.status(201).json(response);
  } catch (error) {
    next(error);
  }
};

export const removeListingImage: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }

    const { id, imageId } = req.params as { id: string; imageId: string };
    await deleteListingImage(id, imageId, req.user.id);
    const response: ApiResponse<{ message: string }> = {
      success: true,
      data: { message: "Image removed successfully" },
    };
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};
