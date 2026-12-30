import { Router } from "express";
import {
  boostCheckoutSchema,
  cancelBoostCheckoutSchema,
  publishCheckoutSchema,
  UserRole,
  verifyCheckoutSessionSchema,
} from "@repo/shared";
import {
  requireAuth,
  requireRole,
  validateRequest,
} from "../../middlewares/index.js";
import {
  boostCheckout,
  cancelBoost,
  cancelSubscription,
  dealerSubscriptionCheckout,
  getMyPayments,
  getMySubscription,
  individualSubscriptionCheckout,
  publishCheckout,
  resumeSubscription,
  verifySession,
} from "./payments.controller.js";

export const paymentsRouter = Router();

paymentsRouter.post(
  "/publish-checkout",
  requireAuth,
  validateRequest({ body: publishCheckoutSchema }),
  publishCheckout,
);

paymentsRouter.post(
  "/boost-checkout",
  requireAuth,
  validateRequest({ body: boostCheckoutSchema }),
  boostCheckout,
);

paymentsRouter.post(
  "/verify-session",
  requireAuth,
  validateRequest({ body: verifyCheckoutSessionSchema }),
  verifySession,
);

paymentsRouter.post(
  "/cancel-boost",
  requireAuth,
  validateRequest({ body: cancelBoostCheckoutSchema }),
  cancelBoost,
);

paymentsRouter.post(
  "/dealer-subscription",
  requireAuth,
  requireRole(UserRole.DEALER),
  dealerSubscriptionCheckout,
);

paymentsRouter.post(
  "/individual-subscription",
  requireAuth,
  requireRole(UserRole.INDIVIDUAL),
  individualSubscriptionCheckout,
);

paymentsRouter.get("/subscription", requireAuth, getMySubscription);

paymentsRouter.post("/subscription/cancel", requireAuth, cancelSubscription);

paymentsRouter.post("/subscription/resume", requireAuth, resumeSubscription);

paymentsRouter.get("/my", requireAuth, getMyPayments);
