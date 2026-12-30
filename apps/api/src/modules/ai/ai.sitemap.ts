import {
  BodyType,
  FIELD_LIMITS,
  FuelType,
  getMaxVehicleYear,
  Transmission,
  UserRole,
  type AiNavigationActionDto,
} from "@repo/shared";

const VALID_FUEL_TYPES = new Set<string>(Object.values(FuelType));
const VALID_TRANSMISSIONS = new Set<string>(Object.values(Transmission));
const VALID_BODY_TYPES = new Set<string>(Object.values(BodyType));
const VALID_SORT_VALUES = new Set<string>([
  "featured",
  "price_asc",
  "price_desc",
  "newest",
]);
const VALID_DASHBOARD_TABS = new Set<string>([
  "overview",
  "listings",
  "notifications",
  "billing",
  "settings",
]);

const SLUG_REGEX = /^[a-z0-9-]+$/i;
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface BrowseFilterHrefParams {
  q?: string;
  brandId?: string;
  modelId?: string;
  trimId?: string;
  minPrice?: number;
  maxPrice?: number;
  minYear?: number;
  maxYear?: number;
  maxMileage?: number;
  fuelType?: string;
  transmission?: string;
  bodyType?: string;
  city?: string;
  dealerSlug?: string;
  verifiedDealersOnly?: boolean;
  sort?: string;
}

export function buildBrowseFilterHref(params: BrowseFilterHrefParams): string {
  const sp = new URLSearchParams();

  const maxVehicleYear = getMaxVehicleYear();

  if (params.q && params.q.trim()) sp.set("q", params.q.trim().slice(0, FIELD_LIMITS.searchQuery.max));
  if (params.brandId && UUID_REGEX.test(params.brandId)) {
    sp.set("brandId", params.brandId);
  }
  if (params.modelId && UUID_REGEX.test(params.modelId)) {
    sp.set("modelId", params.modelId);
  }
  if (params.trimId && UUID_REGEX.test(params.trimId)) {
    sp.set("trimId", params.trimId);
  }
  if (
    typeof params.minPrice === "number" &&
    params.minPrice >= 0 &&
    params.minPrice <= FIELD_LIMITS.listingPrice.max
  ) {
    sp.set("minPrice", String(Math.round(params.minPrice)));
  }
  if (
    typeof params.maxPrice === "number" &&
    params.maxPrice > 0 &&
    params.maxPrice <= FIELD_LIMITS.listingPrice.max
  ) {
    sp.set("maxPrice", String(Math.round(params.maxPrice)));
  }
  if (
    typeof params.minYear === "number" &&
    params.minYear >= FIELD_LIMITS.listingYear.min &&
    params.minYear <= maxVehicleYear
  ) {
    sp.set("minYear", String(Math.round(params.minYear)));
  }
  if (
    typeof params.maxYear === "number" &&
    params.maxYear >= FIELD_LIMITS.listingYear.min &&
    params.maxYear <= maxVehicleYear
  ) {
    sp.set("maxYear", String(Math.round(params.maxYear)));
  }
  if (
    typeof params.maxMileage === "number" &&
    params.maxMileage >= FIELD_LIMITS.listingMileage.min &&
    params.maxMileage <= FIELD_LIMITS.listingMileage.max
  ) {
    sp.set("maxMileage", String(Math.round(params.maxMileage)));
  }
  if (params.fuelType && VALID_FUEL_TYPES.has(params.fuelType.toUpperCase())) {
    sp.set("fuelType", params.fuelType.toUpperCase());
  }
  if (
    params.transmission &&
    VALID_TRANSMISSIONS.has(params.transmission.toUpperCase())
  ) {
    sp.set("transmission", params.transmission.toUpperCase());
  }
  if (params.bodyType && VALID_BODY_TYPES.has(params.bodyType.toUpperCase())) {
    sp.set("bodyType", params.bodyType.toUpperCase());
  }
  if (params.city && params.city.trim()) {
    sp.set("city", params.city.trim().slice(0, 60));
  }
  if (params.dealerSlug && SLUG_REGEX.test(params.dealerSlug.trim())) {
    sp.set("dealerSlug", params.dealerSlug.trim());
  }
  if (params.verifiedDealersOnly) {
    sp.set("verifiedDealersOnly", "true");
  }
  if (params.sort && VALID_SORT_VALUES.has(params.sort)) {
    sp.set("sort", params.sort);
  }

  const query = sp.toString();
  return query ? `/?${query}` : "/";
}

