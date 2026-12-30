import { BodyType, FuelType, Transmission } from "@repo/shared";
import { env } from "../../config/env.js";
import { redis } from "../../config/redis.js";
import { AppError } from "../../middlewares/error-handler.js";
import type {
  ExternalBrandRecord,
  ExternalModelRecord,
  ExternalTrimRecord,
  VehicleCatalogProvider,
} from "./catalog-provider.interface.js";

const CARAPI_BASE_URL = "https://carapi.app/api";
const CARAPI_JWT_CACHE_KEY = "ext-catalog:v2:carapi:jwt";
const REQUEST_TIMEOUT_MS = 10_000;

const PRESERVED_UPPERCASE_BRANDS = new Set([
  "BMW",
  "BYD",
  "GMC",
  "MG",
]);

function normalizeBrandName(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, " ");
  if (!cleaned) return "";

  return cleaned
    .split(" ")
    .map((word) => {
      const upper = word.toUpperCase();
      if (PRESERVED_UPPERCASE_BRANDS.has(upper)) {
        return upper;
      }
      if (word === word.toUpperCase() && word.length > 2) {
        return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
      }
      return word;
    })
    .join(" ");
}

function mapFuelType(raw: unknown): FuelType | null {
  if (typeof raw !== "string") return null;
  const val = raw.toLowerCase();
  if (
    val.includes("electric") &&
    !val.includes("gas") &&
    !val.includes("hybrid")
  ) {
    return FuelType.ELECTRIC;
  }
  if (val.includes("hybrid") || val.includes("gas/electric") || val.includes("phev")) {
    return FuelType.HYBRID;
  }
  if (val.includes("diesel")) {
    return FuelType.DIESEL;
  }
  if (val.includes("lpg") || val.includes("propane")) {
    return FuelType.LPG;
  }
  if (
    val.includes("gas") ||
    val.includes("petrol") ||
    val.includes("unleaded") ||
    val.includes("flex") ||
    /\b\d+\.\d+l\b/i.test(val) ||
    /\b\d+cyl\b/i.test(val)
  ) {
    return FuelType.GASOLINE;
  }
  return null;
}

function mapTransmission(raw: unknown): Transmission | null {
  if (typeof raw !== "string") return null;
  const val = raw.toLowerCase();
  if (val.includes("manual") && !val.includes("automated manual")) {
    return Transmission.MANUAL;
  }
  if (/\b\d+m\b/i.test(val)) {
    return Transmission.MANUAL;
  }
  if (
    /\b\d+am\b/i.test(val) ||
    val.includes("dual-clutch") ||
    val.includes("dual clutch") ||
    val.includes("dsg") ||
    val.includes("semi") ||
    val.includes("automated manual")
  ) {
    return Transmission.SEMI_AUTOMATIC;
  }
  if (
    /\b\d+a\b/i.test(val) ||
    val.includes("cvt") ||
    /\b\d*dd\b/i.test(val) ||
    val.includes("auto")
  ) {
    return Transmission.AUTOMATIC;
  }
  return null;
}

function mapBodyType(raw: unknown): BodyType | null {
  if (typeof raw !== "string") return null;
  const val = raw.toLowerCase();
  if (val.includes("suv") || val.includes("crossover")) return BodyType.SUV;
  if (val.includes("sedan") || val.includes("saloon")) return BodyType.SEDAN;
  if (val.includes("hatchback") || val.includes("hatch")) {
    return BodyType.HATCHBACK;
  }
  if (val.includes("coupe") || val.includes("convertible")) {
    return BodyType.COUPE;
  }
  if (val.includes("wagon") || val.includes("estate")) {
    return BodyType.STATION_WAGON;
  }
  if (
    val.includes("pickup") ||
    val.includes("truck") ||
    val.includes("crew cab") ||
    val.includes("extended cab") ||
    val.includes("regular cab")
  ) {
    return BodyType.PICKUP;
  }
  return null;
}

interface CarApiListResponse<T> {
  data?: T[];
}

interface CarApiTrimV2Row {
  id?: number;
  year?: number;
  model?: string;
  series?: string;
  submodel?: string;
  trim?: string;
  name?: string;
  description?: string;
}

export class CarApiCatalogProvider implements VehicleCatalogProvider {
  readonly name = "carapi" as const;
  readonly label = "CarAPI.app (Brands, Models & Trims)";
  readonly description =
    "Clean REST v2 catalog with consumer brands, models, trims, and specs. Free 2015–2020 dataset works with no key; set CARAPI_TOKEN & CARAPI_SECRET for all years.";
  readonly supportsTrims = true;
  readonly supportsSpecs = true;

  isConfigured(): boolean {
    return true;
  }

  private hasCredentials(): boolean {
    return Boolean(env.CARAPI_TOKEN && env.CARAPI_SECRET);
  }

