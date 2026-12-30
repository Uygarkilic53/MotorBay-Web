import type { RequestHandler } from "express";
import type {
  ApiResponse,
  BoostCheckoutInput,
  CancelBoostCheckoutInput,
  CheckoutSessionDto,
  PaymentDto,
  PublishCheckoutInput,
  PublishCheckoutResponseDto,
  SubscriptionSummaryDto,
  VerifyCheckoutSessionInput,
  VerifyCheckoutSessionResponseDto,
} from "@repo/shared";
import { AppError } from "../../middlewares/error-handler.js";
import {
  cancelMySubscription,
  cancelPendingBoostPayment,
  createBoostCheckout,
  createDealerSubscriptionCheckout,
  createIndividualSubscriptionCheckout,
  createPublishCheckout,
  getMySubscriptionSummary,
  listMyPayments,
  processStripeWebhook,
  resumeMySubscription,
  verifyCheckoutSession,
} from "./payments.service.js";

export const publishCheckout: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }

    const input = req.body as PublishCheckoutInput;
    const result = await createPublishCheckout(
      req.user.id,
      req.user.role,
      input,
    );

    const response: ApiResponse<PublishCheckoutResponseDto> = {
      success: true,
      data: result,
    };

    res.status(result.freeSubmission ? 200 : 201).json(response);
  } catch (error) {
    next(error);
  }
};

export const boostCheckout: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }

    const input = req.body as BoostCheckoutInput;
    const session = await createBoostCheckout(
      req.user.id,
      req.user.role,
      input,
    );

    const response: ApiResponse<CheckoutSessionDto> = {
      success: true,
      data: session,
    };

    res.status(201).json(response);
  } catch (error) {
    next(error);
  }
};

export const verifySession: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }

    const { sessionId } = req.body as VerifyCheckoutSessionInput;
    const result = await verifyCheckoutSession(
      req.user.id,
      req.user.role,
      sessionId,
    );

    const response: ApiResponse<VerifyCheckoutSessionResponseDto> = {
      success: true,
      data: result,
    };

    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const cancelBoost: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }

    const { listingId } = req.body as CancelBoostCheckoutInput;
    const result = await cancelPendingBoostPayment(
      req.user.id,
      req.user.role,
      listingId,
    );

    const response: ApiResponse<{ updatedCount: number }> = {
      success: true,
      data: result,
    };

    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const dealerSubscriptionCheckout: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    if (!req.user) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }

    const session = await createDealerSubscriptionCheckout(req.user.id);
    const response: ApiResponse<CheckoutSessionDto> = {
      success: true,
      data: session,
    };

    res.status(201).json(response);
  } catch (error) {
    next(error);
  }
};

export const individualSubscriptionCheckout: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    if (!req.user) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }

    const session = await createIndividualSubscriptionCheckout(req.user.id);
    const response: ApiResponse<CheckoutSessionDto> = {
      success: true,
      data: session,
    };

    res.status(201).json(response);
  } catch (error) {
    next(error);
  }
};

export const getMySubscription: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }

    const subscription = await getMySubscriptionSummary(req.user.id);
    const response: ApiResponse<{ subscription: SubscriptionSummaryDto }> = {
      success: true,
      data: { subscription },
    };

    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const cancelSubscription: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }

    const subscription = await cancelMySubscription(req.user.id);
    const response: ApiResponse<{ subscription: SubscriptionSummaryDto }> = {
      success: true,
      data: { subscription },
    };

    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const resumeSubscription: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }

    const subscription = await resumeMySubscription(req.user.id);
    const response: ApiResponse<{ subscription: SubscriptionSummaryDto }> = {
      success: true,
      data: { subscription },
    };

    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const getMyPayments: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }

    const items = await listMyPayments(req.user.id);
    const response: ApiResponse<{ items: PaymentDto[] }> = {
      success: true,
      data: { items },
    };

    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const handleStripeWebhook: RequestHandler = async (req, res, next) => {
  try {
    const rawBody = Buffer.isBuffer(req.body)
      ? req.body
      : Buffer.from(
          typeof req.body === "string" ? req.body : JSON.stringify(req.body),
        );
    const signatureHeader = req.headers["stripe-signature"];
    const signature = Array.isArray(signatureHeader)
      ? signatureHeader[0]
      : signatureHeader;

    const result = await processStripeWebhook(rawBody, signature);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};
