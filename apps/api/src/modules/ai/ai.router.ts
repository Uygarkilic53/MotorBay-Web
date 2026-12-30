import { Router } from "express";
import { aiChatSchema } from "@repo/shared";
import { requireAuth, validateRequest } from "../../middlewares/index.js";
import { handleAiChat, handleGetAiQuota } from "./ai.controller.js";
import { aiTieredRateLimiter } from "./ai.rate-limit.js";

export const aiRouter = Router();

aiRouter.get("/quota", requireAuth, handleGetAiQuota);

aiRouter.post(
  "/chat",
  requireAuth,
  aiTieredRateLimiter,
  validateRequest({ body: aiChatSchema }),
  handleAiChat,
);
