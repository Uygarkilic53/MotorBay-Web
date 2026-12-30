import type { RequestHandler } from "express";
import { getSystemHealth } from "../services/index.js";

export const getHealth: RequestHandler = async (_req, res, next) => {
  try {
    const payload = await getSystemHealth();
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
};
