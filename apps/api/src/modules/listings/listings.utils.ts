import { randomBytes } from "node:crypto";
import type {
  Brand,
  DealerProfile,
  Listing,
  ListingImage,
  Model,
  Prisma,
  Trim,
  User,
} from "@prisma/client";
import {
  BodyPartCondition,
  CarBodyPartId,
  resolveBrandLogoUrl,
  type BodyPartDamageEntry,
  type BodyType,
  type FuelType,
  type ListingDamageReport,
  type ListingDto,
  type ListingImageDto,
  type ListingStatus,
  type SubscriptionStatus,
  type Transmission,
  type UserRole,
} from "@repo/shared";
import { slugifyText } from "../auth/auth.utils.js";

export const listingInclude = {
  brand: {
    select: {
      id: true,
      name: true,
      slug: true,
      logoUrl: true,
    },
  },
  model: {
    select: {
      id: true,
      brandId: true,
      name: true,
      slug: true,
    },
  },
  trim: {
    select: {
      id: true,
      modelId: true,
      name: true,
      slug: true,
    },
  },
  images: {
    orderBy: [{ displayOrder: "asc" as const }, { id: "asc" as const }],
  },
  seller: {
    select: {
      id: true,
      fullName: true,
      phone: true,
      role: true,
      isActive: true,
      dealerProfile: {
        select: {
          id: true,
          companyName: true,
          slug: true,
          logoUrl: true,
          city: true,
          district: true,
          address: true,
          isVerified: true,
          subscriptionStatus: true,
        },
      },
    },
  },
} satisfies Prisma.ListingInclude;

export type ListingWithRelations = Listing & {
  brand: Pick<Brand, "id" | "name" | "slug" | "logoUrl">;
  model: Pick<Model, "id" | "brandId" | "name" | "slug">;
  trim: Pick<Trim, "id" | "modelId" | "name" | "slug"> | null;
  images: ListingImage[];
  seller: Pick<User, "id" | "fullName" | "phone" | "role" | "isActive"> & {
    dealerProfile: Pick<
      DealerProfile,
      | "id"
      | "companyName"
      | "slug"
      | "logoUrl"
      | "city"
      | "district"
      | "address"
      | "isVerified"
      | "subscriptionStatus"
    > | null;
  };
};

function normalizeFeatures(raw: Prisma.JsonValue): Record<string, boolean> {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return {};
  }

  const normalized: Record<string, boolean> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === "boolean") {
      normalized[key] = value;
    }
  }
  return normalized;
}

const VALID_BODY_PART_IDS = new Set<string>(Object.values(CarBodyPartId));
const VALID_BODY_PART_CONDITIONS = new Set<string>(
  Object.values(BodyPartCondition),
);

function normalizeDamageReport(raw: Prisma.JsonValue): ListingDamageReport {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return {
      tramerRecordTry: 0,
      paintedParts: [],
      replacedParts: [],
      summary: "",
      parts: {},
    };
  }

  const record = raw as Record<string, unknown>;
  const tramerRecordTry =
    typeof record.tramerRecordTry === "number" &&
    Number.isFinite(record.tramerRecordTry)
      ? record.tramerRecordTry
      : 0;
  const paintedParts = Array.isArray(record.paintedParts)
    ? record.paintedParts.filter((item): item is string => typeof item === "string")
    : [];
  const replacedParts = Array.isArray(record.replacedParts)
    ? record.replacedParts.filter(
        (item): item is string => typeof item === "string",
      )
    : [];
  const summary = typeof record.summary === "string" ? record.summary : "";

  const parts: Record<string, BodyPartDamageEntry> = {};
  if (
    typeof record.parts === "object" &&
    record.parts !== null &&
    !Array.isArray(record.parts)
  ) {
    for (const [partId, entry] of Object.entries(record.parts)) {
      if (!VALID_BODY_PART_IDS.has(partId)) continue;
      if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
        continue;
      }
      const entryRecord = entry as Record<string, unknown>;
      const condition = entryRecord.condition;
      if (
        typeof condition !== "string" ||
        !VALID_BODY_PART_CONDITIONS.has(condition)
      ) {
        continue;
      }
      const comment =
        typeof entryRecord.comment === "string"
          ? entryRecord.comment.trim()
          : "";
      if (condition === BodyPartCondition.ORIGINAL && comment.length === 0) {
        continue;
      }
      parts[partId] = {
        condition: condition as BodyPartCondition,
        comment,
      };
    }
  }

  return {
    tramerRecordTry,
    paintedParts,
    replacedParts,
    summary,
    parts,
  };
}

