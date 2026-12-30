import { Router } from "express";
import { updateProfileSchema } from "@repo/shared";
import { requireAuth, validateRequest } from "../../middlewares/index.js";
import { updateMe } from "./users.controller.js";

export const usersRouter = Router();

usersRouter.patch(
  "/me",
  requireAuth,
  validateRequest({ body: updateProfileSchema }),
  updateMe,
);
