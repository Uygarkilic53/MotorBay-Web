import type { RequestHandler } from "express";
import type {
  ApiResponse,
  NotificationDto,
  NotificationQueryInput,
  NotificationSseEvent,
  PaginatedNotificationsResponse,
} from "@repo/shared";
import { AppError } from "../../middlewares/error-handler.js";
import {
  subscribeUserNotifications,
  unsubscribeUserNotifications,
} from "./notifications.pubsub.js";
import {
  clearReadNotifications,
  deleteNotification,
  getNotificationById,
  getUnreadNotificationCount,
  listUserNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "./notifications.service.js";

const SSE_HEARTBEAT_MS = 25_000;

function requireUserId(userId: string | undefined): string {
  if (!userId) {
    throw new AppError("Authentication required", 401, "UNAUTHORIZED");
  }
  return userId;
}

export const getMyNotifications: RequestHandler = async (req, res, next) => {
  try {
    const userId = requireUserId(req.user?.id);
    const data = await listUserNotifications(
      userId,
      req.query as unknown as NotificationQueryInput,
    );
    const response: ApiResponse<PaginatedNotificationsResponse> = {
      success: true,
      data,
    };
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const getMyUnreadCount: RequestHandler = async (req, res, next) => {
  try {
    const userId = requireUserId(req.user?.id);
    const unreadCount = await getUnreadNotificationCount(userId);
    const response: ApiResponse<{ unreadCount: number }> = {
      success: true,
      data: { unreadCount },
    };
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const streamMyNotifications: RequestHandler = async (req, res, next) => {
  try {
    const userId = requireUserId(req.user?.id);
    const unreadCount = await getUnreadNotificationCount(userId);

    res.status(200);
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders();

    const sendEvent = (event: NotificationSseEvent) => {
      if (res.writableEnded) {
        return;
      }
      res.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
    };

    sendEvent({ type: "connected", unreadCount });

    const listener = (event: NotificationSseEvent) => {
      sendEvent(event);
    };

    await subscribeUserNotifications(userId, listener);

    const heartbeatTimer = setInterval(() => {
      if (!res.writableEnded) {
        res.write(": heartbeat\n\n");
      }
    }, SSE_HEARTBEAT_MS);

    let closed = false;
    const cleanup = () => {
      if (closed) {
        return;
      }
      closed = true;
      clearInterval(heartbeatTimer);
      void unsubscribeUserNotifications(userId, listener);
    };

    req.on("close", cleanup);
    res.on("close", cleanup);
  } catch (error) {
    next(error);
  }
};

export const getOneNotification: RequestHandler = async (req, res, next) => {
  try {
    const userId = requireUserId(req.user?.id);
    const { id } = req.params as { id: string };
    const notification = await getNotificationById(userId, id);
    const response: ApiResponse<{ notification: NotificationDto }> = {
      success: true,
      data: { notification },
    };
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const markOneRead: RequestHandler = async (req, res, next) => {
  try {
    const userId = requireUserId(req.user?.id);
    const { id } = req.params as { id: string };
    const notification = await markNotificationRead(userId, id);
    const response: ApiResponse<{ notification: NotificationDto }> = {
      success: true,
      data: { notification },
    };
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const markAllRead: RequestHandler = async (req, res, next) => {
  try {
    const userId = requireUserId(req.user?.id);
    const updatedCount = await markAllNotificationsRead(userId);
    const response: ApiResponse<{ updatedCount: number }> = {
      success: true,
      data: { updatedCount },
    };
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const removeNotification: RequestHandler = async (req, res, next) => {
  try {
    const userId = requireUserId(req.user?.id);
    const { id } = req.params as { id: string };
    await deleteNotification(userId, id);
    const response: ApiResponse<{ message: string }> = {
      success: true,
      data: { message: "Notification deleted successfully" },
    };
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export const clearRead: RequestHandler = async (req, res, next) => {
  try {
    const userId = requireUserId(req.user?.id);
    const deletedCount = await clearReadNotifications(userId);
    const response: ApiResponse<{ deletedCount: number }> = {
      success: true,
      data: { deletedCount },
    };
    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};
