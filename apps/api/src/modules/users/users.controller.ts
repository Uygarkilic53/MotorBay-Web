import type { RequestHandler } from "express";
import type {
  ApiResponse,
  AuthUserDto,
  UpdateProfileInput,
} from "@repo/shared";
import { AppError } from "../../middlewares/error-handler.js";
import { updateCurrentUserProfile } from "./users.service.js";

export const updateMe: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }

    const user = await updateCurrentUserProfile(
      req.user.id,
      req.body as UpdateProfileInput,
    );

    const response: ApiResponse<{ user: AuthUserDto }> = {
      success: true,
      data: { user },
    };

    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};