export interface ValidatedActionHref {
  href: string;
  kind: AiNavigationActionDto["kind"];
}

/**
 * Strictly validates any assistant-suggested navigation href against MotorBay's
 * role-aware sitemap allowlist. Blocks /admin/*, external URLs, protocol-relative
 * URLs, javascript:/data: URIs, and unknown query params.
 */
export function validateAndNormalizeActionHref(
  rawHref: string,
  userRole: UserRole,
): ValidatedActionHref | null {
  const trimmed = rawHref.trim();
  if (
    !trimmed ||
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("..") ||
    /[\r\n\t]/.test(trimmed)
  ) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed, "https://motorbay.local");
  } catch {
    return null;
  }

  if (parsed.origin !== "https://motorbay.local") {
    return null;
  }

  const pathname = parsed.pathname.replace(/\/+$/, "") || "/";

  // Hard-blocked routes (admin strictly excluded for all roles, auth/maintenance excluded)
  if (
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname === "/login" ||
    pathname === "/register" ||
    pathname === "/maintenance"
  ) {
    return null;
  }

  // 1. Marketplace Home / Browse Cars (with optional pre-filled filters)
  if (pathname === "/") {
    const maxVehicleYear = getMaxVehicleYear();
    const clean = new URLSearchParams();
    for (const [key, value] of parsed.searchParams.entries()) {
      const v = value.trim();
      if (!v) continue;
      switch (key) {
        case "q":
          clean.set("q", v.slice(0, FIELD_LIMITS.searchQuery.max));
          break;
        case "brandId":
        case "modelId":
        case "trimId":
          if (UUID_REGEX.test(v)) clean.set(key, v);
          break;
        case "minPrice":
        case "maxPrice": {
          const num = Number(v);
          if (
            Number.isFinite(num) &&
            num >= 0 &&
            num <= FIELD_LIMITS.listingPrice.max
          ) {
            clean.set(key, String(Math.round(num)));
          }
          break;
        }
        case "minYear":
        case "maxYear": {
          const num = Number(v);
          if (
            Number.isFinite(num) &&
            num >= FIELD_LIMITS.listingYear.min &&
            num <= maxVehicleYear
          ) {
            clean.set(key, String(Math.round(num)));
          }
          break;
        }
        case "maxMileage": {
          const num = Number(v);
          if (
            Number.isFinite(num) &&
            num >= FIELD_LIMITS.listingMileage.min &&
            num <= FIELD_LIMITS.listingMileage.max
          ) {
            clean.set(key, String(Math.round(num)));
          }
          break;
        }
        case "fuelType": {
          const upper = v.toUpperCase();
          if (VALID_FUEL_TYPES.has(upper)) clean.set("fuelType", upper);
          break;
        }
        case "transmission": {
          const upper = v.toUpperCase();
          if (VALID_TRANSMISSIONS.has(upper)) clean.set("transmission", upper);
          break;
        }
        case "bodyType": {
          const upper = v.toUpperCase();
          if (VALID_BODY_TYPES.has(upper)) clean.set("bodyType", upper);
          break;
        }
        case "city":
          clean.set("city", v.slice(0, 60));
          break;
        case "dealerSlug":
          if (SLUG_REGEX.test(v)) clean.set("dealerSlug", v);
          break;
        case "verifiedDealersOnly":
          if (v === "true" || v === "1") clean.set("verifiedDealersOnly", "true");
          break;
        case "sort":
          if (VALID_SORT_VALUES.has(v)) clean.set("sort", v);
          break;
        default:
          break;
      }
    }

    const query = clean.toString();
    return {
      href: query ? `/?${query}` : "/",
      kind: query ? "filter" : "route",
    };
  }

  // 2. Sell Your Car Wizard
  if (pathname === "/listings/new") {
    return { href: "/listings/new", kind: "route" };
  }

  // 3. Listing Detail Page
  if (pathname.startsWith("/listings/")) {
    const slug = pathname.slice("/listings/".length);
    if (slug && !slug.includes("/") && slug !== "new" && SLUG_REGEX.test(slug)) {
      return { href: `/listings/${slug}`, kind: "listing" };
    }
    return null;
  }

  // 4. Verified Dealerships Directory
  if (pathname === "/dealerships") {
    return { href: "/dealerships", kind: "route" };
  }

  // 5. Dealer Showroom Management (DEALER role only)
  if (pathname === "/dealerships/my") {
    if (userRole === UserRole.DEALER) {
      return { href: "/dealerships/my", kind: "route" };
    }
    return null;
  }

  // 6. Account Dashboard with allowed tabs
  if (pathname === "/dashboard") {
    const tab = parsed.searchParams.get("tab")?.trim().toLowerCase();
    if (tab && VALID_DASHBOARD_TABS.has(tab)) {
      return { href: `/dashboard?tab=${tab}`, kind: "route" };
    }
    return { href: "/dashboard?tab=overview", kind: "route" };
  }

  return null;
}

