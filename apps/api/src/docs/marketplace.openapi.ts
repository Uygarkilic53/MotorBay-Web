import {
  BodyType,
  FuelType,
  ListingStatus,
  PaymentStatus,
  PaymentType,
  Transmission,
} from "@repo/shared";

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

export const marketplaceTags = [
  { name: "Catalog", description: "Brands, models, and trims (Redis-cached)" },
  {
    name: "Listings",
    description: "Vehicle listings CRUD, faceted search, and Cloudinary uploads",
  },
  {
    name: "Admin",
    description: "Listing moderation and dealership verification (ADMIN role)",
  },
  {
    name: "Payments",
    description: "Stripe Checkout sessions, billing history, and webhooks",
  },
  {
    name: "AI",
    description: "MotorBay AI assistant endpoint",
  },
];

export const marketplaceSchemas = {
  FuelType: { type: "string", enum: Object.values(FuelType) },
  Transmission: { type: "string", enum: Object.values(Transmission) },
  BodyType: { type: "string", enum: Object.values(BodyType) },
  ListingStatus: { type: "string", enum: Object.values(ListingStatus) },
  PaymentType: { type: "string", enum: Object.values(PaymentType) },
  PaymentStatus: { type: "string", enum: Object.values(PaymentStatus) },
  BrandDto: {
    type: "object",
    required: ["id", "name", "slug"],
    properties: {
      id: { type: "string", format: "uuid" },
      name: { type: "string", example: "BMW" },
      slug: { type: "string", example: "bmw" },
      logoUrl: {
        type: "string",
        format: "uri",
        nullable: true,
        example:
          "https://cdn.jsdelivr.net/gh/filippofilip95/car-logos-dataset@v2.9.0/logos/thumb/bmw.png",
      },
    },
  },
  ModelDto: {
    type: "object",
    required: ["id", "brandId", "name", "slug"],
    properties: {
      id: { type: "string", format: "uuid" },
      brandId: { type: "string", format: "uuid" },
      name: { type: "string", example: "3 Series" },
      slug: { type: "string", example: "3-series" },
    },
  },
  TrimDto: {
    type: "object",
    required: ["id", "modelId", "name", "slug"],
    properties: {
      id: { type: "string", format: "uuid" },
      modelId: { type: "string", format: "uuid" },
      name: { type: "string", example: "320i M Sport" },
      slug: { type: "string", example: "320i-m-sport" },
      defaultFuelType: { $ref: "#/components/schemas/FuelType", nullable: true },
      defaultTransmission: {
        $ref: "#/components/schemas/Transmission",
        nullable: true,
      },
      defaultBodyType: { $ref: "#/components/schemas/BodyType", nullable: true },
      yearFrom: { type: "integer", nullable: true, example: 2020 },
      yearTo: { type: "integer", nullable: true, example: 2020 },
    },
  },
  ListingImageDto: {
    type: "object",
    required: ["id", "listingId", "url", "displayOrder", "isCover"],
    properties: {
      id: { type: "string", format: "uuid" },
      listingId: { type: "string", format: "uuid" },
      url: { type: "string", format: "uri" },
      publicId: { type: "string", nullable: true },
      displayOrder: { type: "integer", example: 0 },
      isCover: { type: "boolean", example: true },
    },
  },
  DamageReport: {
    type: "object",
    properties: {
      tramerRecordTry: { type: "number", example: 0 },
      paintedParts: { type: "array", items: { type: "string" } },
      replacedParts: { type: "array", items: { type: "string" } },
      summary: { type: "string" },
      parts: {
        type: "object",
        additionalProperties: {
          type: "object",
          properties: {
            condition: {
              type: "string",
              enum: [
                "ORIGINAL",
                "LOCALLY_PAINTED",
                "PAINTED",
                "REPLACED",
                "FIXED",
                "DAMAGED",
              ],
            },
            comment: { type: "string" },
          },
        },
      },
    },
  },
  ListingDto: {
    type: "object",
    required: [
      "id",
      "sellerId",
      "brandId",
      "modelId",
      "title",
      "slug",
      "description",
      "price",
      "currency",
      "year",
      "mileage",
      "fuelType",
      "transmission",
      "bodyType",
      "color",
      "city",
      "district",
      "features",
      "damageReport",
      "status",
      "isFeatured",
      "viewsCount",
      "createdAt",
      "updatedAt",
      "brand",
      "model",
      "images",
      "seller",
    ],
    properties: {
      id: { type: "string", format: "uuid" },
      sellerId: { type: "string", format: "uuid" },
      brandId: { type: "string", format: "uuid" },
      modelId: { type: "string", format: "uuid" },
      trimId: { type: "string", format: "uuid", nullable: true },
      title: { type: "string" },
      slug: { type: "string" },
      description: { type: "string" },
      price: { type: "number", example: 2950000 },
      currency: { type: "string", example: "TRY" },
      year: { type: "integer", example: 2023 },
      mileage: { type: "integer", example: 24500 },
      fuelType: { $ref: "#/components/schemas/FuelType" },
      transmission: { $ref: "#/components/schemas/Transmission" },
      bodyType: { $ref: "#/components/schemas/BodyType" },
      color: { type: "string", example: "Brooklyn Grey" },
      city: { type: "string", example: "İstanbul" },
      district: { type: "string", example: "Beşiktaş" },
      features: { type: "object", additionalProperties: { type: "boolean" } },
      damageReport: { $ref: "#/components/schemas/DamageReport" },
      status: { $ref: "#/components/schemas/ListingStatus" },
      rejectionReason: { type: "string", nullable: true },
      publishedAt: { type: "string", format: "date-time", nullable: true },
      expiresAt: { type: "string", format: "date-time", nullable: true },
      pendingFeaturedBoost: { type: "boolean" },
      isFeatured: { type: "boolean" },
      featuredUntil: { type: "string", format: "date-time", nullable: true },
      viewsCount: { type: "integer" },
      createdAt: { type: "string", format: "date-time" },
      updatedAt: { type: "string", format: "date-time" },
      brand: { $ref: "#/components/schemas/BrandDto" },
      model: { $ref: "#/components/schemas/ModelDto" },
      trim: {
        allOf: [{ $ref: "#/components/schemas/TrimDto" }],
        nullable: true,
      },
      images: {
        type: "array",
        items: { $ref: "#/components/schemas/ListingImageDto" },
      },
      seller: { type: "object" },
    },
  },
  CreateListingInput: {
    type: "object",
    required: [
      "brandId",
      "modelId",
      "title",
      "description",
      "price",
      "year",
      "mileage",
      "fuelType",
      "transmission",
      "bodyType",
      "color",
      "city",
      "district",
    ],
    properties: {
      brandId: { type: "string", format: "uuid" },
      modelId: { type: "string", format: "uuid" },
      trimId: { type: "string", format: "uuid", nullable: true },
      title: { type: "string", minLength: 5, maxLength: 160 },
      description: { type: "string", minLength: 20, maxLength: 5000 },
      price: { type: "number", minimum: 1 },
      currency: { type: "string", default: "TRY" },
      year: { type: "integer", minimum: 1950 },
      mileage: { type: "integer", minimum: 0 },
      fuelType: { $ref: "#/components/schemas/FuelType" },
      transmission: { $ref: "#/components/schemas/Transmission" },
      bodyType: { $ref: "#/components/schemas/BodyType" },
      color: { type: "string" },
      city: { type: "string" },
      district: { type: "string" },
      features: { type: "object", additionalProperties: { type: "boolean" } },
      damageReport: { $ref: "#/components/schemas/DamageReport" },
      status: {
        type: "string",
        enum: [ListingStatus.DRAFT, ListingStatus.PENDING],
        default: ListingStatus.DRAFT,
      },
    },
  },
  UpdateListingInput: {
    type: "object",
    minProperties: 1,
    properties: {
      brandId: { type: "string", format: "uuid" },
      modelId: { type: "string", format: "uuid" },
      trimId: { type: "string", format: "uuid", nullable: true },
      title: { type: "string" },
      description: { type: "string" },
      price: { type: "number" },
      year: { type: "integer" },
      mileage: { type: "integer" },
      fuelType: { $ref: "#/components/schemas/FuelType" },
      transmission: { $ref: "#/components/schemas/Transmission" },
      bodyType: { $ref: "#/components/schemas/BodyType" },
      color: { type: "string" },
      city: { type: "string" },
      district: { type: "string" },
      features: { type: "object", additionalProperties: { type: "boolean" } },
      damageReport: { $ref: "#/components/schemas/DamageReport" },
      status: {
        type: "string",
        enum: [ListingStatus.DRAFT, ListingStatus.PENDING, ListingStatus.SOLD],
      },
    },
  },
  CheckoutSessionDto: {
    type: "object",
    required: ["sessionId", "url"],
    properties: {
      sessionId: { type: "string" },
      url: { type: "string", format: "uri" },
    },
  },
  PaymentDto: {
    type: "object",
    required: [
      "id",
      "userId",
      "stripePaymentIntentId",
      "amount",
      "currency",
      "type",
      "status",
      "createdAt",
    ],
    properties: {
      id: { type: "string", format: "uuid" },
      userId: { type: "string", format: "uuid" },
      listingId: { type: "string", format: "uuid", nullable: true },
      stripePaymentIntentId: { type: "string" },
      stripeRefundId: { type: "string", nullable: true },
      refundedAt: { type: "string", format: "date-time", nullable: true },
      amount: { type: "number" },
      currency: { type: "string" },
      type: { $ref: "#/components/schemas/PaymentType" },
      status: { $ref: "#/components/schemas/PaymentStatus" },
      createdAt: { type: "string", format: "date-time" },
      listingTitle: { type: "string", nullable: true },
    },
  },
};

