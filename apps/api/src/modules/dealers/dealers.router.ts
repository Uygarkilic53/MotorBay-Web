import { Router } from "express";
import {
  resubmitDealerApplicationSchema,
  updateDealerProfileSchema,
  upgradeToDealerSchema,
  UserRole,
} from "@repo/shared";
import {
  requireAuth,
  requireRole,
  validateRequest,
} from "../../middlewares/index.js";
import {
  getDealers,
  resubmitApplication,
  updateMyDealerProfile,
  upgradeToDealer,
  uploadDealerLogo,
} from "./dealers.controller.js";
import { dealerLogoUpload } from "./dealers.upload.js";

export const dealersRouter = Router();

dealersRouter.get("/", getDealers);

dealersRouter.post(
  "/logo",
  requireAuth,
  dealerLogoUpload,
  uploadDealerLogo,
);

dealersRouter.post(
  "/upgrade",
  requireAuth,
  requireRole(UserRole.INDIVIDUAL),
  validateRequest({ body: upgradeToDealerSchema }),
  upgradeToDealer,
);

dealersRouter.patch(
  "/application",
  requireAuth,
  validateRequest({ body: resubmitDealerApplicationSchema }),
  resubmitApplication,
);

dealersRouter.patch(
  "/me",
  requireAuth,
  requireRole(UserRole.DEALER),
  validateRequest({ body: updateDealerProfileSchema }),
  updateMyDealerProfile,
);
