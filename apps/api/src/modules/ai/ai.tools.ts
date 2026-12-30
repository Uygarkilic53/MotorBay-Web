import {
  BodyType as PrismaBodyType,
  DealerVerificationStatus as PrismaDealerVerificationStatus,
  FuelType as PrismaFuelType,
  ListingStatus as PrismaListingStatus,
  Prisma,
  Transmission as PrismaTransmission,
} from "@prisma/client";
import {
  BodyPartCondition,
  BodyType,
  FuelType,
  Transmission,
  UserRole,
  type AiListingCardDto,
  type AiNavigationActionDto,
  type ListingDto,
} from "@repo/shared";
import { prisma } from "../../config/prisma.js";
import type {
  AIProvider,
  AIToolCall,
  AIToolDeclaration,
} from "../../providers/ai/index.js";
import {
  computeAiEffectiveVectorDistance,
  computeFeaturedBoostScore,
} from "../listings/listings.featured.js";
import {
  listingInclude,
  toListingDto,
  type ListingWithRelations,
} from "../listings/listings.utils.js";
import { resolvePublishFeeEligibility } from "../payments/payments.service.js";
import { formatPgVectorLiteral } from "./ai.embeddings.js";
import {
  buildBrowseFilterHref,
  validateAndNormalizeActionHref,
} from "./ai.sitemap.js";

const VALID_FUEL_TYPES = new Set<string>(Object.values(FuelType));
const VALID_TRANSMISSIONS = new Set<string>(Object.values(Transmission));
const VALID_BODY_TYPES = new Set<string>(Object.values(BodyType));

