import type { RequestHandler } from "express";
import type {
  ApiResponse,
  DealerProfileDto,
  PublicDealerDto,
  ResubmitDealerApplicationInput,
  ResubmitDealerApplicationResponseDto,
  UpdateDealerProfileInput,
  UpgradeToDealerInput,
  UpgradeToDealerResponseDto,
} from "@repo/shared";
import { uploadDealerLogoBuffer } from "../../config/cloudinary.js";
import { AppError } from "../../middlewares/error-handler.js";
import { setAuthCookies } from "../auth/auth.utils.js";
import {
  listPublicDealers,
  resubmitDealerApplication,
  updateCurrentDealerProfile,
  upgradeIndividualToDealer,
} from "./dealers.service.js";

export const getDealers: RequestHandler = async (_req, res, next) => {
  try {
    const dealers = await listPublicDealers();
    const response: ApiResponse<{ dealers: PublicDealerDto[] }> = {
      success: true,
      data: { dealers },
    };

    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const updateMyDealerProfile: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }

    const dealerProfile = await updateCurrentDealerProfile(
      req.user.id,
      req.body as UpdateDealerProfileInput,
    );

    const response: ApiResponse<{ dealerProfile: DealerProfileDto }> = {
      success: true,
      data: { dealerProfile },
    };

    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const upgradeToDealer: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }

    const result = await upgradeIndividualToDealer(
      req.user.id,
      req.body as UpgradeToDealerInput,
    );

    setAuthCookies(res, result.tokens.accessToken, result.tokens.refreshToken);

    const response: ApiResponse<UpgradeToDealerResponseDto> = {
      success: true,
      data: result,
    };

    res.status(201).json(response);
  } catch (error) {
    next(error);
  }
};

export const resubmitApplication: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }

    const result = await resubmitDealerApplication(
      req.user.id,
      req.body as ResubmitDealerApplicationInput,
    );

    const response: ApiResponse<ResubmitDealerApplicationResponseDto> = {
      success: true,
      data: result,
    };

    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const uploadDealerLogo: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }

    if (!req.file) {
      throw new AppError(
        "Please select a logo image file to upload",
        400,
        "NO_IMAGE_UPLOADED",
      );
    }

    const uploaded = await uploadDealerLogoBuffer(req.file.buffer);

    const response: ApiResponse<{ logoUrl: string; publicId: string }> = {
      success: true,
      data: {
        logoUrl: uploaded.secureUrl,
        publicId: uploaded.publicId,
      },
    };

    res.status(201).json(response);
  } catch (error) {
    next(error);
  }
};
