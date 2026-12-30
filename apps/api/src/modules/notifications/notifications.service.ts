import type {
  Notification as PrismaNotification,
  NotificationType as PrismaNotificationType,
  Prisma,
} from "@prisma/client";
import type {
  NotificationDto,
  NotificationQueryInput,
  NotificationType,
  PaginatedNotificationsResponse,
} from "@repo/shared";
import { prisma } from "../../config/prisma.js";
import { AppError } from "../../middlewares/error-handler.js";
import { publishNotificationEvent } from "./notifications.pubsub.js";

export interface CreateNotificationInput {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  actionUrl?: string | null;
  metadata?: Prisma.InputJsonObject | null;
}

export function toNotificationDto(row: PrismaNotification): NotificationDto {
  const metadata =
    row.metadata &&
    typeof row.metadata === "object" &&
    !Array.isArray(row.metadata)
      ? (row.metadata as Record<string, unknown>)
      : null;

  return {
    id: row.id,
    type: row.type as NotificationType,
    title: row.title,
    message: row.message,
    actionUrl: row.actionUrl ?? null,
    metadata,
    isRead: row.isRead,
    readAt: row.readAt ? row.readAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function createNotificationInTx(
  tx: Prisma.TransactionClient,
  input: CreateNotificationInput,
): Promise<NotificationDto> {
  const row = await tx.notification.create({
    data: {
      userId: input.userId,
      type: input.type as PrismaNotificationType,
      title: input.title,
      message: input.message,
      actionUrl: input.actionUrl ?? null,
      ...(input.metadata ? { metadata: input.metadata } : {}),
    },
  });

  return toNotificationDto(row);
}

export async function publishCreatedNotification(
  userId: string,
  notification: NotificationDto,
): Promise<void> {
  await publishNotificationEvent(userId, {
    type: "notification",
    notification,
  });
}

export async function listUserNotifications(
  userId: string,
  query: NotificationQueryInput,
): Promise<PaginatedNotificationsResponse> {
  const where: Prisma.NotificationWhereInput = { userId };
  if (query.unreadOnly) {
    where.isRead = false;
  }

  const page = query.page;
  const limit = query.limit;
  const skip = (page - 1) * limit;

  const [rows, total, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where,
      orderBy: [{ createdAt: "desc" }],
      skip,
      take: limit,
    }),
    prisma.notification.count({ where }),
    prisma.notification.count({ where: { userId, isRead: false } }),
  ]);

  return {
    items: rows.map(toNotificationDto),
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
    unreadCount,
  };
}

export async function getUnreadNotificationCount(
  userId: string,
): Promise<number> {
  return prisma.notification.count({
    where: { userId, isRead: false },
  });
}

export async function getNotificationById(
  userId: string,
  notificationId: string,
): Promise<NotificationDto> {
  const row = await prisma.notification.findFirst({
    where: { id: notificationId, userId },
  });

  if (!row) {
    throw new AppError("Notification not found", 404, "NOTIFICATION_NOT_FOUND");
  }

  return toNotificationDto(row);
}

export async function markNotificationRead(
  userId: string,
  notificationId: string,
): Promise<NotificationDto> {
  const existing = await prisma.notification.findFirst({
    where: { id: notificationId, userId },
  });

  if (!existing) {
    throw new AppError("Notification not found", 404, "NOTIFICATION_NOT_FOUND");
  }

  if (existing.isRead) {
    return toNotificationDto(existing);
  }

  const readAt = new Date();
  const updated = await prisma.notification.update({
    where: { id: notificationId },
    data: { isRead: true, readAt },
  });

  await publishNotificationEvent(userId, {
    type: "read",
    notificationId,
    readAt: readAt.toISOString(),
  });

  return toNotificationDto(updated);
}

export async function markAllNotificationsRead(
  userId: string,
): Promise<number> {
  const readAt = new Date();
  const result = await prisma.notification.updateMany({
    where: { userId, isRead: false },
    data: { isRead: true, readAt },
  });

  if (result.count > 0) {
    await publishNotificationEvent(userId, {
      type: "read_all",
      readAt: readAt.toISOString(),
    });
  }

  return result.count;
}

export async function deleteNotification(
  userId: string,
  notificationId: string,
): Promise<void> {
  const existing = await prisma.notification.findFirst({
    where: { id: notificationId, userId },
    select: { id: true },
  });

  if (!existing) {
    throw new AppError("Notification not found", 404, "NOTIFICATION_NOT_FOUND");
  }

  await prisma.notification.delete({
    where: { id: notificationId },
  });

  await publishNotificationEvent(userId, {
    type: "deleted",
    notificationId,
  });
}

export async function clearReadNotifications(userId: string): Promise<number> {
  const result = await prisma.notification.deleteMany({
    where: { userId, isRead: true },
  });

  if (result.count > 0) {
    await publishNotificationEvent(userId, {
      type: "cleared_read",
    });
  }

  return result.count;
}
