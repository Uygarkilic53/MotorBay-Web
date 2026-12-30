import { Prisma } from "@prisma/client";
import {
  resolveBrandLogoUrl,
  type BrandDto,
  type ExternalBrandCandidateDto,
  type ExternalCatalogBrandsQueryInput,
  type ExternalCatalogProvidersResponseDto,
  type ExternalModelCandidateDto,
  type ExternalTrimCandidateDto,
  type ModelDto,
  type ResolveCatalogSelectionInput,
  type ResolveCatalogSelectionResponseDto,
  type TrimDto,
  type UserExternalCatalogModelsQueryInput,
  type UserExternalCatalogTrimsQueryInput,
} from "@repo/shared";
import { prisma } from "../../config/prisma.js";
import { redis } from "../../config/redis.js";
import { AppError } from "../../middlewares/error-handler.js";
import {
  fetchCachedExternalBrands,
  fetchCachedExternalModels,
  fetchCachedExternalTrims,
  getCatalogProvidersInfo,
  resolveCatalogProvider,
} from "../../providers/catalog/index.js";

const TURKISH_CHAR_MAP: Record<string, string> = {
  ç: "c",
  Ç: "c",
  ğ: "g",
  Ğ: "g",
  ı: "i",
  İ: "i",
  ö: "o",
  Ö: "o",
  ş: "s",
  Ş: "s",
  ü: "u",
  Ü: "u",
};

function slugifyCatalogName(name: string): string {
  const transliterated = name.replace(
    /[çÇğĞıİöÖşŞüÜ]/g,
    (char) => TURKISH_CHAR_MAP[char] ?? char,
  );

  const slug = transliterated
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

  if (!slug) {
    throw new AppError("Invalid catalog name", 400, "INVALID_CATALOG_NAME");
  }

  return slug;
}

function trySlugifyCandidate(name: string): string | null {
  try {
    return slugifyCatalogName(name);
  } catch {
    return null;
  }
}

const CATALOG_CACHE_TTL_SECONDS = 3600;