export const AI_TOOL_DECLARATIONS: AIToolDeclaration[] = [
  {
    name: "search_listings",
    description:
      "Search active PUBLISHED MotorBay vehicle adverts using exact structured filters (brand, model, price in TRY, year, mileage, fuel, transmission, body type, city, verified dealer, Tramer/accident-free, features) combined with optional semantic search (pgvector). Always call this before suggesting or listing cars.",
    parameters: {
      type: "OBJECT",
      properties: {
        semanticQuery: {
          type: "STRING",
          description:
            "Natural-language description of what the buyer wants (e.g. 'clean family SUV with sunroof and low Tramer' or 'economic city hybrid hatchback'). Used for semantic vector ranking.",
        },
        keyword: {
          type: "STRING",
          description:
            "Only set for an exact trim/package code (e.g. 'AMG', 'M Sport', 'Elegance'). Leave empty for general descriptive requests — use semanticQuery and structured filter fields instead.",
        },
        brandName: {
          type: "STRING",
          description: "Vehicle brand name (e.g. BMW, Toyota, Volkswagen, Mercedes-Benz, Renault).",
        },
        modelName: {
          type: "STRING",
          description: "Vehicle model name (e.g. Corolla, 3 Series, Golf, Passat, Clio).",
        },
        minPrice: { type: "NUMBER", description: "Minimum price in TRY." },
        maxPrice: { type: "NUMBER", description: "Maximum price in TRY." },
        minYear: { type: "INTEGER", description: "Minimum model year." },
        maxYear: { type: "INTEGER", description: "Maximum model year." },
        maxMileage: { type: "INTEGER", description: "Maximum mileage in kilometers." },
        fuelType: {
          type: "STRING",
          enum: Object.values(FuelType),
          description: "Exact fuel type filter.",
        },
        transmission: {
          type: "STRING",
          enum: Object.values(Transmission),
          description: "Exact transmission filter.",
        },
        bodyType: {
          type: "STRING",
          enum: Object.values(BodyType),
          description: "Exact body type filter.",
        },
        city: {
          type: "STRING",
          description: "City name in Turkey (e.g. İstanbul, Ankara, İzmir, Bursa).",
        },
        dealerSlug: {
          type: "STRING",
          description: "Specific dealership slug to filter by.",
        },
        verifiedDealersOnly: {
          type: "BOOLEAN",
          description: "If true, return only adverts from admin-verified dealerships.",
        },
        accidentFreeOnly: {
          type: "BOOLEAN",
          description:
            "If true, return only adverts with 0 TRY Tramer and no painted or replaced body panels.",
        },
        maxTramerTry: {
          type: "NUMBER",
          description: "Maximum acceptable Tramer record amount in TRY.",
        },
        requiredFeatures: {
          type: "ARRAY",
          items: { type: "STRING" },
          description:
            "Optional feature keys that must be enabled (e.g. sunroof, appleCarPlay, heatedSeats, leatherSeats, rearCamera, adaptiveCruiseControl, panoramicRoof).",
        },
        sort: {
          type: "STRING",
          enum: ["relevance", "featured", "price_asc", "price_desc", "newest"],
          description: "Sort order for matched adverts.",
        },
        limit: {
          type: "INTEGER",
          description: "Maximum number of results to return (1 to 6, default 5).",
        },
      },
    },
  },
  {
    name: "get_listing_details",
    description:
      "Fetch full verified details for a specific PUBLISHED MotorBay advert by its slug, including complete 13-panel body damage map, Tramer record, features, seller phone contact, and dealership verification status.",
    parameters: {
      type: "OBJECT",
      properties: {
        slug: {
          type: "STRING",
          description: "The exact URL slug of the listing (from /listings/<slug> or search_listings).",
        },
      },
      required: ["slug"],
    },
  },
  {
    name: "list_verified_dealerships",
    description:
      "List admin-verified dealerships on MotorBay with their city, district, active published car count, and showroom browse URL.",
    parameters: {
      type: "OBJECT",
      properties: {
        city: {
          type: "STRING",
          description: "Optional city filter (e.g. İstanbul, Ankara).",
        },
        search: {
          type: "STRING",
          description: "Optional dealership company name keyword.",
        },
        limit: {
          type: "INTEGER",
          description: "Max dealerships to return (1 to 10, default 5).",
        },
      },
    },
  },
  {
    name: "get_my_account_summary",
    description:
      "Read the currently signed-in user's own MotorBay account summary: active Pro subscription status & free publish quota, dealership verification status/rejection reason (if any), unread notification count, and their own adverts with moderation statuses/rejection reasons.",
    parameters: {
      type: "OBJECT",
      properties: {
        includeMyListings: {
          type: "BOOLEAN",
          description: "Whether to include the user's recent listings (default true).",
        },
      },
    },
  },
  {
    name: "recommend_ui_highlights",
    description:
      "Select which specific vehicle adverts (by exact slug from previous tool outputs) and which internal MotorBay navigation/filter buttons to display as interactive cards and chips in the chat UI alongside your text reply.",
    parameters: {
      type: "OBJECT",
      properties: {
        listingSlugs: {
          type: "ARRAY",
          items: { type: "STRING" },
          description: "Up to 4 exact listing slugs returned by search_listings or get_listing_details.",
        },
        actions: {
          type: "ARRAY",
          items: {
            type: "OBJECT",
            properties: {
              label: {
                type: "STRING",
                description: "Short user-facing button label in the reply language (max 48 chars).",
              },
              href: {
                type: "STRING",
                description:
                  "Internal MotorBay path such as '/?fuelType=HYBRID&maxPrice=1800000', '/listings/new', '/dealerships', or '/dashboard?tab=billing'. Never /admin.",
              },
            },
            required: ["label", "href"],
          },
          description: "Up to 3 helpful internal MotorBay navigation or pre-filled filter links.",
        },
      },
    },
  },
];

function asOptionalString(value: unknown, maxLen = 120): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLen) : undefined;
}

function asOptionalNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

function asOptionalBoolean(value: unknown): boolean | undefined {
  if (typeof value === "boolean") return value;
  if (value === "true") return true;
  if (value === "false") return false;
  return undefined;
}

function asStringArray(value: unknown, maxItems = 10): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
    .map((item) => item.trim().slice(0, 80))
    .slice(0, maxItems);
}