const protectedSecurity = [{ bearerAuth: [] }, { cookieAuth: [] }];

export const marketplacePaths = {
  "/api/catalog/brands": {
    get: {
      tags: ["Catalog"],
      summary: "List all vehicle brands",
      responses: {
        "200": {
          description: "Brands list",
          content: {
            "application/json": {
              schema: okSchema({
                type: "object",
                properties: {
                  brands: {
                    type: "array",
                    items: { $ref: "#/components/schemas/BrandDto" },
                  },
                },
              }),
            },
          },
        },
      },
    },
  },
  "/api/catalog/brands/{brandId}/models": {
    get: {
      tags: ["Catalog"],
      summary: "List models for a brand",
      parameters: [
        {
          name: "brandId",
          in: "path",
          required: true,
          schema: { type: "string", format: "uuid" },
        },
      ],
      responses: {
        "200": {
          description: "Models list",
          content: {
            "application/json": {
              schema: okSchema({
                type: "object",
                properties: {
                  models: {
                    type: "array",
                    items: { $ref: "#/components/schemas/ModelDto" },
                  },
                },
              }),
            },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
        "404": { $ref: "#/components/responses/NotFoundError" },
      },
    },
  },
  "/api/catalog/models/{modelId}/trims": {
    get: {
      tags: ["Catalog"],
      summary: "List trims for a model",
      parameters: [
        {
          name: "modelId",
          in: "path",
          required: true,
          schema: { type: "string", format: "uuid" },
        },
      ],
      responses: {
        "200": {
          description: "Trims list",
          content: {
            "application/json": {
              schema: okSchema({
                type: "object",
                properties: {
                  trims: {
                    type: "array",
                    items: { $ref: "#/components/schemas/TrimDto" },
                  },
                },
              }),
            },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
        "404": { $ref: "#/components/responses/NotFoundError" },
      },
    },
  },
  "/api/catalog/external/providers": {
    get: {
      tags: ["Catalog"],
      summary: "List configured external vehicle catalog providers (authenticated users)",
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      responses: {
        "200": { description: "Available catalog providers" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
      },
    },
  },
  "/api/catalog/external/brands": {
    get: {
      tags: ["Catalog"],
      summary: "Browse external vehicle brands with logos (authenticated users)",
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      parameters: [
        { name: "provider", in: "query", schema: { type: "string", enum: ["carapi", "nhtsa"] } },
        { name: "search", in: "query", schema: { type: "string" } },
      ],
      responses: {
        "200": { description: "External brand candidates" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
      },
    },
  },
  "/api/catalog/external/models": {
    get: {
      tags: ["Catalog"],
      summary: "Browse external vehicle models by brand ID or name (authenticated users)",
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      parameters: [
        { name: "brandId", in: "query", schema: { type: "string", format: "uuid" } },
        { name: "brandName", in: "query", schema: { type: "string" } },
        { name: "externalBrandId", in: "query", schema: { type: "string" } },
        { name: "provider", in: "query", schema: { type: "string", enum: ["carapi", "nhtsa"] } },
        { name: "search", in: "query", schema: { type: "string" } },
      ],
      responses: {
        "200": { description: "External model candidates" },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
      },
    },
  },
  "/api/catalog/external/trims": {
    get: {
      tags: ["Catalog"],
      summary: "Browse external vehicle trims by model ID or brand+model name (authenticated users)",
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      parameters: [
        { name: "modelId", in: "query", schema: { type: "string", format: "uuid" } },
        { name: "brandName", in: "query", schema: { type: "string" } },
        { name: "modelName", in: "query", schema: { type: "string" } },
        { name: "externalModelId", in: "query", schema: { type: "string" } },
        { name: "provider", in: "query", schema: { type: "string", enum: ["carapi", "nhtsa"] } },
        { name: "year", in: "query", schema: { type: "integer" } },
        { name: "search", in: "query", schema: { type: "string" } },
      ],
      responses: {
        "200": { description: "External trim candidates" },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
      },
    },
  },
  "/api/catalog/resolve": {
    post: {
      tags: ["Catalog"],
      summary: "Find or create a brand/model/trim selection on demand when saving a listing",
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["brand", "model"],
              properties: {
                provider: { type: "string", enum: ["carapi", "nhtsa"] },
                brand: {
                  type: "object",
                  required: ["name"],
                  properties: {
                    id: { type: "string", format: "uuid" },
                    name: { type: "string" },
                    externalId: { type: "string", nullable: true },
                    logoUrl: { type: "string", nullable: true },
                  },
                },
                model: {
                  type: "object",
                  required: ["name"],
                  properties: {
                    id: { type: "string", format: "uuid" },
                    name: { type: "string" },
                    externalId: { type: "string", nullable: true },
                  },
                },
                trim: {
                  type: "object",
                  nullable: true,
                  required: ["name"],
                  properties: {
                    id: { type: "string", format: "uuid" },
                    name: { type: "string" },
                    externalId: { type: "string", nullable: true },
                    defaultFuelType: { $ref: "#/components/schemas/FuelType", nullable: true },
                    defaultTransmission: { $ref: "#/components/schemas/Transmission", nullable: true },
                    defaultBodyType: { $ref: "#/components/schemas/BodyType", nullable: true },
                    yearFrom: { type: "integer", nullable: true },
                    yearTo: { type: "integer", nullable: true },
                  },
                },
              },
            },
          },
        },
      },
      responses: {
        "200": {
          description: "Resolved catalog entities",
          content: {
            "application/json": {
              schema: okSchema({
                type: "object",
                properties: {
                  brand: { $ref: "#/components/schemas/BrandDto" },
                  model: { $ref: "#/components/schemas/ModelDto" },
                  trim: { $ref: "#/components/schemas/TrimDto", nullable: true },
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
  "/api/dealers": {
    get: {
      tags: ["Dealers"],
      summary: "List public dealerships",
      responses: {
        "200": {
          description: "Dealership directory",
          content: {
            "application/json": {
              schema: okSchema({
                type: "object",
                properties: {
                  dealers: { type: "array", items: { type: "object" } },
                },
              }),
            },
          },
        },
      },
    },
  },
  "/api/listings": {
    get: {
      tags: ["Listings"],
      summary: "Faceted vehicle listing search",
      description:
        "Searches active published listings with faceted filters. When `sort=featured` (default), actively boosted adverts are placed ahead of organic adverts using a composite score combining 15-minute deterministic rotation, boost freshness, and listing quality. On non-featured sorts (`price_asc`, `price_desc`, `newest`) for `page=1`, up to 3 filter-matching rotated featured adverts are returned in `spotlight` while keeping `items` strictly sorted.",
      parameters: [
        { name: "q", in: "query", schema: { type: "string" } },
        { name: "brandId", in: "query", schema: { type: "string", format: "uuid" } },
        { name: "modelId", in: "query", schema: { type: "string", format: "uuid" } },
        { name: "trimId", in: "query", schema: { type: "string", format: "uuid" } },
        { name: "minPrice", in: "query", schema: { type: "number" } },
        { name: "maxPrice", in: "query", schema: { type: "number" } },
        { name: "minYear", in: "query", schema: { type: "integer" } },
        { name: "maxYear", in: "query", schema: { type: "integer" } },
        { name: "maxMileage", in: "query", schema: { type: "integer" } },
        { name: "fuelType", in: "query", schema: { $ref: "#/components/schemas/FuelType" } },
        { name: "transmission", in: "query", schema: { $ref: "#/components/schemas/Transmission" } },
        { name: "bodyType", in: "query", schema: { $ref: "#/components/schemas/BodyType" } },
        { name: "city", in: "query", schema: { type: "string" } },
        { name: "dealerSlug", in: "query", schema: { type: "string" } },
        { name: "verifiedDealersOnly", in: "query", schema: { type: "boolean" } },
        {
          name: "sort",
          in: "query",
          schema: {
            type: "string",
            enum: ["featured", "price_asc", "price_desc", "newest"],
          },
        },
        { name: "page", in: "query", schema: { type: "integer", default: 1 } },
        { name: "limit", in: "query", schema: { type: "integer", default: 12 } },
      ],
      responses: {
        "200": {
          description: "Paginated published listings",
          content: {
            "application/json": {
              schema: okSchema({
                type: "object",
                properties: {
                  items: {
                    type: "array",
                    items: { $ref: "#/components/schemas/ListingDto" },
                  },
                  spotlight: {
                    type: "array",
                    description:
                      "Up to 3 filter-aware rotated featured adverts returned on page 1 when sorting by price_asc, price_desc, or newest.",
                    items: { $ref: "#/components/schemas/ListingDto" },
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
                },
              }),
            },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
      },
    },
    post: {
      tags: ["Listings"],
      summary: "Create a new vehicle listing",
      security: protectedSecurity,
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/CreateListingInput" },
          },
        },
      },
      responses: {
        "201": {
          description: "Listing created",
          content: {
            "application/json": {
              schema: okSchema({
                type: "object",
                properties: {
                  listing: { $ref: "#/components/schemas/ListingDto" },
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
  "/api/listings/my/all": {
    get: {
      tags: ["Listings"],
      summary: "Get all listings belonging to the authenticated user",
      security: protectedSecurity,
      responses: {
        "200": {
          description: "Owner listings across all statuses",
          content: {
            "application/json": {
              schema: okSchema({
                type: "object",
                properties: {
                  items: {
                    type: "array",
                    items: { $ref: "#/components/schemas/ListingDto" },
                  },
                },
              }),
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
      },
    },
  },
  "/api/listings/{slug}/similar": {
    get: {
      tags: ["Listings"],
      summary: "Get similar & featured vehicles for a listing detail page",
      description:
        "Returns active published vehicles matching the target listing's body type, brand/model, or price band (±35%), prioritizing actively boosted adverts.",
      parameters: [
        {
          name: "slug",
          in: "path",
          required: true,
          schema: { type: "string" },
        },
        {
          name: "limit",
          in: "query",
          schema: { type: "integer", minimum: 1, maximum: 8, default: 4 },
        },
      ],
      responses: {
        "200": {
          description: "Similar and featured vehicles",
          content: {
            "application/json": {
              schema: okSchema({
                type: "object",
                properties: {
                  items: {
                    type: "array",
                    items: { $ref: "#/components/schemas/ListingDto" },
                  },
                },
              }),
            },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
        "404": { $ref: "#/components/responses/NotFoundError" },
      },
    },
  },
  "/api/listings/{slug}": {
    get: {
      tags: ["Listings"],
      summary: "Get full listing details by slug",
      parameters: [
        {
          name: "slug",
          in: "path",
          required: true,
          schema: { type: "string" },
        },
      ],
      responses: {
        "200": {
          description: "Listing detail",
          content: {
            "application/json": {
              schema: okSchema({
                type: "object",
                properties: {
                  listing: { $ref: "#/components/schemas/ListingDto" },
                },
              }),
            },
          },
        },
        "404": { $ref: "#/components/responses/NotFoundError" },
        "410": {
          description: "Seller account is suspended; listing is unavailable",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ApiErrorResponse" },
              example: {
                success: false,
                error: {
                  code: "SELLER_SUSPENDED",
                  message:
                    "This listing is unavailable because the seller's account has been suspended.",
                },
              },
            },
          },
        },
      },
    },
  },
  "/api/listings/{id}": {
    patch: {
      tags: ["Listings"],
      summary: "Update a listing (owner or ADMIN)",
      security: protectedSecurity,
      parameters: [
        {
          name: "id",
          in: "path",
          required: true,
          schema: { type: "string", format: "uuid" },
        },
      ],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/UpdateListingInput" },
          },
        },
      },
      responses: {
        "200": {
          description: "Listing updated",
          content: {
            "application/json": {
              schema: okSchema({
                type: "object",
                properties: {
                  listing: { $ref: "#/components/schemas/ListingDto" },
                },
              }),
            },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": { $ref: "#/components/responses/NotFoundError" },
      },
    },
    delete: {
      tags: ["Listings"],
      summary: "Delete a listing (owner or ADMIN)",
      security: protectedSecurity,
      parameters: [
        {
          name: "id",
          in: "path",
          required: true,
          schema: { type: "string", format: "uuid" },
        },
      ],
      responses: {
        "200": { description: "Listing deleted" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": { $ref: "#/components/responses/NotFoundError" },
      },
    },
  },
  "/api/listings/{id}/images": {
    post: {
      tags: ["Listings"],
      summary: "Upload listing images to Cloudinary (owner only)",
      security: protectedSecurity,
      parameters: [
        {
          name: "id",
          in: "path",
          required: true,
          schema: { type: "string", format: "uuid" },
        },
      ],
      requestBody: {
        required: true,
        content: {
          "multipart/form-data": {
            schema: {
              type: "object",
              properties: {
                images: {
                  type: "array",
                  items: { type: "string", format: "binary" },
                },
              },
            },
          },
        },
      },
      responses: {
        "201": {
          description: "Images uploaded and linked",
          content: {
            "application/json": {
              schema: okSchema({
                type: "object",
                properties: {
                  images: {
                    type: "array",
                    items: { $ref: "#/components/schemas/ListingImageDto" },
                  },
                },
              }),
            },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": { $ref: "#/components/responses/NotFoundError" },
      },
    },
  },
  "/api/listings/{id}/images/{imageId}": {
    delete: {
      tags: ["Listings"],
      summary: "Remove an image from a listing (owner only)",
      security: protectedSecurity,
      parameters: [
        { name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } },
        { name: "imageId", in: "path", required: true, schema: { type: "string", format: "uuid" } },
      ],
      responses: {
        "200": { description: "Image removed" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": { $ref: "#/components/responses/NotFoundError" },
      },
    },
  },
  "/api/listings/{id}/cancel-submission": {
    post: {
      tags: ["Listings"],
      summary: "Cancel a pending listing submission, refunding paid fees automatically",
      security: protectedSecurity,
      parameters: [
        { name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } },
      ],
      responses: {
        "200": { description: "Listing returned to DRAFT and refunded if paid" },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": { $ref: "#/components/responses/NotFoundError" },
      },
    },
  },
  "/api/payments/publish-checkout": {
    post: {
      tags: ["Payments"],
      summary: "Create Stripe Checkout Session to publish or refresh a listing (₺200 TRY, free for active Dealer Pro) with optional ₺499 7-day Featured Boost",
      security: protectedSecurity,
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["listingId"],
              properties: {
                listingId: { type: "string", format: "uuid" },
                includeBoost: { type: "boolean", default: false },
                source: {
                  type: "string",
                  enum: ["wizard", "dashboard"],
                  default: "wizard",
                },
                mode: {
                  type: "string",
                  enum: ["publish", "refresh"],
                  default: "publish",
                },
              },
            },
          },
        },
      },
      responses: {
        "200": { description: "Free Dealer Pro submission moved directly to PENDING" },
        "201": { description: "Stripe Checkout Session created" },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": { $ref: "#/components/responses/NotFoundError" },
      },
    },
  },
  "/api/payments/boost-checkout": {
    post: {
      tags: ["Payments"],
      summary: "Create Stripe Checkout Session for a 7-day Listing Boost (499 TRY)",
      security: protectedSecurity,
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["listingId"],
              properties: {
                listingId: { type: "string", format: "uuid" },
                source: {
                  type: "string",
                  enum: ["wizard", "dashboard"],
                  default: "dashboard",
                },
                publishOnSuccess: { type: "boolean", default: false },
              },
            },
          },
        },
      },
      responses: {
        "201": {
          description: "Stripe Checkout Session created",
          content: {
            "application/json": {
              schema: okSchema({ $ref: "#/components/schemas/CheckoutSessionDto" }),
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": { $ref: "#/components/responses/NotFoundError" },
      },
    },
  },
  "/api/payments/verify-session": {
    post: {
      tags: ["Payments"],
      summary: "Verify a Stripe Checkout Session and fulfill boost/subscription idempotently",
      security: protectedSecurity,
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["sessionId"],
              properties: { sessionId: { type: "string" } },
            },
          },
        },
      },
      responses: {
        "200": { description: "Checkout session verification result" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": { $ref: "#/components/responses/NotFoundError" },
      },
    },
  },
  "/api/payments/cancel-boost": {
    post: {
      tags: ["Payments"],
      summary: "Mark pending boost payments for a listing as failed after cancellation",
      security: protectedSecurity,
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["listingId"],
              properties: { listingId: { type: "string", format: "uuid" } },
            },
          },
        },
      },
      responses: {
        "200": { description: "Pending boost payments marked failed" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
        "404": { $ref: "#/components/responses/NotFoundError" },
      },
    },
  },
  "/api/payments/dealer-subscription": {
    post: {
      tags: ["Payments"],
      summary: "Create Stripe Checkout Session for monthly Dealer Pro subscription (DEALER only)",
      security: protectedSecurity,
      responses: {
        "201": {
          description: "Stripe Checkout Session created",
          content: {
            "application/json": {
              schema: okSchema({ $ref: "#/components/schemas/CheckoutSessionDto" }),
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
      },
    },
  },
  "/api/payments/individual-subscription": {
    post: {
      tags: ["Payments"],
      summary: "Create Stripe Checkout Session for monthly Individual Pro subscription (₺399 TRY/month, INDIVIDUAL only)",
      security: protectedSecurity,
      responses: {
        "201": {
          description: "Stripe Checkout Session created",
          content: {
            "application/json": {
              schema: okSchema({ $ref: "#/components/schemas/CheckoutSessionDto" }),
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "403": { $ref: "#/components/responses/ForbiddenError" },
      },
    },
  },
  "/api/payments/subscription": {
    get: {
      tags: ["Payments"],
      summary: "Get authenticated user's current subscription status, renewal date, and free publish quota usage",
      security: protectedSecurity,
      responses: {
        "200": { description: "Subscription summary" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
      },
    },
  },
  "/api/payments/subscription/cancel": {
    post: {
      tags: ["Payments"],
      summary: "Turn off automatic monthly renewal in Stripe (keeps Pro perks through paid period)",
      security: protectedSecurity,
      responses: {
        "200": { description: "Subscription auto-renewal cancelled" },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
      },
    },
  },
  "/api/payments/subscription/resume": {
    post: {
      tags: ["Payments"],
      summary: "Re-enable automatic monthly renewal in Stripe before the current paid period ends",
      security: protectedSecurity,
      responses: {
        "200": { description: "Subscription auto-renewal resumed" },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
      },
    },
  },
  "/api/payments/my": {
    get: {
      tags: ["Payments"],
      summary: "Get authenticated user's payment history",
      security: protectedSecurity,
      responses: {
        "200": {
          description: "Payments list",
          content: {
            "application/json": {
              schema: okSchema({
                type: "object",
                properties: {
                  items: {
                    type: "array",
                    items: { $ref: "#/components/schemas/PaymentDto" },
                  },
                },
              }),
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
      },
    },
  },
  "/api/payments/webhook": {
    post: {
      tags: ["Payments"],
      summary: "Stripe webhook receiver (raw JSON body + Stripe-Signature)",
      responses: {
        "200": { description: "Webhook acknowledged" },
        "400": { description: "Invalid Stripe signature" },
      },
    },
  },
  "/api/ai/quota": {
    get: {
      tags: ["AI"],
      summary: "Get remaining MotorBay AI chat quota for the signed-in user",
      description:
        "Returns the authenticated user's AI tier (FREE, PRO, or ADMIN), per-minute and daily remaining allowances, and provider readiness without consuming quota.",
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      responses: {
        "200": {
          description: "Current AI quota status",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  data: {
                    type: "object",
                    properties: {
                      provider: { type: "string", example: "gemini" },
                      ready: { type: "boolean", example: true },
                      quota: {
                        type: "object",
                        properties: {
                          tier: { type: "string", enum: ["FREE", "PRO", "ADMIN"] },
                          minuteLimit: { type: "integer", example: 4 },
                          minuteRemaining: { type: "integer", example: 4 },
                          minuteResetSeconds: { type: "integer", example: 0 },
                          dailyLimit: { type: "integer", example: 20 },
                          dailyRemaining: { type: "integer", example: 20 },
                          dailyResetSeconds: { type: "integer", example: 0 },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
      },
    },
  },
  "/api/ai/chat": {
    post: {
      tags: ["AI"],
      summary: "Chat with MotorBay AI assistant (authenticated)",
      description:
        "Signed-in MotorBay Concierge & Car Buyer Advisor powered by Gemini with hybrid SQL + pgvector advert search, Tramer/damage inspection lookup, role-aware sitemap guidance, and plan-tiered Redis rate limits (Free: 4/min & 20/day, Pro: 8/min & 75/day, Admin: 15/min & 150/day) plus a global daily budget circuit breaker.",
      security: [{ bearerAuth: [] }, { cookieAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["message"],
              properties: {
                message: { type: "string", minLength: 1, maxLength: 1000 },
                history: {
                  type: "array",
                  maxItems: 10,
                  items: {
                    type: "object",
                    required: ["role", "text"],
                    properties: {
                      role: { type: "string", enum: ["user", "assistant"] },
                      text: { type: "string", minLength: 1, maxLength: 2500 },
                    },
                  },
                },
                pageContext: {
                  type: "object",
                  required: ["pathname"],
                  properties: {
                    pathname: { type: "string", example: "/listings/2023-toyota-corolla-istanbul" },
                    listingSlug: { type: "string", example: "2023-toyota-corolla-istanbul" },
                    searchQuery: { type: "string", example: "?fuelType=HYBRID&maxPrice=1800000" },
                  },
                },
                language: { type: "string", enum: ["EN", "TR"] },
              },
            },
          },
        },
      },
      responses: {
        "200": {
          description: "Assistant reply with grounded vehicle cards, validated navigation actions, and remaining quota",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  data: {
                    type: "object",
                    properties: {
                      reply: { type: "string" },
                      provider: { type: "string", example: "gemini" },
                      ready: { type: "boolean", example: true },
                      listings: { type: "array", items: { type: "object" } },
                      actions: {
                        type: "array",
                        items: {
                          type: "object",
                          properties: {
                            label: { type: "string" },
                            href: { type: "string" },
                            kind: { type: "string", enum: ["filter", "listing", "route"] },
                          },
                        },
                      },
                      quota: { type: "object" },
                    },
                  },
                },
              },
            },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/UnauthorizedError" },
        "429": { $ref: "#/components/responses/RateLimitError" },
        "503": { description: "AI provider unavailable or global daily budget reached" },
      },
    },
  },
};