async function readCache<T>(key: string): Promise<T | null> {
  try {
    const raw = await redis.get(key);
    if (!raw) {
      return null;
    }
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

async function writeCache(key: string, value: unknown): Promise<void> {
  try {
    await redis.set(key, JSON.stringify(value), "EX", CATALOG_CACHE_TTL_SECONDS);
  } catch {
    // Fail open if Redis is temporarily unavailable
  }
}

async function deleteCacheKey(key: string): Promise<void> {
  try {
    await redis.del(key);
  } catch {
    // Fail open if Redis is temporarily unavailable
  }
}

export async function invalidateBrandsCache(): Promise<void> {
  await deleteCacheKey("catalog:v2:brands");
}

export async function invalidateModelsCache(brandId: string): Promise<void> {
  await deleteCacheKey(`catalog:brand:${brandId}:models`);
}

export async function invalidateTrimsCache(modelId: string): Promise<void> {
  await deleteCacheKey(`catalog:model:${modelId}:trims`);
}

export async function listBrands(): Promise<BrandDto[]> {
  const cacheKey = "catalog:v2:brands";
  const cached = await readCache<BrandDto[]>(cacheKey);
  if (cached) {
    return cached;
  }

  const rows = await prisma.brand.findMany({
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      slug: true,
      logoUrl: true,
    },
  });

  const brands: BrandDto[] = rows.map((row) => ({
    id: row.id,
    name: row.name,
    slug: row.slug,
    logoUrl: resolveBrandLogoUrl(row.slug, row.logoUrl),
  }));

  await writeCache(cacheKey, brands);
  return brands;
}

export async function listModelsByBrand(brandId: string): Promise<ModelDto[]> {
  const cacheKey = `catalog:brand:${brandId}:models`;
  const cached = await readCache<ModelDto[]>(cacheKey);
  if (cached) {
    return cached;
  }

  const brand = await prisma.brand.findUnique({
    where: { id: brandId },
    select: { id: true },
  });

  if (!brand) {
    throw new AppError("Brand not found", 404, "BRAND_NOT_FOUND");
  }

  const models = await prisma.model.findMany({
    where: { brandId },
    orderBy: { name: "asc" },
    select: {
      id: true,
      brandId: true,
      name: true,
      slug: true,
    },
  });

  await writeCache(cacheKey, models);
  return models;
}

export async function listTrimsByModel(modelId: string): Promise<TrimDto[]> {
  const cacheKey = `catalog:model:${modelId}:trims`;
  const cached = await readCache<TrimDto[]>(cacheKey);
  if (cached) {
    return cached;
  }

  const model = await prisma.model.findUnique({
    where: { id: modelId },
    select: { id: true },
  });

  if (!model) {
    throw new AppError("Model not found", 404, "MODEL_NOT_FOUND");
  }

  const trims = await prisma.trim.findMany({
    where: { modelId },
    orderBy: { name: "asc" },
    select: {
      id: true,
      modelId: true,
      name: true,
      slug: true,
      defaultFuelType: true,
      defaultTransmission: true,
      defaultBodyType: true,
      yearFrom: true,
      yearTo: true,
    },
  });

  await writeCache(cacheKey, trims);
  return trims as TrimDto[];
}

export function getUserExternalCatalogProviders(): ExternalCatalogProvidersResponseDto {
  return getCatalogProvidersInfo();
}

export async function previewUserExternalCatalogBrands(
  query: ExternalCatalogBrandsQueryInput,
): Promise<{ provider: string; items: ExternalBrandCandidateDto[] }> {
  const provider = resolveCatalogProvider(query.provider);
  const [records, existingBrands] = await Promise.all([
    fetchCachedExternalBrands(provider, query.search),
    prisma.brand.findMany({
      select: {
        id: true,
        name: true,
        slug: true,
        externalSource: true,
        externalId: true,
      },
    }),
  ]);

  const bySlug = new Map(existingBrands.map((b) => [b.slug, b.id]));
  const byName = new Map(
    existingBrands.map((b) => [b.name.toLowerCase(), b.id]),
  );
  const byExternal = new Map(
    existingBrands
      .filter((b) => b.externalSource === provider.name && b.externalId)
      .map((b) => [b.externalId as string, b.id]),
  );

  const items: ExternalBrandCandidateDto[] = [];
  for (const record of records) {
    const slug = trySlugifyCandidate(record.name);
    if (!slug) continue;
    const existingId =
      byExternal.get(record.externalId) ??
      bySlug.get(slug) ??
      byName.get(record.name.toLowerCase()) ??
      null;
    items.push({
      externalId: record.externalId,
      name: record.name,
      slug,
      logoUrl: resolveBrandLogoUrl(slug),
      alreadyImported: Boolean(existingId),
      existingId,
    });
  }

  return { provider: provider.name, items };
}

export async function previewUserExternalCatalogModels(
  query: UserExternalCatalogModelsQueryInput,
): Promise<{ provider: string; items: ExternalModelCandidateDto[] }> {
  const provider = resolveCatalogProvider(query.provider);

  let dbBrandId: string | null = null;
  let brandName: string;
  let externalBrandId: string | null = query.externalBrandId ?? null;

  if (query.brandId) {
    const brand = await prisma.brand.findUnique({
      where: { id: query.brandId },
      select: {
        id: true,
        name: true,
        externalSource: true,
        externalId: true,
      },
    });
    if (!brand) {
      throw new AppError("Brand not found", 404, "BRAND_NOT_FOUND");
    }
    dbBrandId = brand.id;
    brandName = brand.name;
    externalBrandId =
      brand.externalSource === provider.name
        ? brand.externalId
        : (query.externalBrandId ?? null);
  } else {
    brandName = query.brandName!;
    const brandSlug = trySlugifyCandidate(brandName);
    const matchingBrand = await prisma.brand.findFirst({
      where: {
        OR: [
          { name: { equals: brandName, mode: "insensitive" } },
          ...(brandSlug ? [{ slug: brandSlug }] : []),
        ],
      },
      select: {
        id: true,
        externalSource: true,
        externalId: true,
      },
    });
    if (matchingBrand) {
      dbBrandId = matchingBrand.id;
      if (!externalBrandId && matchingBrand.externalSource === provider.name) {
        externalBrandId = matchingBrand.externalId;
      }
    }
  }

  const [records, existingModels] = await Promise.all([
    fetchCachedExternalModels(provider, {
      brandName,
      externalBrandId,
      search: query.search,
    }),
    dbBrandId
      ? prisma.model.findMany({
          where: { brandId: dbBrandId },
          select: {
            id: true,
            name: true,
            slug: true,
            externalSource: true,
            externalId: true,
          },
        })
      : Promise.resolve([]),
  ]);

  const bySlug = new Map(existingModels.map((m) => [m.slug, m.id]));
  const byName = new Map(
    existingModels.map((m) => [m.name.toLowerCase(), m.id]),
  );
  const byExternal = new Map(
    existingModels
      .filter((m) => m.externalSource === provider.name && m.externalId)
      .map((m) => [m.externalId as string, m.id]),
  );

  const items: ExternalModelCandidateDto[] = [];
  for (const record of records) {
    const slug = trySlugifyCandidate(record.name);
    if (!slug) continue;
    const existingId =
      byExternal.get(record.externalId) ??
      bySlug.get(slug) ??
      byName.get(record.name.toLowerCase()) ??
      null;
    items.push({
      externalId: record.externalId,
      name: record.name,
      slug,
      alreadyImported: Boolean(existingId),
      existingId,
    });
  }

  return { provider: provider.name, items };
}

export async function previewUserExternalCatalogTrims(
  query: UserExternalCatalogTrimsQueryInput,
): Promise<{
  provider: string;
  supportsTrims: boolean;
  items: ExternalTrimCandidateDto[];
}> {
  const provider = resolveCatalogProvider(query.provider);
  if (!provider.supportsTrims) {
    return {
      provider: provider.name,
      supportsTrims: false,
      items: [],
    };
  }

  let dbModelId: string | null = null;
  let brandName: string;
  let modelName: string;
  let externalModelId: string | null = query.externalModelId ?? null;

  if (query.modelId) {
    const model = await prisma.model.findUnique({
      where: { id: query.modelId },
      select: {
        id: true,
        name: true,
        externalSource: true,
        externalId: true,
        brand: { select: { name: true } },
      },
    });
    if (!model) {
      throw new AppError("Model not found", 404, "MODEL_NOT_FOUND");
    }
    dbModelId = model.id;
    brandName = model.brand.name;
    modelName = model.name;
    externalModelId =
      model.externalSource === provider.name
        ? model.externalId
        : (query.externalModelId ?? null);
  } else {
    brandName = query.brandName!;
    modelName = query.modelName!;
    const brandSlug = trySlugifyCandidate(brandName);
    const modelSlug = trySlugifyCandidate(modelName);
    const matchingBrand = await prisma.brand.findFirst({
      where: {
        OR: [
          { name: { equals: brandName, mode: "insensitive" } },
          ...(brandSlug ? [{ slug: brandSlug }] : []),
        ],
      },
      select: { id: true },
    });
    if (matchingBrand) {
      const matchingModel = await prisma.model.findFirst({
        where: {
          brandId: matchingBrand.id,
          OR: [
            { name: { equals: modelName, mode: "insensitive" } },
            ...(modelSlug ? [{ slug: modelSlug }] : []),
          ],
        },
        select: {
          id: true,
          externalSource: true,
          externalId: true,
        },
      });
      if (matchingModel) {
        dbModelId = matchingModel.id;
        if (!externalModelId && matchingModel.externalSource === provider.name) {
          externalModelId = matchingModel.externalId;
        }
      }
    }
  }

  const [records, existingTrims] = await Promise.all([
    fetchCachedExternalTrims(provider, {
      brandName,
      modelName,
      externalModelId,
      year: query.year,
      search: query.search,
    }),
    dbModelId
      ? prisma.trim.findMany({
          where: { modelId: dbModelId },
          select: {
            id: true,
            name: true,
            slug: true,
            externalSource: true,
            externalId: true,
          },
        })
      : Promise.resolve([]),
  ]);

  const bySlug = new Map(existingTrims.map((t) => [t.slug, t.id]));
  const byName = new Map(
    existingTrims.map((t) => [t.name.toLowerCase(), t.id]),
  );
  const byExternal = new Map(
    existingTrims
      .filter((t) => t.externalSource === provider.name && t.externalId)
      .map((t) => [t.externalId as string, t.id]),
  );

  const items: ExternalTrimCandidateDto[] = [];
  for (const record of records) {
    const slug = trySlugifyCandidate(record.name);
    if (!slug) continue;
    const existingId =
      byExternal.get(record.externalId) ??
      bySlug.get(slug) ??
      byName.get(record.name.toLowerCase()) ??
      null;
    items.push({
      externalId: record.externalId,
      name: record.name,
      slug,
      alreadyImported: Boolean(existingId),
      existingId,
      defaultFuelType: record.defaultFuelType,
      defaultTransmission: record.defaultTransmission,
      defaultBodyType: record.defaultBodyType,
      yearFrom: record.yearFrom,
      yearTo: record.yearTo,
    });
  }

  return {
    provider: provider.name,
    supportsTrims: true,
    items,
  };
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

async function findOrCreateBrand(
  brandInput: ResolveCatalogSelectionInput["brand"],
  provider: ResolveCatalogSelectionInput["provider"],
): Promise<{ brand: BrandDto; created: boolean }> {
  if (brandInput.id) {
    const byId = await prisma.brand.findUnique({
      where: { id: brandInput.id },
      select: { id: true, name: true, slug: true, logoUrl: true },
    });
    if (byId) {
      return {
        brand: {
          id: byId.id,
          name: byId.name,
          slug: byId.slug,
          logoUrl: resolveBrandLogoUrl(byId.slug, byId.logoUrl),
        },
        created: false,
      };
    }
  }

  const name = brandInput.name.trim();
  const slug = slugifyCatalogName(name);
  const externalSource = provider && brandInput.externalId ? provider : null;
  const externalId = externalSource ? brandInput.externalId!.trim() : null;

  const lookupExisting = () =>
    prisma.brand.findFirst({
      where: {
        OR: [
          { slug },
          { name: { equals: name, mode: "insensitive" } },
          ...(externalSource && externalId
            ? [{ externalSource, externalId }]
            : []),
        ],
      },
      select: { id: true, name: true, slug: true, logoUrl: true },
    });

  const existing = await lookupExisting();
  if (existing) {
    return {
      brand: {
        id: existing.id,
        name: existing.name,
        slug: existing.slug,
        logoUrl: resolveBrandLogoUrl(existing.slug, existing.logoUrl),
      },
      created: false,
    };
  }

  try {
    const created = await prisma.brand.create({
      data: {
        name,
        slug,
        logoUrl: brandInput.logoUrl ?? resolveBrandLogoUrl(slug),
        ...(externalSource && externalId
          ? { externalSource, externalId }
          : {}),
      },
      select: { id: true, name: true, slug: true, logoUrl: true },
    });
    return {
      brand: {
        id: created.id,
        name: created.name,
        slug: created.slug,
        logoUrl: resolveBrandLogoUrl(created.slug, created.logoUrl),
      },
      created: true,
    };
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      const winner = await lookupExisting();
      if (winner) {
        return {
          brand: {
            id: winner.id,
            name: winner.name,
            slug: winner.slug,
            logoUrl: resolveBrandLogoUrl(winner.slug, winner.logoUrl),
          },
          created: false,
        };
      }
    }
    throw error;
  }
}

async function findOrCreateModel(
  brandId: string,
  modelInput: ResolveCatalogSelectionInput["model"],
  provider: ResolveCatalogSelectionInput["provider"],
): Promise<{ model: ModelDto; created: boolean }> {
  if (modelInput.id) {
    const byId = await prisma.model.findFirst({
      where: { id: modelInput.id, brandId },
      select: { id: true, brandId: true, name: true, slug: true },
    });
    if (byId) {
      return { model: byId, created: false };
    }
  }

  const name = modelInput.name.trim();
  const slug = slugifyCatalogName(name);
  const externalSource = provider && modelInput.externalId ? provider : null;
  const externalId = externalSource ? modelInput.externalId!.trim() : null;

  const lookupExisting = () =>
    prisma.model.findFirst({
      where: {
        brandId,
        OR: [
          { slug },
          { name: { equals: name, mode: "insensitive" } },
          ...(externalSource && externalId
            ? [{ externalSource, externalId }]
            : []),
        ],
      },
      select: { id: true, brandId: true, name: true, slug: true },
    });

  const existing = await lookupExisting();
  if (existing) {
    return { model: existing, created: false };
  }

  try {
    const created = await prisma.model.create({
      data: {
        brandId,
        name,
        slug,
        ...(externalSource && externalId
          ? { externalSource, externalId }
          : {}),
      },
      select: { id: true, brandId: true, name: true, slug: true },
    });
    return { model: created, created: true };
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      const winner = await lookupExisting();
      if (winner) {
        return { model: winner, created: false };
      }
    }
    throw error;
  }
}