function truncateUntrusted(value: string, maxLen: number): string {
  const cleaned = value.replace(/\u0000/g, "").trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen - 1)}…`;
}

export function isListingAccidentFree(dto: ListingDto): boolean {
  const dr = dto.damageReport;
  const hasDamagedPanels = Object.values(dr.parts ?? {}).some(
    (entry) => entry.condition !== BodyPartCondition.ORIGINAL,
  );
  return (
    dr.tramerRecordTry === 0 &&
    dr.paintedParts.length === 0 &&
    dr.replacedParts.length === 0 &&
    !hasDamagedPanels
  );
}

export function toAiListingCardDto(dto: ListingDto): AiListingCardDto {
  const cover =
    dto.images.find((img) => img.isCover) ?? dto.images[0] ?? null;
  const isVerifiedDealer = Boolean(dto.seller.dealerProfile?.isVerified);

  return {
    id: dto.id,
    slug: dto.slug,
    title: dto.title,
    price: dto.price,
    currency: dto.currency,
    year: dto.year,
    mileage: dto.mileage,
    fuelType: dto.fuelType,
    transmission: dto.transmission,
    bodyType: dto.bodyType,
    city: dto.city,
    district: dto.district,
    coverImageUrl: cover?.url ?? null,
    brandName: dto.brand.name,
    modelName: dto.model.name,
    isFeatured: dto.isFeatured,
    isVerifiedDealer,
    dealerName: dto.seller.dealerProfile?.companyName ?? null,
    tramerRecordTry: dto.damageReport.tramerRecordTry,
    isAccidentFree: isListingAccidentFree(dto),
  };
}

function matchesFeatures(
  listingFeatures: Record<string, boolean>,
  requiredFeatures: string[],
): boolean {
  if (requiredFeatures.length === 0) return true;
  const enabledLower = new Set(
    Object.entries(listingFeatures)
      .filter(([, enabled]) => enabled)
      .map(([key]) => key.toLowerCase()),
  );
  return requiredFeatures.every((req) => {
    const target = req.toLowerCase().replace(/[\s_-]+/g, "");
    for (const key of enabledLower) {
      if (key.replace(/[\s_-]+/g, "").includes(target)) {
        return true;
      }
    }
    return false;
  });
}

export interface AiToolExecutionContext {
  userId: string;
  userRole: UserRole;
  provider: AIProvider;
  candidateListings: Map<string, AiListingCardDto>;
  searchResultOrder: string[];
  highlightedSlugs: string[];
  highlightedActions: AiNavigationActionDto[];
  lastBrowseFilterHref: string | null;
}

export function createAiToolExecutionContext(
  userId: string,
  userRole: UserRole,
  provider: AIProvider,
): AiToolExecutionContext {
  return {
    userId,
    userRole,
    provider,
    candidateListings: new Map(),
    searchResultOrder: [],
    highlightedSlugs: [],
    highlightedActions: [],
    lastBrowseFilterHref: null,
  };
}

function registerCandidateListing(
  ctx: AiToolExecutionContext,
  dto: ListingDto,
): AiListingCardDto {
  const card = toAiListingCardDto(dto);
  ctx.candidateListings.set(card.slug, card);
  if (!ctx.searchResultOrder.includes(card.slug)) {
    ctx.searchResultOrder.push(card.slug);
  }
  return card;
}

async function executeSearchListings(
  args: Record<string, unknown>,
  ctx: AiToolExecutionContext,
): Promise<Record<string, unknown>> {
  const semanticQuery = asOptionalString(args.semanticQuery, 300);
  const keyword = asOptionalString(args.keyword, 100);
  const brandName = asOptionalString(args.brandName, 80);
  const modelName = asOptionalString(args.modelName, 80);
  const minPrice = asOptionalNumber(args.minPrice);
  const maxPrice = asOptionalNumber(args.maxPrice);
  const minYear = asOptionalNumber(args.minYear);
  const maxYear = asOptionalNumber(args.maxYear);
  const maxMileage = asOptionalNumber(args.maxMileage);
  const rawFuel = asOptionalString(args.fuelType, 30)?.toUpperCase();
  const fuelType = rawFuel && VALID_FUEL_TYPES.has(rawFuel) ? rawFuel : undefined;
  const rawTrans = asOptionalString(args.transmission, 30)?.toUpperCase();
  const transmission =
    rawTrans && VALID_TRANSMISSIONS.has(rawTrans) ? rawTrans : undefined;
  const rawBody = asOptionalString(args.bodyType, 30)?.toUpperCase();
  const bodyType = rawBody && VALID_BODY_TYPES.has(rawBody) ? rawBody : undefined;
  const city = asOptionalString(args.city, 60);
  const dealerSlug = asOptionalString(args.dealerSlug, 100);
  const verifiedDealersOnly = asOptionalBoolean(args.verifiedDealersOnly);
  const accidentFreeOnly = asOptionalBoolean(args.accidentFreeOnly);
  const maxTramerTry = asOptionalNumber(args.maxTramerTry);
  const requiredFeatures = asStringArray(args.requiredFeatures, 6);
  const sort = asOptionalString(args.sort, 20) ?? (semanticQuery ? "relevance" : "featured");
  const limit = Math.max(1, Math.min(6, Math.round(asOptionalNumber(args.limit) ?? 5)));

  // Resolve brand & model IDs fuzzily so both SQL queries and pre-filled /?brandId=... links work accurately
  let resolvedBrandId: string | undefined;
  let resolvedModelId: string | undefined;

  if (brandName) {
    const brand = await prisma.brand.findFirst({
      where: {
        OR: [
          { name: { equals: brandName, mode: "insensitive" } },
          { name: { contains: brandName, mode: "insensitive" } },
          { slug: { contains: brandName.toLowerCase(), mode: "insensitive" } },
        ],
      },
      select: { id: true },
    });
    resolvedBrandId = brand?.id;
  }

  if (modelName) {
    const model = await prisma.model.findFirst({
      where: {
        ...(resolvedBrandId ? { brandId: resolvedBrandId } : {}),
        OR: [
          { name: { equals: modelName, mode: "insensitive" } },
          { name: { contains: modelName, mode: "insensitive" } },
        ],
      },
      select: { id: true, brandId: true },
    });
    if (model) {
      resolvedModelId = model.id;
      if (!resolvedBrandId) {
        resolvedBrandId = model.brandId;
      }
    }
  }

  const now = new Date();
  const where: Prisma.ListingWhereInput = {
    status: PrismaListingStatus.PUBLISHED,
    seller: {
      isActive: true,
      ...(verifiedDealersOnly
        ? {
            dealerProfile: {
              is: {
                isVerified: true,
                verificationStatus: PrismaDealerVerificationStatus.VERIFIED,
              },
            },
          }
        : {}),
      ...(dealerSlug
        ? {
            dealerProfile: {
              is: {
                slug: dealerSlug,
                ...(verifiedDealersOnly
                  ? {
                      isVerified: true,
                      verificationStatus: PrismaDealerVerificationStatus.VERIFIED,
                    }
                  : {}),
              },
            },
          }
        : {}),
    },
    OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
  };

  if (resolvedBrandId) {
    where.brandId = resolvedBrandId;
  } else if (brandName) {
    where.brand = { name: { contains: brandName, mode: "insensitive" } };
  }

  if (resolvedModelId) {
    where.modelId = resolvedModelId;
  } else if (modelName) {
    where.model = { name: { contains: modelName, mode: "insensitive" } };
  }

  if (minPrice !== undefined || maxPrice !== undefined) {
    where.price = {
      ...(minPrice !== undefined ? { gte: new Prisma.Decimal(minPrice) } : {}),
      ...(maxPrice !== undefined ? { lte: new Prisma.Decimal(maxPrice) } : {}),
    };
  }

  if (minYear !== undefined || maxYear !== undefined) {
    where.year = {
      ...(minYear !== undefined ? { gte: Math.round(minYear) } : {}),
      ...(maxYear !== undefined ? { lte: Math.round(maxYear) } : {}),
    };
  }

  if (maxMileage !== undefined) {
    where.mileage = { lte: Math.round(maxMileage) };
  }

  if (fuelType) where.fuelType = fuelType as PrismaFuelType;
  if (transmission) where.transmission = transmission as PrismaTransmission;
  if (bodyType) where.bodyType = bodyType as PrismaBodyType;
  if (city) where.city = { contains: city, mode: "insensitive" };

  if (keyword) {
    where.AND = [
      {
        OR: [
          { title: { contains: keyword, mode: "insensitive" } },
          { description: { contains: keyword, mode: "insensitive" } },
          { city: { contains: keyword, mode: "insensitive" } },
          { brand: { name: { contains: keyword, mode: "insensitive" } } },
          { model: { name: { contains: keyword, mode: "insensitive" } } },
          { trim: { name: { contains: keyword, mode: "insensitive" } } },
        ],
      },
    ];
  }

  const orderBy: Prisma.ListingOrderByWithRelationInput[] =
    sort === "price_asc"
      ? [{ price: "asc" }, { createdAt: "desc" }]
      : sort === "price_desc"
        ? [{ price: "desc" }, { createdAt: "desc" }]
        : sort === "newest"
          ? [{ createdAt: "desc" }]
          : [{ isFeatured: "desc" }, { publishedAt: "desc" }, { createdAt: "desc" }];

  // Fetch filtered candidates via Prisma (guaranteed accurate hard filters + active seller + non-expired)
  let candidates = await prisma.listing.findMany({
    where,
    include: listingInclude,
    orderBy,
    take: 120,
  });

  // If a strict contiguous keyword substring yielded 0 rows while semanticQuery or other filters exist,
  // retry without the keyword constraint so pgvector semantic ranking and structured filters still succeed.
  if (candidates.length === 0 && keyword) {
    const relaxedWhere: Prisma.ListingWhereInput = { ...where };
    delete relaxedWhere.AND;
    candidates = await prisma.listing.findMany({
      where: relaxedWhere,
      include: listingInclude,
      orderBy,
      take: 120,
    });
  }

  // Apply JSONB post-filters (accidentFreeOnly, maxTramerTry, requiredFeatures)
  const filteredDtos = candidates
    .map((row) => toListingDto(row as ListingWithRelations))
    .filter((dto) => {
      if (accidentFreeOnly && !isListingAccidentFree(dto)) {
        return false;
      }
      if (
        maxTramerTry !== undefined &&
        dto.damageReport.tramerRecordTry > maxTramerTry
      ) {
        return false;
      }
      if (
        requiredFeatures.length > 0 &&
        !matchesFeatures(dto.features, requiredFeatures)
      ) {
        return false;
      }
      return true;
    });

  // Hybrid pgvector semantic ranking when semanticQuery is present and candidate set > 1
  const nowMs = Date.now();
  let retrievalMode: "hybrid_pgvector" | "sql_filters" = "sql_filters";
  let rankedDtos = filteredDtos;

  if (
    semanticQuery &&
    sort === "relevance" &&
    filteredDtos.length > 1 &&
    (await ctx.provider.isAvailable())
  ) {
    try {
      const candidateIds = filteredDtos.map((d) => d.id);
      const vectorCheck = await prisma.$queryRaw<Array<{ count: bigint }>>`
        SELECT COUNT(*) AS count
        FROM listing_embeddings
        WHERE listing_id = ANY(${candidateIds}::uuid[])
          AND embedding IS NOT NULL
      `;

      const embeddedCount = Number(vectorCheck[0]?.count ?? 0);
      if (embeddedCount > 0) {
        const queryEmb = await ctx.provider.generateEmbedding(
          semanticQuery,
          "RETRIEVAL_QUERY",
        );
        const vectorLiteral = formatPgVectorLiteral(queryEmb.embedding);

        const rankedRows = await prisma.$queryRaw<
          Array<{ listing_id: string; distance: number }>
        >`
          SELECT listing_id::text AS listing_id,
                 (embedding <=> ${vectorLiteral}::vector(768)) AS distance
          FROM listing_embeddings
          WHERE listing_id = ANY(${candidateIds}::uuid[])
            AND embedding IS NOT NULL
          ORDER BY embedding <=> ${vectorLiteral}::vector(768) ASC
        `;

        if (rankedRows.length > 0) {
          const scoreMap = new Map<string, number>();
          for (const row of rankedRows) {
            scoreMap.set(row.listing_id, Number(row.distance));
          }

          rankedDtos = [...filteredDtos].sort((a, b) => {
            const rawDistA = scoreMap.get(a.id) ?? 2.0;
            const rawDistB = scoreMap.get(b.id) ?? 2.0;
            const effDistA = computeAiEffectiveVectorDistance(
              rawDistA,
              a.isFeatured,
            );
            const effDistB = computeAiEffectiveVectorDistance(
              rawDistB,
              b.isFeatured,
            );
            if (effDistA !== effDistB) return effDistA - effDistB;
            if (rawDistA !== rawDistB) return rawDistA - rawDistB;
            if (a.isFeatured !== b.isFeatured) {
              return Number(b.isFeatured) - Number(a.isFeatured);
            }
            return (
              computeFeaturedBoostScore(b, nowMs) -
              computeFeaturedBoostScore(a, nowMs)
            );
          });
          retrievalMode = "hybrid_pgvector";
        }
      }
    } catch {
      // Clean fallback to SQL ranking when embeddings are pending or quota-limited
      retrievalMode = "sql_filters";
    }
  }

  if (
    retrievalMode === "sql_filters" &&
    (sort === "featured" || sort === "relevance")
  ) {
    rankedDtos = [...filteredDtos].sort((a, b) => {
      if (a.isFeatured !== b.isFeatured) {
        return Number(b.isFeatured) - Number(a.isFeatured);
      }
      if (a.isFeatured && b.isFeatured) {
        return (
          computeFeaturedBoostScore(b, nowMs) -
          computeFeaturedBoostScore(a, nowMs)
        );
      }
      return Date.parse(b.createdAt) - Date.parse(a.createdAt);
    });
  }

  const finalResults = rankedDtos.slice(0, limit);
  const browseFilterHref = buildBrowseFilterHref({
    q: keyword,
    brandId: resolvedBrandId,
    modelId: resolvedModelId,
    minPrice,
    maxPrice,
    minYear,
    maxYear,
    maxMileage,
    fuelType,
    transmission,
    bodyType,
    city,
    dealerSlug,
    verifiedDealersOnly,
    sort: sort === "relevance" ? "featured" : sort,
  });

  if (browseFilterHref !== "/") {
    ctx.lastBrowseFilterHref = browseFilterHref;
  }

  const summaries = finalResults.map((dto) => {
    registerCandidateListing(ctx, dto);
    const enabledFeatures = Object.entries(dto.features)
      .filter(([, enabled]) => enabled)
      .map(([key]) => key)
      .slice(0, 12);

    return {
      slug: dto.slug,
      url: `/listings/${dto.slug}`,
      year: dto.year,
      brand: dto.brand.name,
      model: dto.model.name,
      trim: dto.trim?.name ?? null,
      price: dto.price,
      currency: dto.currency,
      mileageKm: dto.mileage,
      fuelType: dto.fuelType,
      transmission: dto.transmission,
      bodyType: dto.bodyType,
      color: dto.color,
      city: dto.city,
      district: dto.district,
      isFeatured: dto.isFeatured,
      sellerType: dto.seller.dealerProfile ? "DEALER" : "INDIVIDUAL",
      isVerifiedDealer: Boolean(dto.seller.dealerProfile?.isVerified),
      dealerName: dto.seller.dealerProfile?.companyName ?? null,
      tramerRecordTry: dto.damageReport.tramerRecordTry,
      isAccidentFree: isListingAccidentFree(dto),
      paintedPartsCount: dto.damageReport.paintedParts.length,
      replacedPartsCount: dto.damageReport.replacedParts.length,
      enabledFeatures,
      untrusted_listing_data: {
        title: truncateUntrusted(dto.title, 160),
        damageSummary: truncateUntrusted(dto.damageReport.summary, 240),
        descriptionExcerpt: truncateUntrusted(dto.description, 260),
      },
    };
  });

  return {
    retrievalMode,
    totalMatchedCount: filteredDtos.length,
    returnedCount: summaries.length,
    browseFilterHref,
    listings: summaries,
  };
}

async function executeGetListingDetails(
  args: Record<string, unknown>,
  ctx: AiToolExecutionContext,
): Promise<Record<string, unknown>> {
  const slug = asOptionalString(args.slug, 140);
  if (!slug) {
    return { found: false, error: "A valid listing slug is required." };
  }

  const now = new Date();
  const row = await prisma.listing.findFirst({
    where: {
      slug,
      status: PrismaListingStatus.PUBLISHED,
      seller: { isActive: true },
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
    },
    include: listingInclude,
  });

  if (!row) {
    return {
      found: false,
      message:
        "This advert was not found among active published listings (it may be sold, expired, pending review, or from an inactive seller).",
    };
  }

  const dto = toListingDto(row as ListingWithRelations);
  registerCandidateListing(ctx, dto);

  const enabledFeatures = Object.entries(dto.features)
    .filter(([, enabled]) => enabled)
    .map(([key]) => key);

  const nonOriginalParts = Object.entries(dto.damageReport.parts ?? {})
    .filter(
      ([, entry]) =>
        entry.condition !== BodyPartCondition.ORIGINAL || entry.comment.length > 0,
    )
    .map(([partId, entry]) => ({
      partId,
      condition: entry.condition,
      untrustedComment: truncateUntrusted(entry.comment, 180),
    }));

  return {
    found: true,
    slug: dto.slug,
    url: `/listings/${dto.slug}`,
    year: dto.year,
    brand: dto.brand.name,
    model: dto.model.name,
    trim: dto.trim?.name ?? null,
    price: dto.price,
    currency: dto.currency,
    mileageKm: dto.mileage,
    fuelType: dto.fuelType,
    transmission: dto.transmission,
    bodyType: dto.bodyType,
    color: dto.color,
    city: dto.city,
    district: dto.district,
    isFeatured: dto.isFeatured,
    publishedAt: dto.publishedAt,
    expiresAt: dto.expiresAt,
    enabledFeatures,
    damageReport: {
      tramerRecordTry: dto.damageReport.tramerRecordTry,
      isAccidentFree: isListingAccidentFree(dto),
      paintedParts: dto.damageReport.paintedParts,
      replacedParts: dto.damageReport.replacedParts,
      nonOriginalPanels: nonOriginalParts,
    },
    seller: {
      sellerType: dto.seller.dealerProfile ? "DEALER" : "INDIVIDUAL",
      name: dto.seller.dealerProfile?.companyName ?? dto.seller.fullName,
      phone: dto.seller.phone,
      isVerifiedDealer: Boolean(dto.seller.dealerProfile?.isVerified),
      dealerSlug: dto.seller.dealerProfile?.slug ?? null,
      dealerShowroomHref: dto.seller.dealerProfile?.slug
        ? `/?dealerSlug=${dto.seller.dealerProfile.slug}`
        : null,
    },
    untrusted_listing_data: {
      title: truncateUntrusted(dto.title, 160),
      damageSummary: truncateUntrusted(dto.damageReport.summary, 400),
      description: truncateUntrusted(dto.description, 800),
    },
  };
}

async function executeListVerifiedDealerships(
  args: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const city = asOptionalString(args.city, 60);
  const search = asOptionalString(args.search, 80);
  const limit = Math.max(1, Math.min(10, Math.round(asOptionalNumber(args.limit) ?? 5)));
  const now = new Date();

  const dealers = await prisma.dealerProfile.findMany({
    where: {
      isVerified: true,
      verificationStatus: PrismaDealerVerificationStatus.VERIFIED,
      user: { isActive: true },
      ...(city ? { city: { contains: city, mode: "insensitive" } } : {}),
      ...(search ? { companyName: { contains: search, mode: "insensitive" } } : {}),
    },
    select: {
      companyName: true,
      slug: true,
      city: true,
      district: true,
      user: {
        select: {
          phone: true,
          listings: {
            where: {
              status: PrismaListingStatus.PUBLISHED,
              OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
            },
            select: { id: true },
          },
        },
      },
    },
    take: limit,
    orderBy: { createdAt: "desc" },
  });

  const sorted = dealers
    .map((d) => ({
      companyName: d.companyName,
      slug: d.slug,
      city: d.city,
      district: d.district,
      phone: d.user.phone,
      activeListingsCount: d.user.listings.length,
      showroomHref: `/?dealerSlug=${d.slug}`,
    }))
    .sort((a, b) => b.activeListingsCount - a.activeListingsCount);

  return {
    directoryHref: "/dealerships",
    returnedCount: sorted.length,
    dealerships: sorted,
  };
}

async function executeGetMyAccountSummary(
  args: Record<string, unknown>,
  ctx: AiToolExecutionContext,
): Promise<Record<string, unknown>> {
  const includeMyListings = asOptionalBoolean(args.includeMyListings) ?? true;

  const [eligibility, user, unreadNotifications, ownListings] = await Promise.all([
    resolvePublishFeeEligibility(ctx.userId),
    prisma.user.findUnique({
      where: { id: ctx.userId },
      select: {
        role: true,
        languagePreference: true,
        dealerProfile: {
          select: {
            companyName: true,
            slug: true,
            isVerified: true,
            verificationStatus: true,
            rejectionReason: true,
          },
        },
      },
    }),
    prisma.notification.count({
      where: { userId: ctx.userId, isRead: false },
    }),
    includeMyListings
      ? prisma.listing.findMany({
          where: { sellerId: ctx.userId },
          select: {
            title: true,
            slug: true,
            status: true,
            price: true,
            currency: true,
            isFeatured: true,
            rejectionReason: true,
            expiresAt: true,
            createdAt: true,
          },
          orderBy: { createdAt: "desc" },
          take: 10,
        })
      : Promise.resolve([]),
  ]);

  return {
    role: user?.role ?? ctx.userRole,
    subscription: {
      plan: eligibility.plan,
      status: eligibility.status,
      endsAt: eligibility.endsAt ? eligibility.endsAt.toISOString() : null,
      cancelAtPeriodEnd: eligibility.cancelAtPeriodEnd,
      freePublishQuota: eligibility.freePublishQuota,
      activeListingsUsed: eligibility.activeListingsUsed,
      eligibleForFreePublish: eligibility.eligibleForFreePublish,
    },
    dealerProfile: user?.dealerProfile
      ? {
          companyName: user.dealerProfile.companyName,
          slug: user.dealerProfile.slug,
          isVerified: user.dealerProfile.isVerified,
          verificationStatus: user.dealerProfile.verificationStatus,
          rejectionReason: user.dealerProfile.rejectionReason,
        }
      : null,
    unreadNotificationsCount: unreadNotifications,
    myListings: ownListings.map((l) => ({
      title: truncateUntrusted(l.title, 120),
      slug: l.slug,
      status: l.status,
      price: Number(l.price),
      currency: l.currency,
      isFeatured: l.isFeatured,
      rejectionReason: l.rejectionReason,
      expiresAt: l.expiresAt ? l.expiresAt.toISOString() : null,
    })),
  };
}

function executeRecommendUiHighlights(
  args: Record<string, unknown>,
  ctx: AiToolExecutionContext,
): Record<string, unknown> {
  const requestedSlugs = asStringArray(args.listingSlugs, 4);
  const validSlugs: string[] = [];

  for (const slug of requestedSlugs) {
    if (ctx.candidateListings.has(slug) && !validSlugs.includes(slug)) {
      validSlugs.push(slug);
    }
  }

  ctx.highlightedSlugs = validSlugs;

  const validActions: AiNavigationActionDto[] = [];
  const seenHrefs = new Set<string>();

  if (Array.isArray(args.actions)) {
    for (const rawItem of args.actions) {
      if (validActions.length >= 3) break;
      if (!rawItem || typeof rawItem !== "object") continue;
      const item = rawItem as Record<string, unknown>;
      const label = asOptionalString(item.label, 52);
      const href = asOptionalString(item.href, 300);
      if (!label || !href) continue;

      const validated = validateAndNormalizeActionHref(href, ctx.userRole);
      if (!validated || seenHrefs.has(validated.href)) continue;

      seenHrefs.add(validated.href);
      validActions.push({
        label,
        href: validated.href,
        kind: validated.kind,
      });
    }
  }

  ctx.highlightedActions = validActions;

  return {
    acceptedListingSlugs: validSlugs,
    acceptedActionsCount: validActions.length,
  };
}

export async function dispatchAiToolCall(
  call: AIToolCall,
  ctx: AiToolExecutionContext,
): Promise<Record<string, unknown>> {
  switch (call.name) {
    case "search_listings":
      return executeSearchListings(call.args, ctx);
    case "get_listing_details":
      return executeGetListingDetails(call.args, ctx);
    case "list_verified_dealerships":
      return executeListVerifiedDealerships(call.args);
    case "get_my_account_summary":
      return executeGetMyAccountSummary(call.args, ctx);
    case "recommend_ui_highlights":
      return executeRecommendUiHighlights(call.args, ctx);
    default:
      return { error: `Unknown tool: ${call.name}` };
  }
}
