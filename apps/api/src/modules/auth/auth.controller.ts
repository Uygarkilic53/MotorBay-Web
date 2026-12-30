import type { Request, RequestHandler } from "express";
import type {
  ApiResponse,
  AuthSessionResponse,
  AuthUserDto,
  LoginInput,
  RefreshTokenInput,
  RegisterInput,
} from "@repo/shared";
import { AppError } from "../../middlewares/error-handler.js";
import {
  getCurrentUser,
  loginUser,
  logoutSession,
  refreshSession,
  registerUser,
} from "./auth.service.js";
import {
  clearAuthCookies,
  REFRESH_TOKEN_COOKIE,
  setAuthCookies,
} from "./auth.utils.js";

function extractRefreshToken(req: Request): string | undefined {
  const bodyToken = (req.body as RefreshTokenInput | undefined)?.refreshToken;
  if (typeof bodyToken === "string" && bodyToken.trim().length > 0) {
    return bodyToken.trim();
  }

  const cookieToken = req.cookies?.[REFRESH_TOKEN_COOKIE];
  if (typeof cookieToken === "string" && cookieToken.trim().length > 0) {
    return cookieToken.trim();
  }

  return undefined;
}

export const register: RequestHandler = async (req, res, next) => {
  try {
    const session = await registerUser(req.body as RegisterInput);
    setAuthCookies(res, session.tokens.accessToken, session.tokens.refreshToken);

    const response: ApiResponse<AuthSessionResponse> = {
      success: true,
      data: session,
    };

    res.status(201).json(response);
  } catch (error) {
    next(error);
  }
};

export const login: RequestHandler = async (req, res, next) => {
  try {
    const session = await loginUser(req.body as LoginInput);
    setAuthCookies(res, session.tokens.accessToken, session.tokens.refreshToken);

    const response: ApiResponse<AuthSessionResponse> = {
      success: true,
      data: session,
    };

    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const refresh: RequestHandler = async (req, res, next) => {
  try {
    const refreshToken = extractRefreshToken(req);
    const session = await refreshSession(refreshToken);
    setAuthCookies(res, session.tokens.accessToken, session.tokens.refreshToken);

    const response: ApiResponse<AuthSessionResponse> = {
      success: true,
      data: session,
    };

    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const logout: RequestHandler = async (req, res, next) => {
  try {
    const refreshToken = extractRefreshToken(req);
    await logoutSession(refreshToken);
    clearAuthCookies(res);

    const response: ApiResponse<{ message: string }> = {
      success: true,
      data: { message: "Logged out successfully" },
    };

    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const me: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }

    const user = await getCurrentUser(req.user.id);
    const response: ApiResponse<{ user: AuthUserDto }> = {
      success: true,
      data: { user },
    };

    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};
