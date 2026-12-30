import type { z } from "zod";
import type { NotificationType } from "../enums/index.js";
import type { notificationQuerySchema } from "../schemas/notifications.js";
import type { ListingsPaginationDto } from "./listings.js";

export type NotificationQueryInput = z.infer<typeof notificationQuerySchema>;

export interface NotificationDto {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  actionUrl: string | null;
  metadata: Record<string, unknown> | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface PaginatedNotificationsResponse {
  items: NotificationDto[];
  pagination: ListingsPaginationDto;
  unreadCount: number;
}

export type NotificationSseEvent =
  | { type: "connected"; unreadCount: number }
  | { type: "notification"; notification: NotificationDto }
  | { type: "read"; notificationId: string; readAt: string }
  | { type: "read_all"; readAt: string }
  | { type: "deleted"; notificationId: string }
  | { type: "cleared_read" };
