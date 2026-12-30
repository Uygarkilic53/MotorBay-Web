import { createHash } from "node:crypto";
import { BOOST_DURATION_DAYS } from "@repo/shared";

export const FEATURED_ROTATION_WINDOW_MS = 15 * 60 * 1000;
export const BOOST_DURATION_MS = BOOST_DURATION_DAYS * 24 * 60 * 60 * 1000;
export const AI_FEATURED_DISTANCE_BONUS = 0.035;
export const AI_FEATURED_MAX_ELIGIBLE_DISTANCE = 0.55;

export interface FeaturedScoringCandidate {
  id: string;
  isFeatured: boolean;
  featuredUntil: Date | string | null;
  createdAt: Date | string;
  description?: string | null;
  features?: unknown;
  damageReport?: unknown;
  images?: ReadonlyArray<unknown>;
  _count?: {
    images?: number;
  };
  seller?: {
    dealerProfile?: {
      isVerified?: boolean;
    } | null;
  };
}

function toTimestampMs(value: Date | string | null | undefined): number | null {
  if (!value) return null;
  const ms = value instanceof Date ? value.getTime() : Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

export function isActivelyFeatured(
  listing: { isFeatured: boolean; featuredUntil: Date | string | null },
  nowMs = Date.now(),
): boolean {
  if (!listing.isFeatured) {
    return false;
  }
  const untilMs = toTimestampMs(listing.featuredUntil);
  return untilMs === null || untilMs > nowMs;
}

export function getFeaturedRotationBucket(nowMs = Date.now()): number {
  return Math.floor(nowMs / FEATURED_ROTATION_WINDOW_MS);
}

export function computeDeterministicRotationScore(
  listingId: string,
  timeBucket: number,
): number {
  const digest = createHash("sha256")
    .update(`${listingId}:${timeBucket}`)
    .digest();
  return digest.readUInt32BE(0) / 0xffffffff;
}

export function computeBoostFreshnessScore(
  featuredUntil: Date | string | null,
  nowMs = Date.now(),
): number {
  const untilMs = toTimestampMs(featuredUntil);
  if (untilMs === null) {
    return 0.5;
  }
  const remainingMs = untilMs - nowMs;
  if (remainingMs <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(1, remainingMs / BOOST_DURATION_MS));
}

function hasTransparentDamageReport(raw: unknown): boolean {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return false;
  }
  const record = raw as Record<string, unknown>;
  const summary =
    typeof record.summary === "string" ? record.summary.trim() : "";
  if (summary.length > 0) {
    return true;
  }
  if (
    typeof record.parts === "object" &&
    record.parts !== null &&
    !Array.isArray(record.parts) &&
    Object.keys(record.parts).length > 0
  ) {
    return true;
  }
  if (
    (Array.isArray(record.paintedParts) && record.paintedParts.length > 0) ||
    (Array.isArray(record.replacedParts) && record.replacedParts.length > 0)
  ) {
    return true;
  }
  return (
    typeof record.tramerRecordTry === "number" &&
    Number.isFinite(record.tramerRecordTry) &&
    record.tramerRecordTry > 0
  );
}

function countEnabledFeatures(raw: unknown): number {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return 0;
  }
  let count = 0;
  for (const value of Object.values(raw as Record<string, unknown>)) {
    if (value === true) {
      count += 1;
    }
  }
  return count;
}

export function computeListingQualityScore(
  listing: FeaturedScoringCandidate,
): number {
  const imagesCount = listing.images?.length ?? listing._count?.images ?? 0;
  const photoScore = (Math.min(imagesCount, 6) / 6) * 0.4;

  const isVerifiedDealer = Boolean(listing.seller?.dealerProfile?.isVerified);
  const dealerScore = isVerifiedDealer ? 0.3 : 0;

  const damageScore = hasTransparentDamageReport(listing.damageReport)
    ? 0.15
    : 0;

  const descriptionScore =
    typeof listing.description === "string" &&
    listing.description.trim().length >= 80
      ? 0.075
      : 0;

  const featureScore = countEnabledFeatures(listing.features) >= 3 ? 0.075 : 0;

  return photoScore + dealerScore + damageScore + descriptionScore + featureScore;
}

export function computeFeaturedBoostScore(
  listing: FeaturedScoringCandidate,
  nowMs = Date.now(),
): number {
  if (!isActivelyFeatured(listing, nowMs)) {
    return 0;
  }
  const timeBucket = getFeaturedRotationBucket(nowMs);
  const rotation = computeDeterministicRotationScore(listing.id, timeBucket);
  const freshness = computeBoostFreshnessScore(listing.featuredUntil, nowMs);
  const quality = computeListingQualityScore(listing);

  return 0.55 * rotation + 0.25 * freshness + 0.2 * quality;
}

export function rankFeaturedListings<T extends FeaturedScoringCandidate>(
  listings: T[],
  nowMs = Date.now(),
): T[] {
  const scored = listings.map((listing) => ({
    listing,
    score: computeFeaturedBoostScore(listing, nowMs),
    createdAtMs: toTimestampMs(listing.createdAt) ?? 0,
  }));

  scored.sort((a, b) => {
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    if (b.createdAtMs !== a.createdAtMs) {
      return b.createdAtMs - a.createdAtMs;
    }
    return a.listing.id.localeCompare(b.listing.id);
  });

  return scored.map((entry) => entry.listing);
}

export function computeAiEffectiveVectorDistance(
  rawDistance: number,
  isFeatured: boolean,
): number {
  if (isFeatured && rawDistance <= AI_FEATURED_MAX_ELIGIBLE_DISTANCE) {
    return Math.max(0, rawDistance - AI_FEATURED_DISTANCE_BONUS);
  }
  return rawDistance;
}
