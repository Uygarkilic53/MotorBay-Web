import { Router } from "express";
import {
  loginSchema,
  refreshTokenSchema,
  registerSchema,
} from "@repo/shared";
import {
  authLoginRateLimiter,
  authRefreshRateLimiter,
  authRegisterRateLimiter,
  requireAuth,
  validateRequest,
} from "../../middlewares/index.js";
import { login, logout, me, refresh, register } from "./auth.controller.js";

export const authRouter = Router();

authRouter.post(
  "/register",
  authRegisterRateLimiter,
  validateRequest({ body: registerSchema }),
  register,
);

authRouter.post(
  "/login",
  authLoginRateLimiter,
  validateRequest({ body: loginSchema }),
  login,
);

authRouter.post(
  "/refresh",
  authRefreshRateLimiter,
  validateRequest({ body: refreshTokenSchema }),
  refresh,
);

authRouter.post(
  "/logout",
  validateRequest({ body: refreshTokenSchema }),
  logout,
);

authRouter.get("/me", requireAuth, me);
