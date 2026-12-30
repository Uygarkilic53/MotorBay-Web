import {
  ListingStatus,
  PaymentStatus,
  PaymentType,
  UserRole,
} from "@repo/shared";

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

function conflictResponse(description: string, message: string) {
  return {
    description,
    content: {
      "application/json": {
        schema: { $ref: "#/components/schemas/ApiErrorResponse" },
        example: {
          success: false,
          error: {
            code: "CONFLICT",
            message,
          },
        },
      },
    },
  };
}

const paginationSchema = {
  type: "object",
  required: ["total", "page", "limit", "totalPages"],
  properties: {
    total: { type: "integer", example: 42 },
    page: { type: "integer", example: 1 },
    limit: { type: "integer", example: 20 },
    totalPages: { type: "integer", example: 3 },
  },
};

const uuidPathParam = {
  name: "id",
  in: "path",
  required: true,
  schema: { type: "string", format: "uuid" },
};

const pageQueryParam = {
  name: "page",
  in: "query",
  schema: { type: "integer", minimum: 1, default: 1 },
};

const limitQueryParam = {
  name: "limit",
  in: "query",
  schema: { type: "integer", minimum: 1, maximum: 100, default: 20 },
};

export const adminSchemas = {
  AdminAuditLogDto: {
    type: "object",
    required: [
      "id",
      "adminId",
      "admin",
      "action",
      "targetType",
      "targetId",
      "metadata",
      "createdAt",
    ],
    properties: {
      id: { type: "string", format: "uuid" },
      adminId: { type: "string", format: "uuid" },
      admin: {
        type: "object",
        required: ["id", "fullName", "email"],
        properties: {
          id: { type: "string", format: "uuid" },
          fullName: { type: "string", example: "MotorBay Admin" },
          email: { type: "string", format: "email" },
        },
      },
      action: { type: "string", example: "LISTING_APPROVED" },
      targetType: {
        type: "string",
        enum: ["LISTING", "DEALER", "USER", "BRAND", "MODEL", "TRIM"],
      },
      targetId: { type: "string" },
      metadata: { type: "object", nullable: true, additionalProperties: true },
      createdAt: { type: "string", format: "date-time" },
    },
  },
  AdminOverviewDto: {
    type: "object",
    required: [
      "pendingListings",
      "publishedListings",
      "pendingDealers",
      "verifiedDealers",
      "totalUsers",
      "succeededRevenueTRY",
      "recentAuditLogs",
    ],
    properties: {
      pendingListings: { type: "integer", example: 4 },
      publishedListings: { type: "integer", example: 10 },
      pendingDealers: { type: "integer", example: 1 },
      verifiedDealers: { type: "integer", example: 2 },
      totalUsers: { type: "integer", example: 5 },
      succeededRevenueTRY: { type: "number", example: 12980 },
      recentAuditLogs: {
        type: "array",
        items: { $ref: "#/components/schemas/AdminAuditLogDto" },
      },
    },
  },
  AdminUpdateListingStatusInput: {
    type: "object",
    required: ["status"],
    properties: {
      status: {
        type: "string",
        enum: [ListingStatus.PUBLISHED, ListingStatus.DRAFT],
      },
      rejectionReason: {
        type: "string",
        maxLength: 1000,
        description: "Required when rejecting a listing to DRAFT.",
        example: "Photos are blurry and odometer is not visible.",
      },
    },
  },
  AdminBulkListingStatusInput: {
    type: "object",
    required: ["listingIds", "status"],
    properties: {
      listingIds: {
        type: "array",
        minItems: 1,
        maxItems: 25,
        items: { type: "string", format: "uuid" },
      },
      status: {
        type: "string",
        enum: [ListingStatus.PUBLISHED, ListingStatus.DRAFT],
      },
      rejectionReason: {
        type: "string",
        maxLength: 1000,
        description: "Required when bulk rejecting listings to DRAFT.",
      },
    },
  },
  AdminToggleFeaturedInput: {
    type: "object",
    required: ["isFeatured"],
    properties: {
      isFeatured: { type: "boolean", example: true },
      featuredUntil: {
        type: "string",
        format: "date-time",
        nullable: true,
        description: "Defaults to +7 days when enabling without a date.",
      },
    },
  },
  AdminVerifyDealerInput: {
    type: "object",
    properties: {
      isVerified: { type: "boolean", example: true },
      reason: { type: "string", maxLength: 1000 },
    },
  },
  AdminRejectDealerInput: {
    type: "object",
    required: ["rejectionReason"],
    properties: {
      rejectionReason: {
        type: "string",
        minLength: 1,
        maxLength: 1000,
        example: "Tax number does not match the registered company name.",
      },
    },
  },
  AdminUpdateUserStatusInput: {
    type: "object",
    properties: {
      isActive: { type: "boolean", example: false },
    },
  },
  AdminUpdateUserRoleInput: {
    type: "object",
    required: ["role"],
    properties: {
      role: {
        type: "string",
        enum: Object.values(UserRole),
        example: UserRole.ADMIN,
      },
    },
  },
  CatalogBrandInput: {
    type: "object",
    required: ["name"],
    properties: {
      name: { type: "string", minLength: 1, maxLength: 80, example: "Audi" },
    },
  },
  CatalogModelInput: {
    type: "object",
    required: ["brandId", "name"],
    properties: {
      brandId: { type: "string", format: "uuid" },
      name: { type: "string", minLength: 1, maxLength: 80, example: "A4" },
    },
  },
  UpdateCatalogModelInput: {
    type: "object",
    required: ["name"],
    properties: {
      brandId: { type: "string", format: "uuid" },
      name: { type: "string", minLength: 1, maxLength: 80, example: "A4 Avant" },
    },
  },
  CatalogTrimInput: {
    type: "object",
    required: ["modelId", "name"],
    properties: {
      modelId: { type: "string", format: "uuid" },
      name: {
        type: "string",
        minLength: 1,
        maxLength: 100,
        example: "40 TDI Quattro S Line",
      },
    },
  },
  UpdateCatalogTrimInput: {
    type: "object",
    required: ["name"],
    properties: {
      modelId: { type: "string", format: "uuid" },
      name: {
        type: "string",
        minLength: 1,
        maxLength: 100,
        example: "45 TFSI Quattro S Line",
      },
    },
  },
};

