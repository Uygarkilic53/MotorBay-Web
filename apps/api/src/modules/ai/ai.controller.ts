import type { RequestHandler } from "express";
import type {
  AiChatParsedInput,
  AiChatResponseDto,
  AiQuotaResponseDto,
  ApiResponse,
} from "@repo/shared";
import { AppError } from "../../middlewares/error-handler.js";
import { generateAiChatReply, getAiQuotaStatus } from "./ai.service.js";

export const handleGetAiQuota: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }

    const data = await getAiQuotaStatus({
      userId: req.user.id,
      userRole: req.user.role,
    });

    const response: ApiResponse<AiQuotaResponseDto> = {
      success: true,
      data,
    };

    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const handleAiChat: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }

    const input = req.body as AiChatParsedInput;
    const data = await generateAiChatReply({
      userId: req.user.id,
      userRole: req.user.role,
      input,
      quota: req.aiQuota,
    });

    const response: ApiResponse<AiChatResponseDto> = {
      success: true,
      data,
    };

    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};