export function toListingImageDto(image: ListingImage): ListingImageDto {
  return {
    id: image.id,
    listingId: image.listingId,
    url: image.url,
    publicId: image.publicId ?? null,
    displayOrder: image.displayOrder,
    isCover: image.isCover,
  };
}

export function toListingDto(listing: ListingWithRelations): ListingDto {
  const hasActiveFeature =
    listing.isFeatured &&
    (!listing.featuredUntil || listing.featuredUntil.getTime() > Date.now());

  return {
    id: listing.id,
    sellerId: listing.sellerId,
    brandId: listing.brandId,
    modelId: listing.modelId,
    trimId: listing.trimId,
    title: listing.title,
    slug: listing.slug,
    description: listing.description,
    price: Number(listing.price),
    currency: listing.currency,
    year: listing.year,
    mileage: listing.mileage,
    fuelType: listing.fuelType as FuelType,
    transmission: listing.transmission as Transmission,
    bodyType: listing.bodyType as BodyType,
    color: listing.color,
    city: listing.city,
    district: listing.district,
    features: normalizeFeatures(listing.features),
    damageReport: normalizeDamageReport(listing.damageReport),
    status: listing.status as ListingStatus,
    rejectionReason: listing.rejectionReason ?? null,
    publishedAt: listing.publishedAt
      ? listing.publishedAt.toISOString()
      : null,
    expiresAt: listing.expiresAt ? listing.expiresAt.toISOString() : null,
    pendingFeaturedBoost: listing.pendingFeaturedBoost,
    isFeatured: hasActiveFeature,
    featuredUntil:
      hasActiveFeature && listing.featuredUntil
        ? listing.featuredUntil.toISOString()
        : null,
    viewsCount: listing.viewsCount,
    createdAt: listing.createdAt.toISOString(),
    updatedAt: listing.updatedAt.toISOString(),
    brand: {
      id: listing.brand.id,
      name: listing.brand.name,
      slug: listing.brand.slug,
      logoUrl: resolveBrandLogoUrl(listing.brand.slug, listing.brand.logoUrl),
    },
    model: listing.model,
    trim: listing.trim,
    images: listing.images.map(toListingImageDto),
    seller: {
      id: listing.seller.id,
      fullName: listing.seller.fullName,
      phone: listing.seller.phone,
      role: listing.seller.role as UserRole,
      dealerProfile: listing.seller.dealerProfile
        ? {
            id: listing.seller.dealerProfile.id,
            companyName: listing.seller.dealerProfile.companyName,
            slug: listing.seller.dealerProfile.slug,
            logoUrl: listing.seller.dealerProfile.logoUrl,
            city: listing.seller.dealerProfile.city,
            district: listing.seller.dealerProfile.district,
            address: listing.seller.dealerProfile.address,
            isVerified: listing.seller.dealerProfile.isVerified,
            subscriptionStatus: listing.seller.dealerProfile
              .subscriptionStatus as SubscriptionStatus,
          }
        : null,
    },
  };
}

export async function generateUniqueListingSlug(
  tx: Prisma.TransactionClient,
  parts: {
    year: number;
    brandName: string;
    modelName: string;
    city: string;
  },
): Promise<string> {
  const base = slugifyText(
    `${parts.year}-${parts.brandName}-${parts.modelName}-${parts.city}`,
  ).slice(0, 72);

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const suffix = randomBytes(3).toString("hex");
    const candidate = `${base}-${suffix}`;
    const existing = await tx.listing.findUnique({
      where: { slug: candidate },
      select: { id: true },
    });

    if (!existing) {
      return candidate;
    }
  }

  return `${base}-${Date.now().toString(36)}`;
}