export const adminPaths = {
  "/api/admin/overview": {
    get: {
      tags: ["Admin"],
      summary: "Get admin dashboard KPIs and recent audit activity (ADMIN only)",
      security: protectedSecurity,
      responses: {
        "200": {
          description: "Overview KPI counts and 10 most recent audit log entries",
          content: {
            "application/json": {
              schema: okSchema({ $ref: "#/components/schemas/AdminOverviewDto" }),
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
      },
    },
  },
  "/api/admin/audit-logs": {
    get: {
      tags: ["Admin"],
      summary: "List paginated admin audit logs (ADMIN only)",
      security: protectedSecurity,
      parameters: [
        {
          name: "targetType",
          in: "query",
          schema: {
            type: "string",
            enum: ["LISTING", "DEALER", "USER", "BRAND", "MODEL", "TRIM"],
          },
        },
        { name: "action", in: "query", schema: { type: "string" } },
        pageQueryParam,
        limitQueryParam,
      ],
      responses: {
        "200": {
          description: "Paginated audit logs",
          content: {
            "application/json": {
              schema: okSchema({
                type: "object",
                properties: {
                  items: {
                    type: "array",
                    items: { $ref: "#/components/schemas/AdminAuditLogDto" },
                  },
                  pagination: paginationSchema,
                },
              }),
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
      },
    },
  },
  "/api/admin/listings": {
    get: {
      tags: ["Admin"],
      summary: "List paginated listings for moderation (ADMIN only)",
      security: protectedSecurity,
      parameters: [
        {
          name: "status",
          in: "query",
          schema: { type: "string", enum: Object.values(ListingStatus) },
        },
        { name: "search", in: "query", schema: { type: "string" } },
        pageQueryParam,
        limitQueryParam,
      ],
      responses: {
        "200": {
          description: "Paginated listing summaries",
          content: {
            "application/json": {
              schema: okSchema({
                type: "object",
                properties: {
                  items: { type: "array", items: { type: "object" } },
                  pagination: paginationSchema,
                },
              }),
            },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
      },
    },
  },
  "/api/admin/listings/{id}": {
    get: {
      tags: ["Admin"],
      summary: "Get full listing details for admin preview drawer (ADMIN only)",
      security: protectedSecurity,
      parameters: [uuidPathParam],
      responses: {
        "200": { description: "Full listing payload including seller & dealer details" },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": { $ref: "#/components/responses/NotFoundError" },
      },
    },
    delete: {
      tags: ["Admin"],
      summary: "Delete listing and clean up Cloudinary images (ADMIN only)",
      security: protectedSecurity,
      parameters: [uuidPathParam],
      responses: {
        "200": { description: "Listing deleted and audit log recorded" },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": { $ref: "#/components/responses/NotFoundError" },
      },
    },
  },
  "/api/admin/listings/{id}/status": {
    patch: {
      tags: ["Admin"],
      summary: "Approve (PUBLISHED) or reject (DRAFT with reason) a listing (ADMIN only)",
      security: protectedSecurity,
      parameters: [uuidPathParam],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/AdminUpdateListingStatusInput" },
          },
        },
      },
      responses: {
        "200": { description: "Listing moderation status updated" },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": { $ref: "#/components/responses/NotFoundError" },
      },
    },
  },
  "/api/admin/listings/{id}/featured": {
    patch: {
      tags: ["Admin"],
      summary: "Toggle listing featured status and expiry (ADMIN only)",
      security: protectedSecurity,
      parameters: [uuidPathParam],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/AdminToggleFeaturedInput" },
          },
        },
      },
      responses: {
        "200": { description: "Listing featured status updated" },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": { $ref: "#/components/responses/NotFoundError" },
      },
    },
  },
  "/api/admin/dealers": {
    get: {
      tags: ["Admin"],
      summary: "List paginated dealer profiles for verification (ADMIN only)",
      security: protectedSecurity,
      parameters: [
        {
          name: "verified",
          in: "query",
          schema: {
            type: "string",
            enum: ["all", "pending", "verified", "rejected"],
            default: "all",
          },
        },
        { name: "search", in: "query", schema: { type: "string" } },
        pageQueryParam,
        limitQueryParam,
      ],
      responses: {
        "200": { description: "Paginated dealer profiles with listing counts" },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
      },
    },
  },
  "/api/admin/dealers/{id}/verify": {
    patch: {
      tags: ["Admin"],
      summary: "Verify or unverify a dealership (ADMIN only)",
      security: protectedSecurity,
      parameters: [uuidPathParam],
      requestBody: {
        required: false,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/AdminVerifyDealerInput" },
          },
        },
      },
      responses: {
        "200": { description: "Dealer verification status updated" },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": { $ref: "#/components/responses/NotFoundError" },
      },
    },
  },
  "/api/admin/dealers/{id}/reject": {
    patch: {
      tags: ["Admin"],
      summary: "Reject a pending dealership application with feedback (ADMIN only)",
      security: protectedSecurity,
      parameters: [uuidPathParam],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/AdminRejectDealerInput" },
          },
        },
      },
      responses: {
        "200": { description: "Dealer application rejected and user notified" },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": { $ref: "#/components/responses/NotFoundError" },
      },
    },
  },
  "/api/admin/catalog/brands": {
    post: {
      tags: ["Admin"],
      summary: "Create a catalog brand and invalidate Redis cache (ADMIN only)",
      security: protectedSecurity,
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/CatalogBrandInput" },
          },
        },
      },
      responses: {
        "201": { description: "Brand created" },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "409": conflictResponse("Duplicate brand name or slug", "A brand with this name already exists"),
      },
    },
  },
  "/api/admin/catalog/brands/{id}": {
    patch: {
      tags: ["Admin"],
      summary: "Rename a catalog brand and invalidate Redis cache (ADMIN only)",
      security: protectedSecurity,
      parameters: [uuidPathParam],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/CatalogBrandInput" },
          },
        },
      },
      responses: {
        "200": { description: "Brand updated" },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": { $ref: "#/components/responses/NotFoundError" },
        "409": conflictResponse("Duplicate brand name or slug", "Another brand with this name already exists"),
      },
    },
    delete: {
      tags: ["Admin"],
      summary: "Delete an unused catalog brand and invalidate Redis cache (ADMIN only)",
      security: protectedSecurity,
      parameters: [uuidPathParam],
      responses: {
        "200": { description: "Brand deleted" },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": { $ref: "#/components/responses/NotFoundError" },
        "409": conflictResponse(
          "Brand is referenced by models or listings",
          "Cannot delete brand while listings or models reference it",
        ),
      },
    },
  },
  "/api/admin/catalog/models": {
    post: {
      tags: ["Admin"],
      summary: "Create a catalog model and invalidate Redis cache (ADMIN only)",
      security: protectedSecurity,
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/CatalogModelInput" },
          },
        },
      },
      responses: {
        "201": { description: "Model created" },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": { $ref: "#/components/responses/NotFoundError" },
        "409": conflictResponse("Duplicate model name or slug", "Model already exists for this brand"),
      },
    },
  },
  "/api/admin/catalog/models/{id}": {
    patch: {
      tags: ["Admin"],
      summary: "Update a catalog model and invalidate Redis cache (ADMIN only)",
      security: protectedSecurity,
      parameters: [uuidPathParam],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/UpdateCatalogModelInput" },
          },
        },
      },
      responses: {
        "200": { description: "Model updated" },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": { $ref: "#/components/responses/NotFoundError" },
        "409": conflictResponse("Duplicate model name or slug", "Another model with this name exists"),
      },
    },
    delete: {
      tags: ["Admin"],
      summary: "Delete an unused catalog model and invalidate Redis cache (ADMIN only)",
      security: protectedSecurity,
      parameters: [uuidPathParam],
      responses: {
        "200": { description: "Model deleted" },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": { $ref: "#/components/responses/NotFoundError" },
        "409": conflictResponse(
          "Model is referenced by trims or listings",
          "Cannot delete model while listings or trims reference it",
        ),
      },
    },
  },
  "/api/admin/catalog/trims": {
    post: {
      tags: ["Admin"],
      summary: "Create a catalog trim and invalidate Redis cache (ADMIN only)",
      security: protectedSecurity,
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/CatalogTrimInput" },
          },
        },
      },
      responses: {
        "201": { description: "Trim created" },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": { $ref: "#/components/responses/NotFoundError" },
        "409": conflictResponse("Duplicate trim name or slug", "Trim already exists for this model"),
      },
    },
  },
  "/api/admin/catalog/trims/{id}": {
    patch: {
      tags: ["Admin"],
      summary: "Update a catalog trim and invalidate Redis cache (ADMIN only)",
      security: protectedSecurity,
      parameters: [uuidPathParam],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/UpdateCatalogTrimInput" },
          },
        },
      },
      responses: {
        "200": { description: "Trim updated" },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": { $ref: "#/components/responses/NotFoundError" },
        "409": conflictResponse("Duplicate trim name or slug", "Another trim with this name exists"),
      },
    },
    delete: {
      tags: ["Admin"],
      summary: "Delete an unused catalog trim and invalidate Redis cache (ADMIN only)",
      security: protectedSecurity,
      parameters: [uuidPathParam],
      responses: {
        "200": { description: "Trim deleted" },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": { $ref: "#/components/responses/NotFoundError" },
        "409": conflictResponse(
          "Trim is referenced by listings",
          "Cannot delete trim while listings reference it",
        ),
      },
    },
  },
  "/api/admin/listings/bulk-status": {
    post: {
      tags: ["Admin"],
      summary: "Bulk approve or reject up to 25 listings (partial-success safe, ADMIN only)",
      description:
        "Processes each listing independently, recording an AdminAuditLog entry and sending a real-time SSE Notification to each seller for every succeeded listing.",
      security: protectedSecurity,
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/AdminBulkListingStatusInput" },
          },
        },
      },
      responses: {
        "200": {
          description: "Bulk moderation summary with succeeded and failed entries",
          content: {
            "application/json": {
              schema: okSchema({
                type: "object",
                required: ["succeeded", "failed"],
                properties: {
                  succeeded: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        id: { type: "string", format: "uuid" },
                        title: { type: "string" },
                        status: {
                          type: "string",
                          enum: [ListingStatus.PUBLISHED, ListingStatus.DRAFT],
                        },
                      },
                    },
                  },
                  failed: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        id: { type: "string", format: "uuid" },
                        code: { type: "string" },
                        message: { type: "string" },
                      },
                    },
                  },
                },
              }),
            },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
      },
    },
  },
  "/api/admin/catalog/external/providers": {
    get: {
      tags: ["Admin"],
      summary: "List external vehicle catalog API providers and capability flags (ADMIN only)",
      security: protectedSecurity,
      responses: {
        "200": { description: "External catalog providers metadata" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
      },
    },
  },
  "/api/admin/catalog/external/brands": {
    get: {
      tags: ["Admin"],
      summary: "Search external vehicle brands with duplicate detection (ADMIN only)",
      security: protectedSecurity,
      parameters: [
        { name: "provider", in: "query", schema: { type: "string", enum: ["nhtsa", "carapi"] } },
        { name: "search", in: "query", schema: { type: "string" } },
      ],
      responses: {
        "200": { description: "External brand candidates" },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "502": { description: "External provider unavailable" },
      },
    },
  },
  "/api/admin/catalog/external/models": {
    get: {
      tags: ["Admin"],
      summary: "Search external vehicle models for a catalog brand (ADMIN only)",
      security: protectedSecurity,
      parameters: [
        { name: "brandId", in: "query", required: true, schema: { type: "string", format: "uuid" } },
        { name: "provider", in: "query", schema: { type: "string", enum: ["nhtsa", "carapi"] } },
        { name: "search", in: "query", schema: { type: "string" } },
      ],
      responses: {
        "200": { description: "External model candidates" },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": { $ref: "#/components/responses/NotFoundError" },
        "502": { description: "External provider unavailable" },
      },
    },
  },
  "/api/admin/catalog/external/trims": {
    get: {
      tags: ["Admin"],
      summary: "Search external vehicle trims and spec hints for a catalog model (ADMIN only)",
      security: protectedSecurity,
      parameters: [
        { name: "modelId", in: "query", required: true, schema: { type: "string", format: "uuid" } },
        { name: "provider", in: "query", schema: { type: "string", enum: ["nhtsa", "carapi"] } },
        { name: "year", in: "query", schema: { type: "integer" } },
        { name: "search", in: "query", schema: { type: "string" } },
      ],
      responses: {
        "200": { description: "External trim candidates" },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": { $ref: "#/components/responses/NotFoundError" },
        "502": { description: "External provider unavailable" },
      },
    },
  },
  "/api/admin/catalog/external/import/brands": {
    post: {
      tags: ["Admin"],
      summary: "Import cherry-picked external brands into catalog (ADMIN only)",
      security: protectedSecurity,
      responses: {
        "201": { description: "Brands imported and Redis cache invalidated" },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
      },
    },
  },
  "/api/admin/catalog/external/import/models": {
    post: {
      tags: ["Admin"],
      summary: "Import cherry-picked external models into catalog (ADMIN only)",
      security: protectedSecurity,
      responses: {
        "201": { description: "Models imported and Redis cache invalidated" },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": { $ref: "#/components/responses/NotFoundError" },
      },
    },
  },
  "/api/admin/catalog/external/import/trims": {
    post: {
      tags: ["Admin"],
      summary: "Import cherry-picked external trims and spec defaults into catalog (ADMIN only)",
      security: protectedSecurity,
      responses: {
        "201": { description: "Trims imported and Redis cache invalidated" },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": { $ref: "#/components/responses/NotFoundError" },
      },
    },
  },
  "/api/admin/users": {
    get: {
      tags: ["Admin"],
      summary: "List paginated users without password hashes (ADMIN only)",
      security: protectedSecurity,
      parameters: [
        {
          name: "role",
          in: "query",
          schema: { type: "string", enum: Object.values(UserRole) },
        },
        { name: "isActive", in: "query", schema: { type: "boolean" } },
        { name: "search", in: "query", schema: { type: "string" } },
        pageQueryParam,
        limitQueryParam,
      ],
      responses: {
        "200": { description: "Paginated users list" },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
      },
    },
  },
  "/api/admin/users/{id}/status": {
    patch: {
      tags: ["Admin"],
      summary: "Suspend or reactivate a user and revoke Redis refresh tokens (ADMIN only)",
      security: protectedSecurity,
      parameters: [uuidPathParam],
      requestBody: {
        required: false,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/AdminUpdateUserStatusInput" },
          },
        },
      },
      responses: {
        "200": { description: "User active status updated" },
        "400": { description: "Validation error or attempting to suspend own admin account" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": { $ref: "#/components/responses/NotFoundError" },
      },
    },
  },
  "/api/admin/users/{id}/role": {
    patch: {
      tags: ["Admin"],
      summary: "Assign a user's role (INDIVIDUAL, DEALER, or ADMIN) (ADMIN only)",
      description:
        "Changes a user's role and records a `USER_ROLE_UPDATED` audit log. Prevents changing your own role, prevents demoting the last active administrator, and requires an existing `DealerProfile` before assigning `DEALER`. Demoting an `ADMIN` immediately revokes all Redis refresh tokens.",
      security: protectedSecurity,
      parameters: [uuidPathParam],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/AdminUpdateUserRoleInput" },
          },
        },
      },
      responses: {
        "200": { description: "User role updated" },
        "400": {
          description:
            "Validation error, self-role change, demoting last active admin, or missing dealer profile for DEALER role",
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": { $ref: "#/components/responses/NotFoundError" },
      },
    },
  },
  "/api/admin/payments": {
    get: {
      tags: ["Admin"],
      summary: "List read-only paginated Stripe payments ledger (ADMIN only)",
      security: protectedSecurity,
      parameters: [
        {
          name: "status",
          in: "query",
          schema: { type: "string", enum: Object.values(PaymentStatus) },
        },
        {
          name: "type",
          in: "query",
          schema: { type: "string", enum: Object.values(PaymentType) },
        },
        pageQueryParam,
        limitQueryParam,
      ],
      responses: {
        "200": {
          description: "Paginated Stripe payments ledger",
          content: {
            "application/json": {
              schema: okSchema({
                type: "object",
                properties: {
                  items: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        id: { type: "string", format: "uuid" },
                        userId: { type: "string", format: "uuid" },
                        listingId: { type: "string", format: "uuid", nullable: true },
                        stripePaymentIntentId: { type: "string" },
                        amount: { type: "number" },
                        currency: { type: "string" },
                        type: { type: "string", enum: Object.values(PaymentType) },
                        status: { type: "string", enum: Object.values(PaymentStatus) },
                        createdAt: { type: "string", format: "date-time" },
                        user: { type: "object" },
                        listing: { type: "object", nullable: true },
                      },
                    },
                  },
                  pagination: paginationSchema,
                },
              }),
            },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
      },
    },
  },
};
