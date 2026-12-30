import { AppError } from "../../middlewares/error-handler.js";
import type {
  ExternalBrandRecord,
  ExternalModelRecord,
  ExternalTrimRecord,
  VehicleCatalogProvider,
} from "./catalog-provider.interface.js";

const NHTSA_BASE_URL = "https://vpic.nhtsa.dot.gov/api/vehicles";
const REQUEST_TIMEOUT_MS = 10_000;

const KNOWN_UPPERCASE_WORDS = new Set([
  "BMW",
  "BYD",
  "DS",
  "FIAT",
  "GMC",
  "JEEP",
  "KIA",
  "MG",
  "MINI",
  "RAM",
  "SEAT",
  "SRT",
  "VW",
]);

function normalizeDisplayName(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, " ");
  if (!cleaned) {
    return "";
  }

  return cleaned
    .split(" ")
    .map((word) =>
      word
        .split("-")
        .map((segment) => {
          const upper = segment.toUpperCase();
          if (KNOWN_UPPERCASE_WORDS.has(upper)) {
            return upper === "JEEP"
              ? "Jeep"
              : upper === "MINI"
                ? "Mini"
                : upper === "FIAT"
                  ? "Fiat"
                  : upper === "KIA"
                    ? "Kia"
                    : upper === "SEAT"
                      ? "Seat"
                      : upper === "RAM"
                        ? "Ram"
                        : upper;
          }
          if (/^[A-Z0-9]{1,2}$/.test(upper)) {
            return upper;
          }
          if (segment === segment.toUpperCase() && segment.length > 2) {
            return (
              segment.charAt(0).toUpperCase() + segment.slice(1).toLowerCase()
            );
          }
          return segment;
        })
        .join("-"),
    )
    .join(" ");
}

interface NhtsaMakeRow {
  MakeId?: number;
  MakeName?: string;
}

interface NhtsaModelRow {
  Model_ID?: number;
  Model_Name?: string;
}

export class NhtsaCatalogProvider implements VehicleCatalogProvider {
  readonly name = "nhtsa" as const;
  readonly label = "NHTSA vPIC (Free)";
  readonly description =
    "Free unlimited US government vehicle database. Imports brands and models (no API key required).";
  readonly supportsTrims = false;
  readonly supportsSpecs = false;

  isConfigured(): boolean {
    return true;
  }

  private async fetchJson<T>(url: string): Promise<T> {
    let response: Response;
    try {
      response = await fetch(url, {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      throw new AppError(
        `NHTSA vPIC catalog service is unreachable: ${error instanceof Error ? error.message : "network error"}`,
        502,
        "CATALOG_PROVIDER_UNAVAILABLE",
      );
    }

    if (!response.ok) {
      throw new AppError(
        `NHTSA vPIC returned status ${response.status}`,
        502,
        "CATALOG_PROVIDER_UNAVAILABLE",
      );
    }

    return (await response.json()) as T;
  }

  async fetchBrands(): Promise<ExternalBrandRecord[]> {
    const data = await this.fetchJson<{ Results?: NhtsaMakeRow[] }>(
      `${NHTSA_BASE_URL}/GetMakesForVehicleType/car?format=json`,
    );

    const seen = new Set<string>();
    const results: ExternalBrandRecord[] = [];

    for (const row of data.Results ?? []) {
      if (!row.MakeName || row.MakeId === undefined) {
        continue;
      }
      const name = normalizeDisplayName(row.MakeName);
      if (!name) {
        continue;
      }
      const dedupeKey = name.toLowerCase();
      if (seen.has(dedupeKey)) {
        continue;
      }
      seen.add(dedupeKey);
      results.push({
        externalId: String(row.MakeId),
        name,
      });
    }

    return results.sort((a, b) => a.name.localeCompare(b.name));
  }

  async fetchModels(params: {
    brandName: string;
    externalBrandId?: string | null;
  }): Promise<ExternalModelRecord[]> {
    const endpoint =
      params.externalBrandId && /^\d+$/.test(params.externalBrandId)
        ? `${NHTSA_BASE_URL}/GetModelsForMakeId/${params.externalBrandId}?format=json`
        : `${NHTSA_BASE_URL}/GetModelsForMake/${encodeURIComponent(params.brandName)}?format=json`;

    const data = await this.fetchJson<{ Results?: NhtsaModelRow[] }>(endpoint);

    const seen = new Set<string>();
    const results: ExternalModelRecord[] = [];

    for (const row of data.Results ?? []) {
      if (!row.Model_Name || row.Model_ID === undefined) {
        continue;
      }
      const name = normalizeDisplayName(row.Model_Name);
      if (!name) {
        continue;
      }
      const dedupeKey = name.toLowerCase();
      if (seen.has(dedupeKey)) {
        continue;
      }
      seen.add(dedupeKey);
      results.push({
        externalId: String(row.Model_ID),
        name,
      });
    }

    return results.sort((a, b) => a.name.localeCompare(b.name));
  }

  async fetchTrims(): Promise<ExternalTrimRecord[]> {
    return [];
  }
}