export function buildListingEmbeddingContent(input: {
  title: string;
  brandName: string;
  modelName: string;
  trimName?: string | null;
  year: number;
  color: string;
  fuelType: string;
  transmission: string;
  bodyType: string;
  city: string;
  district: string;
  mileage: number;
  price: number | string;
  currency: string;
  description: string;
  features?: Record<string, boolean>;
  damageReport?: ListingDamageReport;
  sellerRole?: string;
  dealerCompanyName?: string | null;
  isVerifiedDealer?: boolean;
}): string {
  const lines: string[] = [
    input.title,
    `Vehicle: ${[input.year, input.brandName, input.modelName, input.trimName]
      .filter(Boolean)
      .join(" ")}`,
    `Specs: ${input.color} | ${input.fuelType} | ${input.transmission} | ${input.bodyType}`,
    `Location & Price: ${input.city}, ${input.district} | ${input.mileage} km | ${input.price} ${input.currency}`,
  ];

  if (input.dealerCompanyName) {
    lines.push(
      `Seller: ${input.isVerifiedDealer ? "Verified Dealership" : "Dealership"} (${input.dealerCompanyName})`,
    );
  } else if (input.sellerRole) {
    lines.push(`Seller: ${input.sellerRole === "DEALER" ? "Dealership" : "Individual Seller"}`);
  }

  if (input.features) {
    const enabledFeatures = Object.entries(input.features)
      .filter(([, enabled]) => enabled)
      .map(([key]) => key);
    if (enabledFeatures.length > 0) {
      lines.push(`Features: ${enabledFeatures.join(", ")}`);
    }
  }

  if (input.damageReport) {
    const { tramerRecordTry, paintedParts, replacedParts, summary, parts } =
      input.damageReport;
    const partEntries = Object.entries(parts ?? {})
      .filter(
        ([, entry]) =>
          entry.condition !== BodyPartCondition.ORIGINAL || entry.comment,
      )
      .map(([partId, entry]) =>
        entry.comment
          ? `${partId}:${entry.condition} (${entry.comment})`
          : `${partId}:${entry.condition}`,
      );

    if (
      tramerRecordTry === 0 &&
      paintedParts.length === 0 &&
      replacedParts.length === 0 &&
      partEntries.length === 0
    ) {
      lines.push("Tramer: 0 TRY (accident-free / tramersiz)");
    } else {
      lines.push(`Tramer: ${tramerRecordTry} TRY`);
      if (paintedParts.length > 0) {
        lines.push(`Painted parts: ${paintedParts.join(", ")}`);
      }
      if (replacedParts.length > 0) {
        lines.push(`Replaced parts: ${replacedParts.join(", ")}`);
      }
      if (partEntries.length > 0) {
        lines.push(`Body panel details: ${partEntries.join(", ")}`);
      }
    }

    if (summary.trim()) {
      lines.push(`Damage summary: ${summary.trim()}`);
    }
  }

  lines.push(input.description);
  return lines.join("\n");
}

export function buildEmbeddingContentFromListing(
  listing: ListingWithRelations,
): string {
  return buildListingEmbeddingContent({
    title: listing.title,
    brandName: listing.brand.name,
    modelName: listing.model.name,
    trimName: listing.trim?.name ?? null,
    year: listing.year,
    color: listing.color,
    fuelType: listing.fuelType,
    transmission: listing.transmission,
    bodyType: listing.bodyType,
    city: listing.city,
    district: listing.district,
    mileage: listing.mileage,
    price: listing.price.toString(),
    currency: listing.currency,
    description: listing.description,
    features: normalizeFeatures(listing.features),
    damageReport: normalizeDamageReport(listing.damageReport),
    sellerRole: listing.seller.role,
    dealerCompanyName: listing.seller.dealerProfile?.companyName ?? null,
    isVerifiedDealer: Boolean(listing.seller.dealerProfile?.isVerified),
  });
}

export async function syncListingEmbeddingInTx(
  tx: Prisma.TransactionClient,
  listing: ListingWithRelations,
  options?: { clearVector?: boolean },
): Promise<void> {
  const content = buildEmbeddingContentFromListing(listing);

  await tx.listingEmbedding.upsert({
    where: { listingId: listing.id },
    update: { content },
    create: {
      listingId: listing.id,
      content,
    },
  });

  if (options?.clearVector) {
    await tx.$executeRaw`UPDATE listing_embeddings SET embedding = NULL, updated_at = NOW() WHERE listing_id = ${listing.id}::uuid`;
  }
}
