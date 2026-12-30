import { Router } from "express";
import {
  createListingSchema,
  listingFilterSchema,
  updateListingSchema,
  uuidSchema,
} from "@repo/shared";
import { z } from "zod";
import {
  optionalAuth,
  requireAuth,
  validateRequest,
} from "../../middlewares/index.js";
import {
  cancelPendingListingSubmission,
  createNewListing,
  deleteExistingListing,
  getListingDetail,
  getListings,
  getMyListings,
  getSimilarListings,
  removeListingImage,
  uploadImagesForListing,
  updateExistingListing,
} from "./listings.controller.js";
import { listingImagesUpload } from "./listings.upload.js";

export const listingsRouter = Router();

const idParamsSchema = z.object({ id: uuidSchema });
const imageParamsSchema = z.object({ id: uuidSchema, imageId: uuidSchema });
const slugParamsSchema = z.object({ slug: z.string().trim().min(1).max(160) });
const similarQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(8).default(4),
});

listingsRouter.get(
  "/",
  validateRequest({ query: listingFilterSchema }),
  getListings,
);

listingsRouter.get("/my/all", requireAuth, getMyListings);

listingsRouter.post(
  "/",
  requireAuth,
  validateRequest({ body: createListingSchema }),
  createNewListing,
);

listingsRouter.post(
  "/:id/images",
  requireAuth,
  validateRequest({ params: idParamsSchema }),
  listingImagesUpload,
  uploadImagesForListing,
);

listingsRouter.delete(
  "/:id/images/:imageId",
  requireAuth,
  validateRequest({ params: imageParamsSchema }),
  removeListingImage,
);

listingsRouter.patch(
  "/:id",
  requireAuth,
  validateRequest({ params: idParamsSchema, body: updateListingSchema }),
  updateExistingListing,
);

listingsRouter.post(
  "/:id/cancel-submission",
  requireAuth,
  validateRequest({ params: idParamsSchema }),
  cancelPendingListingSubmission,
);

listingsRouter.delete(
  "/:id",
  requireAuth,
  validateRequest({ params: idParamsSchema }),
  deleteExistingListing,
);

listingsRouter.get(
  "/:slug/similar",
  validateRequest({ params: slugParamsSchema, query: similarQuerySchema }),
  getSimilarListings,
);

listingsRouter.get(
  "/:slug",
  optionalAuth,
  validateRequest({ params: slugParamsSchema }),
  getListingDetail,
);