async function findOrCreateTrim(
  modelId: string,
  trimInput: NonNullable<ResolveCatalogSelectionInput["trim"]>,
  provider: ResolveCatalogSelectionInput["provider"],
): Promise<{ trim: TrimDto; created: boolean }> {
  const select = {
    id: true,
    modelId: true,
    name: true,
    slug: true,
    defaultFuelType: true,
    defaultTransmission: true,
    defaultBodyType: true,
    yearFrom: true,
    yearTo: true,
  } as const;

  if (trimInput.id) {
    const byId = await prisma.trim.findFirst({
      where: { id: trimInput.id, modelId },
      select,
    });
    if (byId) {
      return { trim: byId as TrimDto, created: false };
    }
  }

  const name = trimInput.name.trim();
  const slug = slugifyCatalogName(name);
  const externalSource = provider && trimInput.externalId ? provider : null;
  const externalId = externalSource ? trimInput.externalId!.trim() : null;

  const lookupExisting = () =>
    prisma.trim.findFirst({
      where: {
        modelId,
        OR: [
          { slug },
          { name: { equals: name, mode: "insensitive" } },
          ...(externalSource && externalId
            ? [{ externalSource, externalId }]
            : []),
        ],
      },
      select,
    });

  const existing = await lookupExisting();
  if (existing) {
    return { trim: existing as TrimDto, created: false };
  }

  try {
    const created = await prisma.trim.create({
      data: {
        modelId,
        name,
        slug,
        ...(externalSource && externalId
          ? { externalSource, externalId }
          : {}),
        ...(trimInput.defaultFuelType !== undefined
          ? { defaultFuelType: trimInput.defaultFuelType }
          : {}),
        ...(trimInput.defaultTransmission !== undefined
          ? { defaultTransmission: trimInput.defaultTransmission }
          : {}),
        ...(trimInput.defaultBodyType !== undefined
          ? { defaultBodyType: trimInput.defaultBodyType }
          : {}),
        ...(trimInput.yearFrom !== undefined
          ? { yearFrom: trimInput.yearFrom }
          : {}),
        ...(trimInput.yearTo !== undefined ? { yearTo: trimInput.yearTo } : {}),
      },
      select,
    });
    return { trim: created as TrimDto, created: true };
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      const winner = await lookupExisting();
      if (winner) {
        return { trim: winner as TrimDto, created: false };
      }
    }
    throw error;
  }
}

export async function resolveCatalogSelection(
  input: ResolveCatalogSelectionInput,
): Promise<ResolveCatalogSelectionResponseDto> {
  const { brand, created: brandCreated } = await findOrCreateBrand(
    input.brand,
    input.provider,
  );
  const { model, created: modelCreated } = await findOrCreateModel(
    brand.id,
    input.model,
    input.provider,
  );

  let trim: TrimDto | null = null;
  let trimCreated = false;
  if (input.trim) {
    const resolvedTrim = await findOrCreateTrim(
      model.id,
      input.trim,
      input.provider,
    );
    trim = resolvedTrim.trim;
    trimCreated = resolvedTrim.created;
  }

  const invalidations: Promise<void>[] = [];
  if (brandCreated) {
    invalidations.push(invalidateBrandsCache());
  }
  if (modelCreated) {
    invalidations.push(invalidateModelsCache(brand.id));
  }
  if (trimCreated) {
    invalidations.push(invalidateTrimsCache(model.id));
  }
  if (invalidations.length > 0) {
    await Promise.all(invalidations);
  }

  return { brand, model, trim };
}