  private async getAuthToken(): Promise<string | null> {
    if (!this.hasCredentials()) {
      return null;
    }

    try {
      const cached = await redis.get(CARAPI_JWT_CACHE_KEY);
      if (cached) {
        return cached;
      }
    } catch {
      // Fail open if Redis unavailable
    }

    let response: Response;
    try {
      response = await fetch(`${CARAPI_BASE_URL}/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "text/plain",
        },
        body: JSON.stringify({
          api_token: env.CARAPI_TOKEN,
          api_secret: env.CARAPI_SECRET,
        }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      throw new AppError(
        `CarAPI authentication failed: ${error instanceof Error ? error.message : "network error"}`,
        502,
        "CATALOG_PROVIDER_UNAVAILABLE",
      );
    }

    if (!response.ok) {
      throw new AppError(
        `CarAPI authentication returned status ${response.status}`,
        502,
        "CATALOG_PROVIDER_UNAVAILABLE",
      );
    }

    const token = (await response.text()).trim();
    if (token) {
      try {
        await redis.set(CARAPI_JWT_CACHE_KEY, token, "EX", 3600);
      } catch {
        // Ignore Redis cache write error
      }
    }
    return token || null;
  }

  private async fetchJson<T>(path: string): Promise<T> {
    const token = await this.getAuthToken();
    const headers: Record<string, string> = {
      Accept: "application/json",
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    let response: Response;
    try {
      response = await fetch(`${CARAPI_BASE_URL}${path}`, {
        method: "GET",
        headers,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      throw new AppError(
        `CarAPI service is unreachable: ${error instanceof Error ? error.message : "network error"}`,
        502,
        "CATALOG_PROVIDER_UNAVAILABLE",
      );
    }

    if (!response.ok) {
      throw new AppError(
        `CarAPI returned status ${response.status}`,
        502,
        "CATALOG_PROVIDER_UNAVAILABLE",
      );
    }

    return (await response.json()) as T;
  }

  async fetchBrands(): Promise<ExternalBrandRecord[]> {
    const data = await this.fetchJson<
      CarApiListResponse<{ id?: number; name?: string }>
    >("/makes/v2?limit=500");

    const seen = new Set<string>();
    const results: ExternalBrandRecord[] = [];
    for (const row of data.data ?? []) {
      if (!row.name || row.id === undefined) continue;
      const name = normalizeBrandName(row.name);
      if (!name) continue;
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      results.push({ externalId: String(row.id), name });
    }

    return results.sort((a, b) => a.name.localeCompare(b.name));
  }

  async fetchModels(params: {
    brandName: string;
  }): Promise<ExternalModelRecord[]> {
    const yearSuffix = this.hasCredentials() ? "" : "&year=2020";
    const data = await this.fetchJson<
      CarApiListResponse<{ id?: number; name?: string }>
    >(
      `/models/v2?make=${encodeURIComponent(params.brandName)}&limit=500${yearSuffix}`,
    );

    const seen = new Set<string>();
    const results: ExternalModelRecord[] = [];
    for (const row of data.data ?? []) {
      const name = row.name?.trim();
      if (!name || row.id === undefined) continue;
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      results.push({ externalId: String(row.id), name });
    }

    return results.sort((a, b) => a.name.localeCompare(b.name));
  }

  async fetchTrims(params: {
    brandName: string;
    modelName: string;
    year?: number;
  }): Promise<ExternalTrimRecord[]> {
    const targetYear = params.year ?? 2020;
    const data = await this.fetchJson<CarApiListResponse<CarApiTrimV2Row>>(
      `/trims/v2?make=${encodeURIComponent(params.brandName)}&model=${encodeURIComponent(params.modelName)}&year=${targetYear}&limit=200`,
    );

    const seen = new Set<string>();
    const results: ExternalTrimRecord[] = [];

    for (const row of data.data ?? []) {
      let rawName = (
        row.trim ||
        row.submodel ||
        row.name ||
        row.description ||
        ""
      ).trim();

      if (!rawName || row.id === undefined) continue;

      if (
        row.series &&
        row.series.trim().length > 0 &&
        row.series.trim().toLowerCase() !== params.modelName.trim().toLowerCase() &&
        !rawName.toLowerCase().startsWith(row.series.trim().toLowerCase())
      ) {
        const seriesTrimmed = row.series.trim();
        const seriesLower = seriesTrimmed.toLowerCase();
        const rawLower = rawName.toLowerCase();
        if (seriesLower.endsWith(` ${rawLower}`)) {
          rawName = seriesTrimmed;
        } else if (rawLower.startsWith(`${seriesLower.split(" ").pop() ?? ""} `)) {
          rawName = `${seriesTrimmed} ${rawName.slice(rawName.indexOf(" ") + 1)}`;
        } else {
          rawName = `${seriesTrimmed} ${rawName}`;
        }
      }

      const key = rawName.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);

      const desc = row.description ?? rawName;
      const year = typeof row.year === "number" ? row.year : targetYear;

      results.push({
        externalId: String(row.id),
        name: rawName,
        defaultFuelType: mapFuelType(desc),
        defaultTransmission: mapTransmission(desc),
        defaultBodyType: mapBodyType(desc),
        yearFrom: year,
        yearTo: year,
      });
    }

    return results.sort((a, b) => a.name.localeCompare(b.name));
  }
}
