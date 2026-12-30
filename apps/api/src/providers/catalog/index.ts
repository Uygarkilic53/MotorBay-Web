import type {
  CatalogProviderName,
  ExternalCatalogProvidersResponseDto,
} from "@repo/shared";
import { env } from "../../config/env.js";
import { redis } from "../../config/redis.js";
import { AppError } from "../../middlewares/error-handler.js";
import { CarApiCatalogProvider } from "./carapi.provider.js";
import type {
  ExternalBrandRecord,
  ExternalModelRecord,
  ExternalTrimRecord,
  VehicleCatalogProvider,
} from "./catalog-provider.interface.js";
import { NhtsaCatalogProvider } from "./nhtsa.provider.js";

const EXTERNAL_CATALOG_CACHE_TTL_SECONDS = 21_600; // 6 hours

const providers: Record<CatalogProviderName, VehicleCatalogProvider> = {
  nhtsa: new NhtsaCatalogProvider(),
  carapi: new CarApiCatalogProvider(),
};

async function readExtCache<T>(key: string): Promise<T | null> {
  try {
    const raw = await redis.get(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

async function writeExtCache(key: string, value: unknown): Promise<void> {
  try {
    await redis.set(
      key,
      JSON.stringify(value),
      "EX",
      EXTERNAL_CATALOG_CACHE_TTL_SECONDS,
    );
  } catch {
    // Fail open if Redis is unavailable
  }
}

function normalizeKey(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

export function getCatalogProvidersInfo(): ExternalCatalogProvidersResponseDto {
  const list = Object.values(providers).map((p) => ({
    name: p.name,
    label: p.label,
    configured: p.isConfigured(),
    supportsTrims: p.supportsTrims,
    supportsSpecs: p.supportsSpecs,
    description: p.description,
  }));

  return {
    activeProvider: env.CATALOG_API_PROVIDER,
    providers: list,
  };
}

export function resolveCatalogProvider(
  requested?: CatalogProviderName,
): VehicleCatalogProvider {
  const providerName = requested ?? env.CATALOG_API_PROVIDER;
  const provider = providers[providerName];

  if (!provider) {
    throw new AppError(
      `Unsupported catalog provider "${String(providerName)}"`,
      400,
      "INVALID_CATALOG_PROVIDER",
    );
  }

  if (!provider.isConfigured()) {
    throw new AppError(
      `${provider.label} is not configured. Check your .env API credentials.`,
      400,
      "PROVIDER_NOT_CONFIGURED",
    );
  }

  return provider;
}

export async function fetchCachedExternalBrands(
  provider: VehicleCatalogProvider,
  search?: string,
): Promise<ExternalBrandRecord[]> {
  const cacheKey = `ext-catalog:v2:${provider.name}:brands`;
  let records = await readExtCache<ExternalBrandRecord[]>(cacheKey);

  if (!records) {
    records = await provider.fetchBrands();
    await writeExtCache(cacheKey, records);
  }

  const trimmed = search?.trim().toLowerCase();
  if (!trimmed) {
    return records;
  }

  return records.filter((item) => item.name.toLowerCase().includes(trimmed));
}

export async function fetchCachedExternalModels(
  provider: VehicleCatalogProvider,
  params: {
    brandName: string;
    externalBrandId?: string | null;
    search?: string;
  },
): Promise<ExternalModelRecord[]> {
  const cacheKey = `ext-catalog:v2:${provider.name}:models:${normalizeKey(params.brandName)}`;
  let records = await readExtCache<ExternalModelRecord[]>(cacheKey);

  if (!records) {
    records = await provider.fetchModels({
      brandName: params.brandName,
      externalBrandId: params.externalBrandId,
    });
    await writeExtCache(cacheKey, records);
  }

  const trimmed = params.search?.trim().toLowerCase();
  if (!trimmed) {
    return records;
  }

  return records.filter((item) => item.name.toLowerCase().includes(trimmed));
}

export async function fetchCachedExternalTrims(
  provider: VehicleCatalogProvider,
  params: {
    brandName: string;
    modelName: string;
    externalModelId?: string | null;
    year?: number;
    search?: string;
  },
): Promise<ExternalTrimRecord[]> {
  if (!provider.supportsTrims) {
    return [];
  }

  const cacheKey = `ext-catalog:v3:${provider.name}:trims:${normalizeKey(params.brandName)}:${normalizeKey(params.modelName)}:${params.year ?? "all"}`;
  let records = await readExtCache<ExternalTrimRecord[]>(cacheKey);

  if (!records) {
    records = await provider.fetchTrims({
      brandName: params.brandName,
      modelName: params.modelName,
      externalModelId: params.externalModelId,
      year: params.year,
    });
    await writeExtCache(cacheKey, records);
  }

  const trimmed = params.search?.trim().toLowerCase();
  if (!trimmed) {
    return records;
  }

  return records.filter((item) => item.name.toLowerCase().includes(trimmed));
}

export type {
  ExternalBrandRecord,
  ExternalModelRecord,
  ExternalTrimRecord,
  VehicleCatalogProvider,
} from "./catalog-provider.interface.js";
