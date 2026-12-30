import { Router } from "express";
import { notificationQuerySchema, uuidSchema } from "@repo/shared";
import { z } from "zod";
import { requireAuth, validateRequest } from "../../middlewares/index.js";
import {
  clearRead,
  getMyNotifications,
  getMyUnreadCount,
  getOneNotification,
  markAllRead,
  markOneRead,
  removeNotification,
  streamMyNotifications,
} from "./notifications.controller.js";

export const notificationsRouter = Router();

const idParamsSchema = z.object({ id: uuidSchema });

notificationsRouter.use(requireAuth);

notificationsRouter.get(
  "/",
  validateRequest({ query: notificationQuerySchema }),
  getMyNotifications,
);
notificationsRouter.get("/unread-count", getMyUnreadCount);
notificationsRouter.get("/stream", streamMyNotifications);
notificationsRouter.patch("/read-all", markAllRead);
notificationsRouter.delete("/read", clearRead);
notificationsRouter.get(
  "/:id",
  validateRequest({ params: idParamsSchema }),
  getOneNotification,
);
notificationsRouter.patch(
  "/:id/read",
  validateRequest({ params: idParamsSchema }),
  markOneRead,
);
notificationsRouter.delete(
  "/:id",
  validateRequest({ params: idParamsSchema }),
  removeNotification,
);