export function formatSitemapPromptSection(userRole: UserRole): string {
  const routes: string[] = [
    "- `/` — Browse Cars / Marketplace Home. Supports URL filter params: `q`, `brandId`, `modelId`, `trimId`, `minPrice`, `maxPrice`, `minYear`, `maxYear`, `maxMileage`, `fuelType` (GASOLINE|DIESEL|HYBRID|ELECTRIC|LPG), `transmission` (AUTOMATIC|SEMI_AUTOMATIC|MANUAL), `bodyType` (SEDAN|HATCHBACK|SUV|COUPE|STATION_WAGON|PICKUP), `city`, `dealerSlug`, `verifiedDealersOnly=true`, `sort` (featured|price_asc|price_desc|newest).",
    "- `/listings/<slug>` — Vehicle Advert Detail page (photos, specs, features, interactive 13-part body damage diagram, Tramer record, and seller phone contact card).",
    "- `/dealerships` — Verified Dealerships Directory (links to each showroom's cars via `/?dealerSlug=<slug>`) and the 'Apply as Dealership' upgrade option for Individual accounts.",
    "- `/listings/new` — 4-Step Sell Your Car Wizard (Step 1: Vehicle & Catalog, Step 2: Specs & Features, Step 3: 13-Part Body Damage Map & Tramer, Step 4: Photos [min 1] & Publish/Boost Checkout).",
    "- `/dashboard?tab=overview` — Account Overview & dealer application status.",
    "- `/dashboard?tab=listings` — Manage your own adverts (Draft, Pending Review, Published, Sold, Expired; edit, cancel & refund pending submission, boost, or refresh).",
    "- `/dashboard?tab=notifications` — Moderation updates, rejection feedback, and billing alerts.",
    "- `/dashboard?tab=billing` — Stripe payment history and Individual Pro / Dealer Pro subscriptions.",
    "- `/dashboard?tab=settings` — Profile info, phone number, EN/TR language, Light/Dark theme, and dealership upgrade.",
  ];

  if (userRole === UserRole.DEALER) {
    routes.push(
      "- `/dealerships/my` — Your Dealership Profile, logo upload, verification status/resubmission, and showroom inventory (available to your DEALER account).",
    );
  }

  return routes.join("\n");
}
