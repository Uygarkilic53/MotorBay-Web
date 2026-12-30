import { NotificationType } from "@repo/shared";

const protectedSecurity = [{ bearerAuth: [] }, { cookieAuth: [] }];

function okSchema(dataSchema: Record<string, unknown>) {
  return {
    type: "object",
    required: ["success", "data"],
    properties: {
      success: { type: "boolean", enum: [true], example: true },
      data: dataSchema,
    },
  };
}

const uuidPathParam = {
  name: "id",
  in: "path",
  required: true,
  schema: { type: "string", format: "uuid" },
};

export const notificationsTags = [
  {
    name: "Notifications",
    description:
      "Authenticated user notifications (listing lifecycle, moderation alerts, and real-time SSE stream)",
  },
];

export const notificationsSchemas = {
  NotificationType: {
    type: "string",
    enum: Object.values(NotificationType),
    example: NotificationType.LISTING_REJECTED,
  },
  NotificationDto: {
    type: "object",
    required: [
      "id",
      "type",
      "title",
      "message",
      "actionUrl",
      "metadata",
      "isRead",
      "readAt",
      "createdAt",
    ],
    properties: {
      id: { type: "string", format: "uuid" },
      type: { $ref: "#/components/schemas/NotificationType" },
      title: { type: "string", example: "Listing needs changes" },
      message: {
        type: "string",
        example:
          'Your listing "2023 BMW 320i" was returned to draft. Moderator note: Photos must clearly show the odometer.',
      },
      actionUrl: {
        type: "string",
        nullable: true,
        example: "/dashboard?tab=listings&edit=00000000-0000-0000-0000-000000000000",
      },
      metadata: {
        type: "object",
        nullable: true,
        additionalProperties: true,
      },
      isRead: { type: "boolean", example: false },
      readAt: { type: "string", format: "date-time", nullable: true },
      createdAt: { type: "string", format: "date-time" },
    },
  },
};

export const notificationsPaths = {
  "/api/notifications": {
    get: {
      tags: ["Notifications"],
      summary: "List authenticated user's notifications with unread count",
      security: protectedSecurity,
      parameters: [
        {
          name: "unreadOnly",
          in: "query",
          schema: { type: "boolean" },
        },
        {
          name: "page",
          in: "query",
          schema: { type: "integer", minimum: 1, default: 1 },
        },
        {
          name: "limit",
          in: "query",
          schema: { type: "integer", minimum: 1, maximum: 50, default: 20 },
        },
      ],
      responses: {
        "200": {
          description: "Paginated notifications response",
          content: {
            "application/json": {
              schema: okSchema({
                type: "object",
                required: ["items", "pagination", "unreadCount"],
                properties: {
                  items: {
                    type: "array",
                    items: { $ref: "#/components/schemas/NotificationDto" },
                  },
                  pagination: {
                    type: "object",
                    properties: {
                      total: { type: "integer" },
                      page: { type: "integer" },
                      limit: { type: "integer" },
                      totalPages: { type: "integer" },
                    },
                  },
                  unreadCount: { type: "integer", example: 3 },
                },
              }),
            },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
      },
    },
  },
  "/api/notifications/unread-count": {
    get: {
      tags: ["Notifications"],
      summary: "Get unread notification count for authenticated user",
      security: protectedSecurity,
      responses: {
        "200": {
          description: "Unread notification count",
          content: {
            "application/json": {
              schema: okSchema({
                type: "object",
                required: ["unreadCount"],
                properties: {
                  unreadCount: { type: "integer", example: 2 },
                },
              }),
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
      },
    },
  },
  "/api/notifications/stream": {
    get: {
      tags: ["Notifications"],
      summary: "Subscribe to real-time notification updates via Server-Sent Events (SSE)",
      description:
        "Streams `connected`, `notification`, `read`, `read_all`, `deleted`, and `cleared_read` events backed by Redis Pub/Sub. Heartbeat comments are sent every 25 seconds.",
      security: protectedSecurity,
      responses: {
        "200": {
          description: "Open SSE event stream",
          content: {
            "text/event-stream": {
              schema: { type: "string" },
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
      },
    },
  },
  "/api/notifications/read-all": {
    patch: {
      tags: ["Notifications"],
      summary: "Mark all unread notifications as read",
      security: protectedSecurity,
      responses: {
        "200": {
          description: "All unread notifications marked as read",
          content: {
            "application/json": {
              schema: okSchema({
                type: "object",
                required: ["updatedCount"],
                properties: {
                  updatedCount: { type: "integer", example: 4 },
                },
              }),
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
      },
    },
  },
  "/api/notifications/read": {
    delete: {
      tags: ["Notifications"],
      summary: "Clear all already-read notifications for authenticated user",
      security: protectedSecurity,
      responses: {
        "200": {
          description: "Read notifications cleared",
          content: {
            "application/json": {
              schema: okSchema({
                type: "object",
                required: ["deletedCount"],
                properties: {
                  deletedCount: { type: "integer", example: 6 },
                },
              }),
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
      },
    },
  },
  "/api/notifications/{id}/read": {
    patch: {
      tags: ["Notifications"],
      summary: "Mark a single notification as read",
      security: protectedSecurity,
      parameters: [uuidPathParam],
      responses: {
        "200": {
          description: "Notification marked as read",
          content: {
            "application/json": {
              schema: okSchema({
                type: "object",
                required: ["notification"],
                properties: {
                  notification: {
                    $ref: "#/components/schemas/NotificationDto",
                  },
                },
              }),
            },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "404": { $ref: "#/components/responses/NotFoundError" },
      },
    },
  },
  "/api/notifications/{id}": {
    get: {
      tags: ["Notifications"],
      summary: "Get a single notification owned by the authenticated user",
      security: protectedSecurity,
      parameters: [uuidPathParam],
      responses: {
        "200": {
          description: "Notification detail",
          content: {
            "application/json": {
              schema: okSchema({
                type: "object",
                required: ["notification"],
                properties: {
                  notification: {
                    $ref: "#/components/schemas/NotificationDto",
                  },
                },
              }),
            },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "404": { $ref: "#/components/responses/NotFoundError" },
      },
    },
    delete: {
      tags: ["Notifications"],
      summary: "Delete a single notification owned by the authenticated user",
      security: protectedSecurity,
      parameters: [uuidPathParam],
      responses: {
        "200": { description: "Notification deleted" },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "404": { $ref: "#/components/responses/NotFoundError" },
      },
    },
  },
};
