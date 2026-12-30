"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  FIELD_LIMITS,
  resolveBrandLogoUrl,
  type BodyType,
  type BrandDto,
  type CatalogProviderInfoDto,
  type CatalogProviderName,
  type ExternalBrandCandidateDto,
  type ExternalModelCandidateDto,
  type ExternalTrimCandidateDto,
  type FuelType,
  type ModelDto,
  type ResolveCatalogSelectionInput,
  type Transmission,
  type TrimDto,
} from "@repo/shared";
import {
  Check,
  ChevronRight,
  Info,
  Plus,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { LoadingSpinner } from "@/components/loading-spinner";
import { catalogApi } from "@/lib/api";
import {
  getBodyTypeLabel,
  getFuelTypeLabel,
  getTransmissionLabel,
} from "@/lib/format";
import { useI18n } from "@/providers/auth-provider";

export interface CatalogBrandSelection {
  id?: string;
  name: string;
  slug: string;
  logoUrl?: string | null;
  externalId?: string | null;
  externalSource?: CatalogProviderName | null;
}

export interface CatalogModelSelection {
  id?: string;
  name: string;
  slug: string;
  externalId?: string | null;
  externalSource?: CatalogProviderName | null;
}

export interface CatalogTrimSelection {
  id?: string;
  name: string;
  slug: string;
  externalId?: string | null;
  externalSource?: CatalogProviderName | null;
  defaultFuelType?: FuelType | null;
  defaultTransmission?: Transmission | null;
  defaultBodyType?: BodyType | null;
  yearFrom?: number | null;
  yearTo?: number | null;
}

export interface VehicleCatalogSelection {
  provider: CatalogProviderName;
  brand: CatalogBrandSelection | null;
  model: CatalogModelSelection | null;
  trim: CatalogTrimSelection | null;
}

export interface TrimSpecPrefill {
  fuelType?: FuelType | null;
  transmission?: Transmission | null;
  bodyType?: BodyType | null;
}

interface VehicleCatalogPickerProps {
  value: VehicleCatalogSelection;
  onChange: (next: VehicleCatalogSelection) => void;
  onTrimSpecsPrefill?: (specs: TrimSpecPrefill) => void;
  compact?: boolean;
}

interface MergedBrandItem {
  key: string;
  id?: string;
  name: string;
  slug: string;
  logoUrl: string;
  externalId?: string | null;
  externalSource?: CatalogProviderName | null;
  inCatalog: boolean;
}

interface MergedModelItem {
  key: string;
  id?: string;
  name: string;
  slug: string;
  externalId?: string | null;
  externalSource?: CatalogProviderName | null;
  inCatalog: boolean;
}

interface MergedTrimItem {
  key: string;
  id?: string;
  name: string;
  slug: string;
  externalId?: string | null;
  externalSource?: CatalogProviderName | null;
  defaultFuelType?: FuelType | null;
  defaultTransmission?: Transmission | null;
  defaultBodyType?: BodyType | null;
  yearFrom?: number | null;
  yearTo?: number | null;
  inCatalog: boolean;
}

const TURKISH_MAP: Record<string, string> = {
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

function makeLocalSlug(raw: string): string {
  const transliterated = raw.replace(
    /[çÇğĞıİöÖşŞüÜ]/g,
    (ch) => TURKISH_MAP[ch] ?? ch,
  );
  return transliterated
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function needsCatalogResolve(
  selection: VehicleCatalogSelection,
): boolean {
  if (!selection.brand || !selection.model) return false;
  if (!selection.brand.id) return true;
  if (!selection.model.id) return true;
  if (selection.trim && !selection.trim.id) return true;
  return false;
}

export function buildResolveCatalogPayload(
  selection: VehicleCatalogSelection,
): ResolveCatalogSelectionInput | null {
  if (!selection.brand || !selection.model) return null;

  return {
    provider: selection.provider,
    brand: {
      ...(selection.brand.id ? { id: selection.brand.id } : {}),
      name: selection.brand.name,
      ...(selection.brand.externalId
        ? { externalId: selection.brand.externalId }
        : {}),
      ...(selection.brand.logoUrl ? { logoUrl: selection.brand.logoUrl } : {}),
    },
    model: {
      ...(selection.model.id ? { id: selection.model.id } : {}),
      name: selection.model.name,
      ...(selection.model.externalId
        ? { externalId: selection.model.externalId }
        : {}),
    },
    trim: selection.trim
      ? {
          ...(selection.trim.id ? { id: selection.trim.id } : {}),
          name: selection.trim.name,
          ...(selection.trim.externalId
            ? { externalId: selection.trim.externalId }
            : {}),
          defaultFuelType: selection.trim.defaultFuelType ?? null,
          defaultTransmission: selection.trim.defaultTransmission ?? null,
          defaultBodyType: selection.trim.defaultBodyType ?? null,
          yearFrom: selection.trim.yearFrom ?? null,
          yearTo: selection.trim.yearTo ?? null,
        }
      : null,
  };
}

export function VehicleCatalogPicker({
  value,
  onChange,
  onTrimSpecsPrefill,
  compact = false,
}: VehicleCatalogPickerProps) {
  const { language, dict, fmt } = useI18n();
  const cp = dict.listingForm.catalogPicker;

  const [providers, setProviders] = useState<CatalogProviderInfoDto[]>([]);
  const [providersReady, setProvidersReady] = useState(false);

  const [dbBrands, setDbBrands] = useState<BrandDto[]>([]);
  const [extBrands, setExtBrands] = useState<ExternalBrandCandidateDto[]>([]);
  const [loadingDbBrands, setLoadingDbBrands] = useState(true);
  const [loadingExtBrands, setLoadingExtBrands] = useState(false);
  const [extBrandsError, setExtBrandsError] = useState(false);

  const [dbModels, setDbModels] = useState<ModelDto[]>([]);
  const [extModels, setExtModels] = useState<ExternalModelCandidateDto[]>([]);
  const [loadingDbModels, setLoadingDbModels] = useState(false);
  const [loadingExtModels, setLoadingExtModels] = useState(false);
  const [extModelsError, setExtModelsError] = useState(false);

  const [dbTrims, setDbTrims] = useState<TrimDto[]>([]);
  const [extTrims, setExtTrims] = useState<ExternalTrimCandidateDto[]>([]);
  const [extTrimsSupported, setExtTrimsSupported] = useState(true);
  const [loadingDbTrims, setLoadingDbTrims] = useState(false);
  const [loadingExtTrims, setLoadingExtTrims] = useState(false);
  const [extTrimsError, setExtTrimsError] = useState(false);

  const [brandSearch, setBrandSearch] = useState("");
  const [modelSearch, setModelSearch] = useState("");
  const [trimSearch, setTrimSearch] = useState("");

  const [showCustomBrand, setShowCustomBrand] = useState(false);
  const [showCustomModel, setShowCustomModel] = useState(false);
  const [showCustomTrim, setShowCustomTrim] = useState(false);

  const [customBrandName, setCustomBrandName] = useState("");
  const [customModelName, setCustomModelName] = useState("");
  const [customTrimName, setCustomTrimName] = useState("");

  const provider = value.provider;
  const selectedBrand = value.brand;
  const selectedModel = value.model;
  const selectedTrim = value.trim;

  const selectedBrandId = selectedBrand?.id ?? null;
  const selectedBrandName = selectedBrand?.name ?? null;
  const selectedBrandExternalIdForProvider =
    selectedBrand && selectedBrand.externalSource === provider
      ? (selectedBrand.externalId ?? undefined)
      : undefined;

  const selectedModelId = selectedModel?.id ?? null;
  const selectedModelName = selectedModel?.name ?? null;
  const selectedModelExternalIdForProvider =
    selectedModel && selectedModel.externalSource === provider
      ? (selectedModel.externalId ?? undefined)
      : undefined;

  const valueRef = useRef(value);
  valueRef.current = value;

  // Load providers once on mount
  useEffect(() => {
    let active = true;
    catalogApi
      .externalProviders()
      .then((res) => {
        if (!active) return;
        setProviders(res.providers);
        if (res.activeProvider && res.activeProvider !== valueRef.current.provider) {
          onChange({
            ...valueRef.current,
            provider: res.activeProvider,
          });
        }
      })
      .catch(() => {
        // Fallback to default provider silently
      })
      .finally(() => {
        if (active) setProvidersReady(true);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load DB brands once
  useEffect(() => {
    let active = true;
    setLoadingDbBrands(true);
    catalogApi
      .brands()
      .then((res) => {
        if (active) setDbBrands(res.brands);
      })
      .catch(() => {
        if (active) setDbBrands([]);
      })
      .finally(() => {
        if (active) setLoadingDbBrands(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Load external brands when provider is ready or changes
  useEffect(() => {
    if (!providersReady) return;
    let active = true;
    setLoadingExtBrands(true);
    setExtBrandsError(false);
    catalogApi
      .externalBrands({ provider })
      .then((res) => {
        if (active) setExtBrands(res.items);
      })
      .catch(() => {
        if (active) {
          setExtBrands([]);
          setExtBrandsError(true);
        }
      })
      .finally(() => {
        if (active) setLoadingExtBrands(false);
      });
    return () => {
      active = false;
    };
  }, [providersReady, provider]);

  // Load DB models when a saved brand is selected
  useEffect(() => {
    if (!selectedBrandId) {
      setDbModels([]);
      setLoadingDbModels(false);
      return;
    }
    let active = true;
    setLoadingDbModels(true);
    catalogApi
      .models(selectedBrandId)
      .then((res) => {
        if (active) setDbModels(res.models);
      })
      .catch(() => {
        if (active) setDbModels([]);
      })
      .finally(() => {
        if (active) setLoadingDbModels(false);
      });
    return () => {
      active = false;
    };
  }, [selectedBrandId]);

  // Load external models when any brand is selected
  useEffect(() => {
    if (!providersReady || (!selectedBrandId && !selectedBrandName)) {
      setExtModels([]);
      setExtModelsError(false);
      setLoadingExtModels(false);
      return;
    }
    let active = true;
    setLoadingExtModels(true);
    setExtModelsError(false);
    catalogApi
      .externalModels({
        provider,
        ...(selectedBrandId
          ? { brandId: selectedBrandId }
          : { brandName: selectedBrandName ?? undefined }),
        ...(selectedBrandExternalIdForProvider
          ? { externalBrandId: selectedBrandExternalIdForProvider }
          : {}),
      })
      .then((res) => {
        if (active) setExtModels(res.items);
      })
      .catch(() => {
        if (active) {
          setExtModels([]);
          setExtModelsError(true);
        }
      })
      .finally(() => {
        if (active) setLoadingExtModels(false);
      });
    return () => {
      active = false;
    };
  }, [
    providersReady,
    provider,
    selectedBrandId,
    selectedBrandName,
    selectedBrandExternalIdForProvider,
  ]);

  // Load DB trims when a saved model is selected
  useEffect(() => {
    if (!selectedModelId) {
      setDbTrims([]);
      setLoadingDbTrims(false);
      return;
    }
    let active = true;
    setLoadingDbTrims(true);
    catalogApi
      .trims(selectedModelId)
      .then((res) => {
        if (active) setDbTrims(res.trims);
      })
      .catch(() => {
        if (active) setDbTrims([]);
      })
      .finally(() => {
        if (active) setLoadingDbTrims(false);
      });
    return () => {
      active = false;
    };
  }, [selectedModelId]);

  // Load external trims when any model is selected
  useEffect(() => {
    if (
      !providersReady ||
      (!selectedModelId && (!selectedBrandName || !selectedModelName))
    ) {
      setExtTrims([]);
      setExtTrimsError(false);
      setExtTrimsSupported(true);
      setLoadingExtTrims(false);
      return;
    }
    let active = true;
    setLoadingExtTrims(true);
    setExtTrimsError(false);
    catalogApi
      .externalTrims({
        provider,
        ...(selectedModelId
          ? { modelId: selectedModelId }
          : {
              brandName: selectedBrandName ?? undefined,
              modelName: selectedModelName ?? undefined,
            }),
        ...(selectedModelExternalIdForProvider
          ? { externalModelId: selectedModelExternalIdForProvider }
          : {}),
      })
      .then((res) => {
        if (!active) return;
        setExtTrimsSupported(res.supportsTrims);
        setExtTrims(res.items);
      })
      .catch(() => {
        if (active) {
          setExtTrims([]);
          setExtTrimsError(true);
        }
      })
      .finally(() => {
        if (active) setLoadingExtTrims(false);
      });
    return () => {
      active = false;
    };
  }, [
    providersReady,
    provider,
    selectedBrandName,
    selectedModelId,
    selectedModelName,
    selectedModelExternalIdForProvider,
  ]);

  // Merge DB + external brands (DB takes priority)
  const mergedBrands = useMemo<MergedBrandItem[]>(() => {
    const map = new Map<string, MergedBrandItem>();
    const slugs = new Set<string>();
    const extByKey = new Map<string, ExternalBrandCandidateDto>();

    for (const item of extBrands) {
      extByKey.set(item.slug, item);
      extByKey.set(item.name.toLowerCase(), item);
    }

    for (const b of dbBrands) {
      const extMatch = extByKey.get(b.slug) ?? extByKey.get(b.name.toLowerCase());
      const entry: MergedBrandItem = {
        key: `db-${b.id}`,
        id: b.id,
        name: b.name,
        slug: b.slug,
        logoUrl: resolveBrandLogoUrl(b.slug, b.logoUrl),
        externalId: extMatch?.externalId ?? null,
        externalSource: extMatch ? provider : null,
        inCatalog: true,
      };
      map.set(b.name.toLowerCase(), entry);
      slugs.add(b.slug);
    }

    for (const ext of extBrands) {
      const lower = ext.name.toLowerCase();
      if (map.has(lower) || slugs.has(ext.slug)) continue;
      map.set(lower, {
        key: `ext-${provider}-${ext.externalId}-${ext.slug}`,
        id: ext.existingId ?? undefined,
        name: ext.name,
        slug: ext.slug,
        logoUrl: ext.logoUrl || resolveBrandLogoUrl(ext.slug),
        externalId: ext.externalId,
        externalSource: provider,
        inCatalog: Boolean(ext.existingId),
      });
      slugs.add(ext.slug);
    }

    return Array.from(map.values()).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
  }, [dbBrands, extBrands, provider]);

  // Merge DB + external models (DB takes priority)
  const mergedModels = useMemo<MergedModelItem[]>(() => {
    const map = new Map<string, MergedModelItem>();
    const slugs = new Set<string>();
    const extByKey = new Map<string, ExternalModelCandidateDto>();

    for (const item of extModels) {
      extByKey.set(item.slug, item);
      extByKey.set(item.name.toLowerCase(), item);
    }

    for (const m of dbModels) {
      const extMatch = extByKey.get(m.slug) ?? extByKey.get(m.name.toLowerCase());
      map.set(m.name.toLowerCase(), {
        key: `db-${m.id}`,
        id: m.id,
        name: m.name,
        slug: m.slug,
        externalId: extMatch?.externalId ?? null,
        externalSource: extMatch ? provider : null,
        inCatalog: true,
      });
      slugs.add(m.slug);
    }

    for (const ext of extModels) {
      const lower = ext.name.toLowerCase();
      if (map.has(lower) || slugs.has(ext.slug)) continue;
      map.set(lower, {
        key: `ext-${provider}-${ext.externalId}-${ext.slug}`,
        id: ext.existingId ?? undefined,
        name: ext.name,
        slug: ext.slug,
        externalId: ext.externalId,
        externalSource: provider,
        inCatalog: Boolean(ext.existingId),
      });
      slugs.add(ext.slug);
    }

    return Array.from(map.values()).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
  }, [dbModels, extModels, provider]);

  // Merge DB + external trims (DB takes priority)
  const mergedTrims = useMemo<MergedTrimItem[]>(() => {
    const map = new Map<string, MergedTrimItem>();
    const slugs = new Set<string>();
    const extByKey = new Map<string, ExternalTrimCandidateDto>();

    for (const item of extTrims) {
      extByKey.set(item.slug, item);
      extByKey.set(item.name.toLowerCase(), item);
    }

    for (const t of dbTrims) {
      const extMatch = extByKey.get(t.slug) ?? extByKey.get(t.name.toLowerCase());
      map.set(t.name.toLowerCase(), {
        key: `db-${t.id}`,
        id: t.id,
        name: t.name,
        slug: t.slug,
        externalId: extMatch?.externalId ?? null,
        externalSource: extMatch ? provider : null,
        defaultFuelType: t.defaultFuelType ?? extMatch?.defaultFuelType ?? null,
        defaultTransmission:
          t.defaultTransmission ?? extMatch?.defaultTransmission ?? null,
        defaultBodyType: t.defaultBodyType ?? extMatch?.defaultBodyType ?? null,
        yearFrom: t.yearFrom ?? extMatch?.yearFrom ?? null,
        yearTo: t.yearTo ?? extMatch?.yearTo ?? null,
        inCatalog: true,
      });
      slugs.add(t.slug);
    }

    for (const ext of extTrims) {
      const lower = ext.name.toLowerCase();
      if (map.has(lower) || slugs.has(ext.slug)) continue;
      map.set(lower, {
        key: `ext-${provider}-${ext.externalId}-${ext.slug}`,
        id: ext.existingId ?? undefined,
        name: ext.name,
        slug: ext.slug,
        externalId: ext.externalId,
        externalSource: provider,
        defaultFuelType: ext.defaultFuelType,
        defaultTransmission: ext.defaultTransmission,
        defaultBodyType: ext.defaultBodyType,
        yearFrom: ext.yearFrom,
        yearTo: ext.yearTo,
        inCatalog: Boolean(ext.existingId),
      });
      slugs.add(ext.slug);
    }

    return Array.from(map.values()).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
  }, [dbTrims, extTrims, provider]);

  // Filtered lists
  const filteredBrands = useMemo(() => {
    const q = brandSearch.trim().toLowerCase();
    return q
      ? mergedBrands.filter((b) => b.name.toLowerCase().includes(q))
      : mergedBrands;
  }, [mergedBrands, brandSearch]);

  const filteredModels = useMemo(() => {
    const q = modelSearch.trim().toLowerCase();
    return q
      ? mergedModels.filter((m) => m.name.toLowerCase().includes(q))
      : mergedModels;
  }, [mergedModels, modelSearch]);

  const filteredTrims = useMemo(() => {
    const q = trimSearch.trim().toLowerCase();
    return q
      ? mergedTrims.filter((t) => t.name.toLowerCase().includes(q))
      : mergedTrims;
  }, [mergedTrims, trimSearch]);

  function handleProviderChange(nextProvider: CatalogProviderName) {
    if (nextProvider === provider) return;
    onChange({
      ...value,
      provider: nextProvider,
    });
  }

  function selectBrand(brand: MergedBrandItem) {
    setModelSearch("");
    setTrimSearch("");
    setShowCustomModel(false);
    setShowCustomTrim(false);
    onChange({
      provider,
      brand: {
        ...(brand.id ? { id: brand.id } : {}),
        name: brand.name,
        slug: brand.slug,
        logoUrl: brand.logoUrl,
        externalId: brand.externalId ?? null,
        externalSource: brand.externalSource ?? null,
      },
      model: null,
      trim: null,
    });
  }

  function selectModel(model: MergedModelItem) {
    setTrimSearch("");
    setShowCustomTrim(false);
    onChange({
      ...value,
      model: {
        ...(model.id ? { id: model.id } : {}),
        name: model.name,
        slug: model.slug,
        externalId: model.externalId ?? null,
        externalSource: model.externalSource ?? null,
      },
      trim: null,
    });
  }

  function toggleTrim(trim: MergedTrimItem) {
    const isSame =
      selectedTrim &&
      ((trim.id && selectedTrim.id === trim.id) ||
        selectedTrim.slug === trim.slug ||
        selectedTrim.name.toLowerCase() === trim.name.toLowerCase());

    if (isSame) {
      onChange({
        ...value,
        trim: null,
      });
      return;
    }

    onChange({
      ...value,
      trim: {
        ...(trim.id ? { id: trim.id } : {}),
        name: trim.name,
        slug: trim.slug,
        externalId: trim.externalId ?? null,
        externalSource: trim.externalSource ?? null,
        defaultFuelType: trim.defaultFuelType ?? null,
        defaultTransmission: trim.defaultTransmission ?? null,
        defaultBodyType: trim.defaultBodyType ?? null,
        yearFrom: trim.yearFrom ?? null,
        yearTo: trim.yearTo ?? null,
      },
    });

    if (
      onTrimSpecsPrefill &&
      (trim.defaultFuelType || trim.defaultTransmission || trim.defaultBodyType)
    ) {
      onTrimSpecsPrefill({
        fuelType: trim.defaultFuelType ?? null,
        transmission: trim.defaultTransmission ?? null,
        bodyType: trim.defaultBodyType ?? null,
      });
    }
  }

  function applyCustomBrand(raw: string) {
    const name = raw.trim();
    if (!name) return;
    const slug = makeLocalSlug(name);
    if (!slug) return;
    const existing = mergedBrands.find(
      (b) => b.slug === slug || b.name.toLowerCase() === name.toLowerCase(),
    );
    if (existing) {
      selectBrand(existing);
    } else {
      onChange({
        provider,
        brand: {
          name,
          slug,
          logoUrl: resolveBrandLogoUrl(slug),
          externalId: null,
          externalSource: null,
        },
        model: null,
        trim: null,
      });
    }
    setCustomBrandName("");
    setShowCustomBrand(false);
    setBrandSearch("");
    setModelSearch("");
    setTrimSearch("");
  }

  function applyCustomModel(raw: string) {
    if (!selectedBrand) return;
    const name = raw.trim();
    if (!name) return;
    const slug = makeLocalSlug(name);
    if (!slug) return;
    const existing = mergedModels.find(
      (m) => m.slug === slug || m.name.toLowerCase() === name.toLowerCase(),
    );
    if (existing) {
      selectModel(existing);
    } else {
      onChange({
        ...value,
        model: {
          name,
          slug,
          externalId: null,
          externalSource: null,
        },
        trim: null,
      });
    }
    setCustomModelName("");
    setShowCustomModel(false);
    setModelSearch("");
    setTrimSearch("");
  }

  function applyCustomTrim(raw: string) {
    if (!selectedModel) return;
    const name = raw.trim();
    if (!name) return;
    const slug = makeLocalSlug(name);
    if (!slug) return;
    const existing = mergedTrims.find(
      (t) => t.slug === slug || t.name.toLowerCase() === name.toLowerCase(),
    );
    if (existing) {
      toggleTrim(existing);
    } else {
      onChange({
        ...value,
        trim: {
          name,
          slug,
          externalId: null,
          externalSource: null,
        },
      });
    }
    setCustomTrimName("");
    setShowCustomTrim(false);
    setTrimSearch("");
  }

  function isBrandSelected(item: MergedBrandItem): boolean {
    if (!selectedBrand) return false;
    if (item.id && selectedBrand.id) return item.id === selectedBrand.id;
    return (
      item.slug === selectedBrand.slug ||
      item.name.toLowerCase() === selectedBrand.name.toLowerCase()
    );
  }

  function isModelSelected(item: MergedModelItem): boolean {
    if (!selectedModel) return false;
    if (item.id && selectedModel.id) return item.id === selectedModel.id;
    return (
      item.slug === selectedModel.slug ||
      item.name.toLowerCase() === selectedModel.name.toLowerCase()
    );
  }

  function isTrimSelected(item: MergedTrimItem): boolean {
    if (!selectedTrim) return false;
    if (item.id && selectedTrim.id) return item.id === selectedTrim.id;
    return (
      item.slug === selectedTrim.slug ||
      item.name.toLowerCase() === selectedTrim.name.toLowerCase()
    );
  }

  const columnListHeight = compact ? "max-h-[240px]" : "max-h-[300px]";
  const showFallbackNotice =
    extBrandsError || extModelsError || extTrimsError;

  return (
    <div data-testid="vehicle-catalog-picker" className="space-y-3">
      {/* Selected Vehicle Summary + Source Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 dark:border-[#334155] dark:bg-[#0B1120]">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          {selectedBrand ? (
            <>
              <BrandLogo
                name={selectedBrand.name}
                slug={selectedBrand.slug}
                logoUrl={selectedBrand.logoUrl}
                size="sm"
              />
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                  {cp.selectedVehicle}
                </p>
                <div className="flex flex-wrap items-center gap-1 text-sm font-bold text-[#0F172A] dark:text-white">
                  <span className="truncate">{selectedBrand.name}</span>
                  {selectedModel && (
                    <>
                      <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" />
                      <span className="truncate">{selectedModel.name}</span>
                    </>
                  )}
                  {selectedTrim && (
                    <>
                      <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" />
                      <span className="truncate text-[#2563EB] dark:text-[#60A5FA]">
                        {selectedTrim.name}
                      </span>
                      <button
                        type="button"
                        aria-label={cp.clearTrim}
                        onClick={() => onChange({ ...value, trim: null })}
                        className="ml-0.5 rounded p-0.5 text-[#64748B] hover:bg-[#E2E8F0] hover:text-[#0F172A] dark:hover:bg-[#334155] dark:hover:text-white"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            </>
          ) : (
            <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
              {cp.noVehicleSelected}
            </p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <label
            htmlFor="vehicle-catalog-source"
            className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]"
          >
            {cp.sourceLabel}
          </label>
          <select
            id="vehicle-catalog-source"
            data-testid="vehicle-catalog-source"
            value={provider}
            onChange={(e) =>
              handleProviderChange(e.target.value as CatalogProviderName)
            }
            className="rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] focus:border-[#2563EB] focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-white"
          >
            {providers.length === 0 ? (
              <option value="carapi">CarAPI.app</option>
            ) : (
              providers.map((item) => (
                <option
                  key={item.name}
                  value={item.name}
                  disabled={!item.configured}
                >
                  {item.name === "carapi" ? "CarAPI.app" : "NHTSA vPIC"}
                </option>
              ))
            )}
          </select>
        </div>
      </div>

      {showFallbackNotice && (
        <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
          <Info className="h-3.5 w-3.5 shrink-0" />
          <span>{cp.externalFallbackNotice}</span>
        </div>
      )}

      {/* 3-Column Browser */}
      <div className="grid gap-3 md:grid-cols-3">
        {/* ================= COLUMN 1: BRANDS ================= */}
        <div className="flex flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] dark:border-[#334155] dark:bg-[#0B1120]">
          <div className="border-b border-[#E2E8F0] p-2.5 dark:border-[#334155]">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#0F172A] dark:text-white">
                  {cp.brandsColumn} *
                </p>
                <p className="text-[10px] tabular-nums text-[#64748B] dark:text-[#94A3B8]">
                  {fmt(cp.countItems, { count: mergedBrands.length })}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCustomBrand((prev) => !prev)}
                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#E2E8F0] px-2 py-0.5 text-[10px] font-semibold text-[#475569] transition hover:bg-[#F1F5F9] dark:border-[#334155] dark:text-[#CBD5E1] dark:hover:bg-[#1E293B]"
              >
                <Plus className="h-3 w-3" />
                {cp.customBtn}
              </button>
            </div>

            <div className="relative mt-2">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
              <input
                type="search"
                data-testid="vehicle-brand-search"
                value={brandSearch}
                maxLength={FIELD_LIMITS.adminSearchQuery.max}
                onChange={(e) => setBrandSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (filteredBrands.length === 1) {
                      selectBrand(filteredBrands[0]!);
                    }
                  }
                }}
                placeholder={cp.searchBrandsPlaceholder}
                aria-label={cp.searchBrandsPlaceholder}
                className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-1.5 pr-2.5 pl-8 text-xs text-[#0F172A] placeholder-[#94A3B8] focus:border-[#2563EB] focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-white"
              />
            </div>

            {showCustomBrand && (
              <div className="mt-2 flex gap-1.5">
                <input
                  type="text"
                  autoFocus
                  value={customBrandName}
                  maxLength={FIELD_LIMITS.catalogBrandName.max}
                  onChange={(e) => setCustomBrandName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      applyCustomBrand(customBrandName);
                    }
                  }}
                  placeholder={cp.customBrandPlaceholder}
                  aria-label={cp.customBrandPlaceholder}
                  className="min-w-0 flex-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-xs text-[#0F172A] placeholder-[#94A3B8] focus:border-[#2563EB] focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-white"
                />
                <button
                  type="button"
                  disabled={!customBrandName.trim()}
                  onClick={() => applyCustomBrand(customBrandName)}
                  className="shrink-0 rounded-lg bg-[#2563EB] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50"
                >
                  {cp.useBtn}
                </button>
              </div>
            )}
          </div>

          <div className={`${columnListHeight} flex-1 overflow-y-auto p-1.5`}>
            {loadingDbBrands && mergedBrands.length === 0 ? (
              <LoadingSpinner
                variant="section"
                size="sm"
                label={cp.loadingBrands}
                className="py-8"
              />
            ) : filteredBrands.length === 0 ? (
              <div className="space-y-2 p-3 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                {brandSearch.trim() ? (
                  <>
                    <p>
                      {fmt(cp.noBrandsMatch, { query: brandSearch.trim() })}
                    </p>
                    <button
                      type="button"
                      onClick={() => applyCustomBrand(brandSearch)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#2563EB] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#1D4ED8]"
                    >
                      <Plus className="h-3 w-3" />
                      {fmt(cp.useCustomValue, { value: brandSearch.trim() })}
                    </button>
                  </>
                ) : (
                  loadingExtBrands && (
                    <LoadingSpinner
                      variant="section"
                      size="sm"
                      label={cp.loadingBrands}
                      className="py-4"
                    />
                  )
                )}
              </div>
            ) : (
              <ul className="space-y-0.5">
                {loadingExtBrands && (
                  <li className="flex items-center gap-1.5 px-2 py-1 text-[10px] font-medium text-[#2563EB] dark:text-[#60A5FA]">
                    <Sparkles className="h-3 w-3 animate-pulse" />
                    {cp.loadingBrands}
                  </li>
                )}
                {filteredBrands.map((brand) => {
                  const active = isBrandSelected(brand);
                  return (
                    <li key={brand.key}>
                      <button
                        type="button"
                        data-testid={`vehicle-brand-${brand.slug}`}
                        data-brand-id={brand.id ?? undefined}
                        aria-pressed={active}
                        onClick={() => selectBrand(brand)}
                        className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition ${
                          active
                            ? "bg-[#EFF6FF] font-bold text-[#1D4ED8] ring-1 ring-[#2563EB]/30 dark:bg-[#2563EB]/20 dark:text-[#93C5FD]"
                            : "text-[#0F172A] hover:bg-[#F1F5F9] dark:text-[#E2E8F0] dark:hover:bg-[#1E293B]"
                        }`}
                      >
                        <BrandLogo
                          name={brand.name}
                          slug={brand.slug}
                          logoUrl={brand.logoUrl}
                          size="sm"
                        />
                        <span className="min-w-0 flex-1 truncate font-medium">
                          {brand.name}
                        </span>
                        {active ? (
                          <Check className="h-3.5 w-3.5 shrink-0 text-[#2563EB] dark:text-[#60A5FA]" />
                        ) : (
                          brand.inCatalog && (
                            <span
                              aria-hidden="true"
                              title={cp.inCatalogBadge}
                              className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#10B981]"
                            />
                          )
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        {/* ================= COLUMN 2: MODELS ================= */}
        <div className="flex flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] dark:border-[#334155] dark:bg-[#0B1120]">
          <div className="border-b border-[#E2E8F0] p-2.5 dark:border-[#334155]">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-[#0F172A] dark:text-white">
                  {selectedBrand
                    ? `${selectedBrand.name} ${cp.modelsColumn} *`
                    : `${cp.modelsColumn} *`}
                </p>
                <p className="text-[10px] tabular-nums text-[#64748B] dark:text-[#94A3B8]">
                  {selectedBrand
                    ? fmt(cp.countItems, { count: mergedModels.length })
                    : "—"}
                </p>
              </div>
              <button
                type="button"
                disabled={!selectedBrand}
                onClick={() => setShowCustomModel((prev) => !prev)}
                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#E2E8F0] px-2 py-0.5 text-[10px] font-semibold text-[#475569] transition hover:bg-[#F1F5F9] disabled:opacity-40 dark:border-[#334155] dark:text-[#CBD5E1] dark:hover:bg-[#1E293B]"
              >
                <Plus className="h-3 w-3" />
                {cp.customBtn}
              </button>
            </div>

            <div className="relative mt-2">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
              <input
                type="search"
                data-testid="vehicle-model-search"
                disabled={!selectedBrand}
                value={modelSearch}
                maxLength={FIELD_LIMITS.adminSearchQuery.max}
                onChange={(e) => setModelSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (filteredModels.length === 1) {
                      selectModel(filteredModels[0]!);
                    }
                  }
                }}
                placeholder={cp.searchModelsPlaceholder}
                aria-label={cp.searchModelsPlaceholder}
                className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-1.5 pr-2.5 pl-8 text-xs text-[#0F172A] placeholder-[#94A3B8] focus:border-[#2563EB] focus:outline-none disabled:opacity-50 dark:border-[#334155] dark:bg-[#1E293B] dark:text-white"
              />
            </div>

            {showCustomModel && selectedBrand && (
              <div className="mt-2 flex gap-1.5">
                <input
                  type="text"
                  autoFocus
                  value={customModelName}
                  maxLength={FIELD_LIMITS.catalogModelName.max}
                  onChange={(e) => setCustomModelName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      applyCustomModel(customModelName);
                    }
                  }}
                  placeholder={fmt(cp.customModelPlaceholder, {
                    brand: selectedBrand.name,
                  })}
                  aria-label={fmt(cp.customModelPlaceholder, {
                    brand: selectedBrand.name,
                  })}
                  className="min-w-0 flex-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-xs text-[#0F172A] placeholder-[#94A3B8] focus:border-[#2563EB] focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-white"
                />
                <button
                  type="button"
                  disabled={!customModelName.trim()}
                  onClick={() => applyCustomModel(customModelName)}
                  className="shrink-0 rounded-lg bg-[#2563EB] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50"
                >
                  {cp.useBtn}
                </button>
              </div>
            )}
          </div>

          <div className={`${columnListHeight} flex-1 overflow-y-auto p-1.5`}>
            {!selectedBrand ? (
              <p className="p-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                {cp.selectBrandPrompt}
              </p>
            ) : (loadingDbModels || loadingExtModels) &&
              mergedModels.length === 0 ? (
              <LoadingSpinner
                variant="section"
                size="sm"
                label={fmt(cp.loadingModels, { brand: selectedBrand.name })}
                className="py-8"
              />
            ) : filteredModels.length === 0 ? (
              <div className="space-y-2 p-3 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                {modelSearch.trim() ? (
                  <>
                    <p>
                      {fmt(cp.noModelsMatch, { query: modelSearch.trim() })}
                    </p>
                    <button
                      type="button"
                      onClick={() => applyCustomModel(modelSearch)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#2563EB] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#1D4ED8]"
                    >
                      <Plus className="h-3 w-3" />
                      {fmt(cp.useCustomValue, { value: modelSearch.trim() })}
                    </button>
                  </>
                ) : provider === "carapi" && extModels.length === 0 ? (
                  <>
                    <p>
                      {fmt(cp.noCarApiModels, { brand: selectedBrand.name })}
                    </p>
                    <button
                      type="button"
                      onClick={() => handleProviderChange("nhtsa")}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#2563EB]/30 bg-[#EFF6FF] px-2.5 py-1 text-[11px] font-semibold text-[#2563EB] hover:bg-[#2563EB] hover:text-white dark:bg-[#2563EB]/20 dark:text-[#93C5FD]"
                    >
                      {cp.switchToNhtsa}
                    </button>
                  </>
                ) : (
                  <p>{cp.noModelsFound}</p>
                )}
              </div>
            ) : (
              <ul className="space-y-0.5">
                {loadingExtModels && (
                  <li className="flex items-center gap-1.5 px-2 py-1 text-[10px] font-medium text-[#2563EB] dark:text-[#60A5FA]">
                    <Sparkles className="h-3 w-3 animate-pulse" />
                    {fmt(cp.loadingModels, { brand: selectedBrand.name })}
                  </li>
                )}
                {filteredModels.map((model) => {
                  const active = isModelSelected(model);
                  return (
                    <li key={model.key}>
                      <button
                        type="button"
                        data-testid={`vehicle-model-${model.slug}`}
                        data-model-id={model.id ?? undefined}
                        aria-pressed={active}
                        onClick={() => selectModel(model)}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition ${
                          active
                            ? "bg-[#EFF6FF] font-bold text-[#1D4ED8] ring-1 ring-[#2563EB]/30 dark:bg-[#2563EB]/20 dark:text-[#93C5FD]"
                            : "text-[#0F172A] hover:bg-[#F1F5F9] dark:text-[#E2E8F0] dark:hover:bg-[#1E293B]"
                        }`}
                      >
                        <span className="min-w-0 flex-1 truncate font-medium">
                          {model.name}
                        </span>
                        {active ? (
                          <Check className="h-3.5 w-3.5 shrink-0 text-[#2563EB] dark:text-[#60A5FA]" />
                        ) : (
                          model.inCatalog && (
                            <span
                              aria-hidden="true"
                              title={cp.inCatalogBadge}
                              className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#10B981]"
                            />
                          )
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        {/* ================= COLUMN 3: TRIMS ================= */}
        <div className="flex flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] dark:border-[#334155] dark:bg-[#0B1120]">
          <div className="border-b border-[#E2E8F0] p-2.5 dark:border-[#334155]">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-[#0F172A] dark:text-white">
                  {cp.trimsColumn}{" "}
                  <span className="font-normal text-[#64748B] dark:text-[#94A3B8]">
                    ({cp.optionalTag})
                  </span>
                </p>
                <p className="text-[10px] tabular-nums text-[#64748B] dark:text-[#94A3B8]">
                  {selectedModel
                    ? fmt(cp.countItems, { count: mergedTrims.length })
                    : "—"}
                </p>
              </div>
              <button
                type="button"
                disabled={!selectedModel}
                onClick={() => setShowCustomTrim((prev) => !prev)}
                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#E2E8F0] px-2 py-0.5 text-[10px] font-semibold text-[#475569] transition hover:bg-[#F1F5F9] disabled:opacity-40 dark:border-[#334155] dark:text-[#CBD5E1] dark:hover:bg-[#1E293B]"
              >
                <Plus className="h-3 w-3" />
                {cp.customBtn}
              </button>
            </div>

            <div className="relative mt-2">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
              <input
                type="search"
                data-testid="vehicle-trim-search"
                disabled={!selectedModel}
                value={trimSearch}
                maxLength={FIELD_LIMITS.adminSearchQuery.max}
                onChange={(e) => setTrimSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (filteredTrims.length === 1) {
                      toggleTrim(filteredTrims[0]!);
                    }
                  }
                }}
                placeholder={cp.searchTrimsPlaceholder}
                aria-label={cp.searchTrimsPlaceholder}
                className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-1.5 pr-2.5 pl-8 text-xs text-[#0F172A] placeholder-[#94A3B8] focus:border-[#2563EB] focus:outline-none disabled:opacity-50 dark:border-[#334155] dark:bg-[#1E293B] dark:text-white"
              />
            </div>

            {showCustomTrim && selectedModel && (
              <div className="mt-2 flex gap-1.5">
                <input
                  type="text"
                  autoFocus
                  value={customTrimName}
                  maxLength={FIELD_LIMITS.catalogTrimName.max}
                  onChange={(e) => setCustomTrimName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      applyCustomTrim(customTrimName);
                    }
                  }}
                  placeholder={fmt(cp.customTrimPlaceholder, {
                    model: selectedModel.name,
                  })}
                  aria-label={fmt(cp.customTrimPlaceholder, {
                    model: selectedModel.name,
                  })}
                  className="min-w-0 flex-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-xs text-[#0F172A] placeholder-[#94A3B8] focus:border-[#2563EB] focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-white"
                />
                <button
                  type="button"
                  disabled={!customTrimName.trim()}
                  onClick={() => applyCustomTrim(customTrimName)}
                  className="shrink-0 rounded-lg bg-[#2563EB] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50"
                >
                  {cp.useBtn}
                </button>
              </div>
            )}
          </div>

          <div className={`${columnListHeight} flex-1 overflow-y-auto p-1.5`}>
            {!selectedModel ? (
              <p className="p-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                {cp.selectModelPrompt}
              </p>
            ) : (loadingDbTrims || loadingExtTrims) &&
              mergedTrims.length === 0 ? (
              <LoadingSpinner
                variant="section"
                size="sm"
                label={fmt(cp.loadingTrims, { model: selectedModel.name })}
                className="py-8"
              />
            ) : !extTrimsSupported && mergedTrims.length === 0 ? (
              <div className="m-1.5 space-y-2 rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-900 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-200">
                <p className="flex items-center gap-1.5 font-semibold">
                  <Info className="h-3.5 w-3.5 shrink-0 text-[#2563EB] dark:text-[#60A5FA]" />
                  {cp.nhtsaNoTrimsTitle}
                </p>
                <button
                  type="button"
                  onClick={() => handleProviderChange("carapi")}
                  className="inline-flex items-center gap-1 rounded-md bg-[#2563EB] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#1D4ED8]"
                >
                  {cp.switchToCarApi}
                </button>
              </div>
            ) : filteredTrims.length === 0 ? (
              <div className="space-y-2 p-3 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                {trimSearch.trim() ? (
                  <>
                    <p>{fmt(cp.noTrimsMatch, { query: trimSearch.trim() })}</p>
                    <button
                      type="button"
                      onClick={() => applyCustomTrim(trimSearch)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#2563EB] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#1D4ED8]"
                    >
                      <Plus className="h-3 w-3" />
                      {fmt(cp.useCustomValue, { value: trimSearch.trim() })}
                    </button>
                  </>
                ) : (
                  <p>{cp.noTrimsFound}</p>
                )}
              </div>
            ) : (
              <ul className="space-y-0.5">
                {!extTrimsSupported && (
                  <li className="mb-1 flex items-center justify-between gap-2 rounded-lg border border-blue-200 bg-blue-50 px-2 py-1.5 text-[10px] text-blue-900 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-200">
                    <span className="truncate font-semibold">
                      {cp.nhtsaNoTrimsTitle}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleProviderChange("carapi")}
                      className="shrink-0 font-bold text-[#2563EB] hover:underline dark:text-[#60A5FA]"
                    >
                      CarAPI
                    </button>
                  </li>
                )}
                {loadingExtTrims && (
                  <li className="flex items-center gap-1.5 px-2 py-1 text-[10px] font-medium text-[#2563EB] dark:text-[#60A5FA]">
                    <Sparkles className="h-3 w-3 animate-pulse" />
                    {fmt(cp.loadingTrims, { model: selectedModel.name })}
                  </li>
                )}
                {filteredTrims.map((trim) => {
                  const active = isTrimSelected(trim);
                  return (
                    <li key={trim.key}>
                      <button
                        type="button"
                        data-testid={`vehicle-trim-${trim.slug}`}
                        data-trim-id={trim.id ?? undefined}
                        aria-pressed={active}
                        onClick={() => toggleTrim(trim)}
                        className={`flex w-full items-start justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition ${
                          active
                            ? "bg-[#EFF6FF] font-bold text-[#1D4ED8] ring-1 ring-[#2563EB]/30 dark:bg-[#2563EB]/20 dark:text-[#93C5FD]"
                            : "text-[#0F172A] hover:bg-[#F1F5F9] dark:text-[#E2E8F0] dark:hover:bg-[#1E293B]"
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <span className="block truncate font-medium">
                            {trim.name}
                          </span>
                          {(trim.defaultFuelType ||
                            trim.defaultTransmission ||
                            trim.defaultBodyType ||
                            trim.yearFrom) && (
                            <div className="mt-0.5 flex flex-wrap items-center gap-1">
                              {trim.defaultFuelType && (
                                <span className="rounded bg-[#E2E8F0] px-1.5 py-0.5 text-[9px] font-semibold text-[#334155] dark:bg-[#334155] dark:text-[#CBD5E1]">
                                  {getFuelTypeLabel(
                                    trim.defaultFuelType,
                                    language,
                                  )}
                                </span>
                              )}
                              {trim.defaultTransmission && (
                                <span className="rounded bg-[#E2E8F0] px-1.5 py-0.5 text-[9px] font-semibold text-[#334155] dark:bg-[#334155] dark:text-[#CBD5E1]">
                                  {getTransmissionLabel(
                                    trim.defaultTransmission,
                                    language,
                                  )}
                                </span>
                              )}
                              {trim.defaultBodyType && (
                                <span className="rounded bg-[#E2E8F0] px-1.5 py-0.5 text-[9px] font-semibold text-[#334155] dark:bg-[#334155] dark:text-[#CBD5E1]">
                                  {getBodyTypeLabel(
                                    trim.defaultBodyType,
                                    language,
                                  )}
                                </span>
                              )}
                              {trim.yearFrom && (
                                <span className="text-[9px] tabular-nums text-[#64748B] dark:text-[#94A3B8]">
                                  {trim.yearFrom}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                        {active ? (
                          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2563EB] dark:text-[#60A5FA]" />
                        ) : (
                          trim.inCatalog && (
                            <span
                              aria-hidden="true"
                              title={cp.inCatalogBadge}
                              className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#10B981]"
                            />
                          )
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
