"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { FIELD_LIMITS } from "@repo/shared";
import type {
  BrandDto,
  CatalogProviderInfoDto,
  CatalogProviderName,
  ExternalBrandCandidateDto,
  ExternalModelCandidateDto,
  ExternalTrimCandidateDto,
  ModelDto,
  TrimDto,
} from "@repo/shared";
import {
  Check,
  Info,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useAdminOverview } from "@/components/admin/admin-context";
import { ConfirmModal } from "@/components/admin/confirm-modal";
import { BrandLogo } from "@/components/brand-logo";
import { LoadingSpinner } from "@/components/loading-spinner";
import { adminApi, ApiClientError, catalogApi } from "@/lib/api";
import {
  BODY_TYPE_LABELS,
  FUEL_TYPE_LABELS,
  TRANSMISSION_LABELS,
} from "@/lib/format";
import { notify } from "@/lib/toast";
import { useI18n } from "@/providers/auth-provider";

type CatalogEntityKind = "brand" | "model" | "trim";
type ColumnViewFilter = "all" | "active" | "available";

interface DeleteTarget {
  kind: CatalogEntityKind;
  id: string;
  name: string;
}

interface EditingState {
  kind: CatalogEntityKind;
  id: string;
  name: string;
}

function ViewFilterPills({
  value,
  activeCount,
  availableCount,
  onChange,
}: {
  value: ColumnViewFilter;
  activeCount: number;
  availableCount: number;
  onChange: (next: ColumnViewFilter) => void;
}) {
  const options: Array<{ id: ColumnViewFilter; label: string }> = [
    { id: "all", label: "All" },
    { id: "active", label: `In Catalog (${activeCount})` },
    { id: "available", label: `Available (${availableCount})` },
  ];

  return (
    <div className="mt-2.5 flex flex-wrap gap-1">
      {options.map((opt) => (
        <button
          key={opt.id}
          type="button"
          onClick={() => onChange(opt.id)}
          className={`rounded-lg px-2 py-0.5 text-[10px] font-semibold transition ${
            value === opt.id
              ? "bg-[#2563EB] text-white"
              : "bg-[#F1F5F9] text-[#475569] hover:text-[#0F172A] dark:bg-[#0B1120] dark:text-[#94A3B8] dark:hover:text-white"
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

export default function AdminCatalogPage() {
  const { dict } = useI18n();
  const { refreshOverview } = useAdminOverview();

  // Provider state
  const [providers, setProviders] = useState<CatalogProviderInfoDto[]>([]);
  const [provider, setProvider] = useState<CatalogProviderName>("carapi");
  const [providersReady, setProvidersReady] = useState(false);

  // DB catalog state
  const [brands, setBrands] = useState<BrandDto[]>([]);
  const [models, setModels] = useState<ModelDto[]>([]);
  const [trims, setTrims] = useState<TrimDto[]>([]);

  const [selectedBrandId, setSelectedBrandId] = useState<string | null>(null);
  const [selectedModelId, setSelectedModelId] = useState<string | null>(null);

  const [loadingBrands, setLoadingBrands] = useState(true);
  const [loadingModels, setLoadingModels] = useState(false);
  const [loadingTrims, setLoadingTrims] = useState(false);

  // External API catalog state (fetched automatically inline)
  const [extBrands, setExtBrands] = useState<ExternalBrandCandidateDto[]>([]);
  const [extModels, setExtModels] = useState<ExternalModelCandidateDto[]>([]);
  const [extTrims, setExtTrims] = useState<ExternalTrimCandidateDto[]>([]);
  const [extTrimsSupported, setExtTrimsSupported] = useState(true);

  const [loadingExtBrands, setLoadingExtBrands] = useState(false);
  const [loadingExtModels, setLoadingExtModels] = useState(false);
  const [loadingExtTrims, setLoadingExtTrims] = useState(false);

  const [extBrandsError, setExtBrandsError] = useState<string | null>(null);
  const [extModelsError, setExtModelsError] = useState<string | null>(null);
  const [extTrimsError, setExtTrimsError] = useState<string | null>(null);

  // Per-column UI controls
  const [brandFilter, setBrandFilter] = useState("");
  const [modelFilter, setModelFilter] = useState("");
  const [trimFilter, setTrimFilter] = useState("");

  const [brandView, setBrandView] = useState<ColumnViewFilter>("all");
  const [modelView, setModelView] = useState<ColumnViewFilter>("all");
  const [trimView, setTrimView] = useState<ColumnViewFilter>("all");

  const [showCustomBrand, setShowCustomBrand] = useState(false);
  const [showCustomModel, setShowCustomModel] = useState(false);
  const [showCustomTrim, setShowCustomTrim] = useState(false);

  const [newBrandName, setNewBrandName] = useState("");
  const [newModelName, setNewModelName] = useState("");
  const [newTrimName, setNewTrimName] = useState("");

  // Multi-select checkboxes for picking multiple API items at once
  const [checkedBrandIds, setCheckedBrandIds] = useState<Set<string>>(new Set());
  const [checkedModelIds, setCheckedModelIds] = useState<Set<string>>(new Set());
  const [checkedTrimIds, setCheckedTrimIds] = useState<Set<string>>(new Set());

  const [pickingBrandKey, setPickingBrandKey] = useState<string | null>(null);
  const [pickingModelKey, setPickingModelKey] = useState<string | null>(null);
  const [pickingTrimKey, setPickingTrimKey] = useState<string | null>(null);

  const [creatingKind, setCreatingKind] = useState<CatalogEntityKind | null>(
    null,
  );
  const [editing, setEditing] = useState<EditingState | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [deleting, setDeleting] = useState(false);

  const activeProviderInfo =
    providers.find((p) => p.name === provider) ?? null;

  // Load providers once on mount
  useEffect(() => {
    let active = true;
    adminApi
      .externalCatalogProviders()
      .then((res) => {
        if (!active) return;
        setProviders(res.providers);
        setProvider(res.activeProvider);
      })
      .catch(() => {
        // Keep default carapi fallback silently
      })
      .finally(() => {
        if (active) setProvidersReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  // DB loaders
  const loadBrands = useCallback(async () => {
    setLoadingBrands(true);
    try {
      const res = await catalogApi.brands();
      setBrands(res.brands);
    } catch (error) {
      notify.error(
        error instanceof ApiClientError
          ? error.message
          : "Failed to load catalog brands.",
      );
    } finally {
      setLoadingBrands(false);
    }
  }, []);

  const loadModels = useCallback(async (brandId: string) => {
    setLoadingModels(true);
    try {
      const res = await catalogApi.models(brandId);
      setModels(res.models);
    } catch (error) {
      notify.error(
        error instanceof ApiClientError
          ? error.message
          : "Failed to load models.",
      );
    } finally {
      setLoadingModels(false);
    }
  }, []);

  const loadTrims = useCallback(async (modelId: string) => {
    setLoadingTrims(true);
    try {
      const res = await catalogApi.trims(modelId);
      setTrims(res.trims);
    } catch (error) {
      notify.error(
        error instanceof ApiClientError
          ? error.message
          : "Failed to load trims.",
      );
    } finally {
      setLoadingTrims(false);
    }
  }, []);

  // External API loaders (automatic inline)
  const loadExternalBrands = useCallback(
    async (activeProvider: CatalogProviderName) => {
      setLoadingExtBrands(true);
      setExtBrandsError(null);
      setCheckedBrandIds(new Set());
      try {
        const res = await adminApi.externalCatalogBrands({
          provider: activeProvider,
        });
        setExtBrands(res.items);
      } catch (error) {
        setExtBrands([]);
        setExtBrandsError(
          error instanceof ApiClientError
            ? error.message
            : "Failed to fetch brands from API.",
        );
      } finally {
        setLoadingExtBrands(false);
      }
    },
    [],
  );

  const loadExternalModels = useCallback(
    async (brandId: string, activeProvider: CatalogProviderName) => {
      setLoadingExtModels(true);
      setExtModelsError(null);
      setCheckedModelIds(new Set());
      try {
        const res = await adminApi.externalCatalogModels({
          brandId,
          provider: activeProvider,
        });
        setExtModels(res.items);
      } catch (error) {
        setExtModels([]);
        setExtModelsError(
          error instanceof ApiClientError
            ? error.message
            : "Failed to fetch models from API.",
        );
      } finally {
        setLoadingExtModels(false);
      }
    },
    [],
  );

  const loadExternalTrims = useCallback(
    async (modelId: string, activeProvider: CatalogProviderName) => {
      setLoadingExtTrims(true);
      setExtTrimsError(null);
      setCheckedTrimIds(new Set());
      try {
        const res = await adminApi.externalCatalogTrims({
          modelId,
          provider: activeProvider,
        });
        setExtTrimsSupported(res.supportsTrims);
        setExtTrims(res.items);
      } catch (error) {
        setExtTrims([]);
        setExtTrimsError(
          error instanceof ApiClientError
            ? error.message
            : "Failed to fetch trims from API.",
        );
      } finally {
        setLoadingExtTrims(false);
      }
    },
    [],
  );

  // Initial load of DB brands
  useEffect(() => {
    void loadBrands();
  }, [loadBrands]);

  // Auto-fetch external brands once provider resolves or changes
  useEffect(() => {
    if (!providersReady) return;
    void loadExternalBrands(provider);
  }, [providersReady, provider, loadExternalBrands]);

  // Auto-fetch external models when brand or provider changes
  useEffect(() => {
    if (!providersReady || !selectedBrandId) {
      setExtModels([]);
      setExtModelsError(null);
      setCheckedModelIds(new Set());
      return;
    }
    void loadExternalModels(selectedBrandId, provider);
  }, [providersReady, selectedBrandId, provider, loadExternalModels]);

  // Auto-fetch external trims when model or provider changes
  useEffect(() => {
    if (!providersReady || !selectedModelId) {
      setExtTrims([]);
      setExtTrimsError(null);
      setCheckedTrimIds(new Set());
      return;
    }
    void loadExternalTrims(selectedModelId, provider);
  }, [providersReady, selectedModelId, provider, loadExternalTrims]);

  function handleSelectBrand(brandId: string) {
    setSelectedBrandId(brandId);
    setSelectedModelId(null);
    setTrims([]);
    setExtTrims([]);
    setModelFilter("");
    setTrimFilter("");
    setEditing(null);
    void loadModels(brandId);
  }

  function handleSelectModel(modelId: string) {
    setSelectedModelId(modelId);
    setTrimFilter("");
    setEditing(null);
    void loadTrims(modelId);
  }

  // Deduplicated available API lists (cross-checked against current in-memory DB lists too)
  const availableExtBrands = useMemo(() => {
    const dbNames = new Set(brands.map((b) => b.name.toLowerCase()));
    const dbSlugs = new Set(brands.map((b) => b.slug));
    return extBrands.filter(
      (item) =>
        !item.alreadyImported &&
        !dbNames.has(item.name.toLowerCase()) &&
        !dbSlugs.has(item.slug),
    );
  }, [extBrands, brands]);

  const availableExtModels = useMemo(() => {
    const dbNames = new Set(models.map((m) => m.name.toLowerCase()));
    const dbSlugs = new Set(models.map((m) => m.slug));
    return extModels.filter(
      (item) =>
        !item.alreadyImported &&
        !dbNames.has(item.name.toLowerCase()) &&
        !dbSlugs.has(item.slug),
    );
  }, [extModels, models]);

  const availableExtTrims = useMemo(() => {
    const dbNames = new Set(trims.map((t) => t.name.toLowerCase()));
    const dbSlugs = new Set(trims.map((t) => t.slug));
    return extTrims.filter(
      (item) =>
        !item.alreadyImported &&
        !dbNames.has(item.name.toLowerCase()) &&
        !dbSlugs.has(item.slug),
    );
  }, [extTrims, trims]);

  // Filtered DB + API lists
  const filteredBrands = useMemo(() => {
    const q = brandFilter.trim().toLowerCase();
    return q ? brands.filter((b) => b.name.toLowerCase().includes(q)) : brands;
  }, [brands, brandFilter]);

  const filteredExtBrands = useMemo(() => {
    const q = brandFilter.trim().toLowerCase();
    return q
      ? availableExtBrands.filter((b) => b.name.toLowerCase().includes(q))
      : availableExtBrands;
  }, [availableExtBrands, brandFilter]);

  const filteredModels = useMemo(() => {
    const q = modelFilter.trim().toLowerCase();
    return q ? models.filter((m) => m.name.toLowerCase().includes(q)) : models;
  }, [models, modelFilter]);

  const filteredExtModels = useMemo(() => {
    const q = modelFilter.trim().toLowerCase();
    return q
      ? availableExtModels.filter((m) => m.name.toLowerCase().includes(q))
      : availableExtModels;
  }, [availableExtModels, modelFilter]);

  const filteredTrims = useMemo(() => {
    const q = trimFilter.trim().toLowerCase();
    return q ? trims.filter((t) => t.name.toLowerCase().includes(q)) : trims;
  }, [trims, trimFilter]);

  const filteredExtTrims = useMemo(() => {
    const q = trimFilter.trim().toLowerCase();
    return q
      ? availableExtTrims.filter((t) => t.name.toLowerCase().includes(q))
      : availableExtTrims;
  }, [availableExtTrims, trimFilter]);

  // Pick helpers (single click -> import + auto-select for Brands/Models; bulk -> import selected)
  async function handlePickBrands(
    items: ExternalBrandCandidateDto[],
    autoSelectSingle: boolean,
  ) {
    if (items.length === 0) return;
    setPickingBrandKey(
      autoSelectSingle && items.length === 1 ? items[0]!.externalId : "bulk",
    );
    try {
      const res = await adminApi.importExternalBrands({
        provider,
        items: items.map((i) => ({ name: i.name, externalId: i.externalId })),
      });
      if (res.items.length > 0) {
        setBrands((prev) =>
          [...prev, ...res.items].sort((a, b) => a.name.localeCompare(b.name)),
        );
        const importedIds = new Set(items.map((i) => i.externalId));
        setExtBrands((prev) =>
          prev.map((row) =>
            importedIds.has(row.externalId)
              ? { ...row, alreadyImported: true }
              : row,
          ),
        );
        setCheckedBrandIds(new Set());
        if (autoSelectSingle && res.items[0]) {
          handleSelectBrand(res.items[0].id);
        }
        notify.success(
          `Added ${res.importedCount} brand${res.importedCount === 1 ? "" : "s"} to catalog.`,
        );
        void refreshOverview();
      } else {
        notify.info("Selected brand(s) are already in the catalog.");
      }
    } catch (error) {
      notify.error(
        error instanceof ApiClientError
          ? error.message
          : "Failed to add brand(s).",
      );
    } finally {
      setPickingBrandKey(null);
    }
  }

  async function handlePickModels(
    items: ExternalModelCandidateDto[],
    autoSelectSingle: boolean,
  ) {
    if (!selectedBrandId || items.length === 0) return;
    setPickingModelKey(
      autoSelectSingle && items.length === 1 ? items[0]!.externalId : "bulk",
    );
    try {
      const res = await adminApi.importExternalModels({
        provider,
        brandId: selectedBrandId,
        items: items.map((i) => ({ name: i.name, externalId: i.externalId })),
      });
      if (res.items.length > 0) {
        setModels((prev) =>
          [...prev, ...res.items].sort((a, b) => a.name.localeCompare(b.name)),
        );
        const importedIds = new Set(items.map((i) => i.externalId));
        setExtModels((prev) =>
          prev.map((row) =>
            importedIds.has(row.externalId)
              ? { ...row, alreadyImported: true }
              : row,
          ),
        );
        setCheckedModelIds(new Set());
        if (autoSelectSingle && res.items[0]) {
          handleSelectModel(res.items[0].id);
        }
        notify.success(
          `Added ${res.importedCount} model${res.importedCount === 1 ? "" : "s"} to catalog.`,
        );
        void refreshOverview();
      } else {
        notify.info("Selected model(s) are already in the catalog.");
      }
    } catch (error) {
      notify.error(
        error instanceof ApiClientError
          ? error.message
          : "Failed to add model(s).",
      );
    } finally {
      setPickingModelKey(null);
    }
  }

  async function handlePickTrims(
    items: ExternalTrimCandidateDto[],
    isSingle: boolean,
  ) {
    if (!selectedModelId || items.length === 0) return;
    setPickingTrimKey(
      isSingle && items.length === 1 ? items[0]!.externalId : "bulk",
    );
    try {
      const res = await adminApi.importExternalTrims({
        provider,
        modelId: selectedModelId,
        items: items.map((i) => ({
          name: i.name,
          externalId: i.externalId,
          defaultFuelType: i.defaultFuelType,
          defaultTransmission: i.defaultTransmission,
          defaultBodyType: i.defaultBodyType,
          yearFrom: i.yearFrom,
          yearTo: i.yearTo,
        })),
      });
      if (res.items.length > 0) {
        setTrims((prev) =>
          [...prev, ...res.items].sort((a, b) => a.name.localeCompare(b.name)),
        );
        const importedIds = new Set(items.map((i) => i.externalId));
        setExtTrims((prev) =>
          prev.map((row) =>
            importedIds.has(row.externalId)
              ? { ...row, alreadyImported: true }
              : row,
          ),
        );
        setCheckedTrimIds(new Set());
        notify.success(
          `Added ${res.importedCount} trim${res.importedCount === 1 ? "" : "s"} to catalog.`,
        );
        void refreshOverview();
      } else {
        notify.info("Selected trim(s) are already in the catalog.");
      }
    } catch (error) {
      notify.error(
        error instanceof ApiClientError
          ? error.message
          : "Failed to add trim(s).",
      );
    } finally {
      setPickingTrimKey(null);
    }
  }

  function toggleSetId(
    setter: React.Dispatch<React.SetStateAction<Set<string>>>,
    id: string,
  ) {
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else if (next.size < 100) {
        next.add(id);
      } else {
        notify.warning("Maximum 100 items can be picked at once.");
      }
      return next;
    });
  }

  // Manual CRUD handlers
  async function createBrandByName(rawName: string) {
    const name = rawName.trim();
    if (!name) return;
    setCreatingKind("brand");
    try {
      const res = await adminApi.createBrand({ name });
      setBrands((prev) =>
        [...prev, res.brand].sort((a, b) => a.name.localeCompare(b.name)),
      );
      setNewBrandName("");
      setBrandFilter("");
      setShowCustomBrand(false);
      handleSelectBrand(res.brand.id);
      notify.success(`Brand "${res.brand.name}" created.`);
      void refreshOverview();
    } catch (error) {
      notify.error(
        error instanceof ApiClientError
          ? error.message
          : "Failed to create brand.",
      );
    } finally {
      setCreatingKind(null);
    }
  }

  async function createModelByName(rawName: string) {
    const name = rawName.trim();
    if (!selectedBrandId || !name) return;
    setCreatingKind("model");
    try {
      const res = await adminApi.createModel({
        brandId: selectedBrandId,
        name,
      });
      setModels((prev) =>
        [...prev, res.model].sort((a, b) => a.name.localeCompare(b.name)),
      );
      setNewModelName("");
      setModelFilter("");
      setShowCustomModel(false);
      handleSelectModel(res.model.id);
      notify.success(`Model "${res.model.name}" created.`);
      void refreshOverview();
    } catch (error) {
      notify.error(
        error instanceof ApiClientError
          ? error.message
          : "Failed to create model.",
      );
    } finally {
      setCreatingKind(null);
    }
  }

  async function createTrimByName(rawName: string) {
    const name = rawName.trim();
    if (!selectedModelId || !name) return;
    setCreatingKind("trim");
    try {
      const res = await adminApi.createTrim({
        modelId: selectedModelId,
        name,
      });
      setTrims((prev) =>
        [...prev, res.trim].sort((a, b) => a.name.localeCompare(b.name)),
      );
      setNewTrimName("");
      setTrimFilter("");
      setShowCustomTrim(false);
      notify.success(`Trim "${res.trim.name}" created.`);
      void refreshOverview();
    } catch (error) {
      notify.error(
        error instanceof ApiClientError
          ? error.message
          : "Failed to create trim.",
      );
    } finally {
      setCreatingKind(null);
    }
  }

  function handleAddBrand(event: FormEvent) {
    event.preventDefault();
    void createBrandByName(newBrandName);
  }

  function handleAddModel(event: FormEvent) {
    event.preventDefault();
    void createModelByName(newModelName);
  }

  function handleAddTrim(event: FormEvent) {
    event.preventDefault();
    void createTrimByName(newTrimName);
  }

  async function handleSaveEdit() {
    if (!editing) return;
    const trimmed = editing.name.trim();
    if (!trimmed) {
      notify.warning("Name cannot be empty.");
      return;
    }

    setSavingEdit(true);
    try {
      if (editing.kind === "brand") {
        const res = await adminApi.updateBrand(editing.id, { name: trimmed });
        setBrands((prev) =>
          prev
            .map((item) => (item.id === res.brand.id ? res.brand : item))
            .sort((a, b) => a.name.localeCompare(b.name)),
        );
        notify.success(`Brand renamed to "${res.brand.name}".`);
      } else if (editing.kind === "model") {
        const res = await adminApi.updateModel(editing.id, { name: trimmed });
        setModels((prev) =>
          prev
            .map((item) => (item.id === res.model.id ? res.model : item))
            .sort((a, b) => a.name.localeCompare(b.name)),
        );
        notify.success(`Model renamed to "${res.model.name}".`);
      } else {
        const res = await adminApi.updateTrim(editing.id, { name: trimmed });
        setTrims((prev) =>
          prev
            .map((item) => (item.id === res.trim.id ? res.trim : item))
            .sort((a, b) => a.name.localeCompare(b.name)),
        );
        notify.success(`Trim renamed to "${res.trim.name}".`);
      }
      setEditing(null);
      void refreshOverview();
    } catch (error) {
      notify.error(
        error instanceof ApiClientError
          ? error.message
          : "Failed to update catalog item.",
      );
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget.kind === "brand") {
        await adminApi.deleteBrand(deleteTarget.id);
        setBrands((prev) => prev.filter((item) => item.id !== deleteTarget.id));
        if (selectedBrandId === deleteTarget.id) {
          setSelectedBrandId(null);
          setSelectedModelId(null);
          setModels([]);
          setTrims([]);
          setExtModels([]);
          setExtTrims([]);
        }
        // Re-expose deleted brand in API list if present
        setExtBrands((prev) =>
          prev.map((row) =>
            row.name.toLowerCase() === deleteTarget.name.toLowerCase()
              ? { ...row, alreadyImported: false }
              : row,
          ),
        );
      } else if (deleteTarget.kind === "model") {
        await adminApi.deleteModel(deleteTarget.id);
        setModels((prev) => prev.filter((item) => item.id !== deleteTarget.id));
        if (selectedModelId === deleteTarget.id) {
          setSelectedModelId(null);
          setTrims([]);
          setExtTrims([]);
        }
        setExtModels((prev) =>
          prev.map((row) =>
            row.name.toLowerCase() === deleteTarget.name.toLowerCase()
              ? { ...row, alreadyImported: false }
              : row,
          ),
        );
      } else {
        await adminApi.deleteTrim(deleteTarget.id);
        setTrims((prev) => prev.filter((item) => item.id !== deleteTarget.id));
        setExtTrims((prev) =>
          prev.map((row) =>
            row.name.toLowerCase() === deleteTarget.name.toLowerCase()
              ? { ...row, alreadyImported: false }
              : row,
          ),
        );
      }
      notify.success(`"${deleteTarget.name}" deleted.`);
      setDeleteTarget(null);
      void refreshOverview();
    } catch (error) {
      notify.error(
        error instanceof ApiClientError
          ? error.message
          : "Failed to delete catalog item.",
      );
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  const selectedBrand = brands.find((b) => b.id === selectedBrandId) ?? null;
  const selectedModel = models.find((m) => m.id === selectedModelId) ?? null;

  const providerShortLabel =
    provider === "carapi" ? "CarAPI" : "NHTSA vPIC";

  return (
    <div className="space-y-6">
      {/* Header with Inline API Source Switcher */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA]">
            {dict.admin.consoleTitle}
          </p>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-[#0F172A] dark:text-white">
            {dict.admin.catalog.title}
          </h1>
          <p className="mt-1 text-sm text-[#64748B] dark:text-[#94A3B8]">
            {dict.admin.catalog.subtitle}
          </p>
        </div>

        <div className="flex flex-col items-end gap-1">
          <div className="flex items-center gap-2">
            <label
              htmlFor="catalog-source-select"
              className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]"
            >
              API Source
            </label>
            <select
              id="catalog-source-select"
              value={provider}
              onChange={(e) => setProvider(e.target.value as CatalogProviderName)}
              className="rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-3.5 py-2 text-xs font-semibold text-[#0F172A] shadow-xs focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 dark:border-[#334155] dark:bg-[#1E293B] dark:text-white"
            >
              {providers.length === 0 ? (
                <option value="carapi">CarAPI.app (Brands, Models &amp; Trims)</option>
              ) : (
                providers.map((item) => (
                  <option
                    key={item.name}
                    value={item.name}
                    disabled={!item.configured}
                  >
                    {item.label}
                    {!item.configured ? " (Key required)" : ""}
                  </option>
                ))
              )}
            </select>
          </div>
          {activeProviderInfo && (
            <p className="max-w-md text-right text-[11px] text-[#64748B] dark:text-[#94A3B8]">
              {activeProviderInfo.supportsTrims
                ? "Includes brands, models, trims & specs"
                : "Brands & models only (no trims)"}
            </p>
          )}
        </div>
      </div>

      {/* 3-Column Automatic Inline Catalog Picker */}
      <div className="grid gap-5 lg:grid-cols-3">
        {/* ================= COLUMN 1: BRANDS ================= */}
        <section className="flex flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] shadow-xs dark:border-[#334155] dark:bg-[#1E293B]">
          <div className="border-b border-[#E2E8F0] px-5 py-3.5 dark:border-[#334155]">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="font-display text-base font-bold text-[#0F172A] dark:text-white">
                  Brands
                </h2>
                <p className="text-[11px] tabular-nums text-[#64748B] dark:text-[#94A3B8]">
                  {brands.length} active · {availableExtBrands.length} from API
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCustomBrand((prev) => !prev)}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#E2E8F0] px-2.5 py-1 text-[11px] font-semibold text-[#475569] transition hover:bg-[#F1F5F9] dark:border-[#334155] dark:text-[#CBD5E1] dark:hover:bg-[#334155]"
              >
                <Plus className="h-3 w-3" />
                Custom
              </button>
            </div>

            <div className="relative mt-2.5">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
              <input
                type="search"
                value={brandFilter}
                maxLength={FIELD_LIMITS.adminSearchQuery.max}
                onChange={(e) => setBrandFilter(e.target.value)}
                placeholder="Search brands..."
                aria-label="Filter brands"
                className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-1.5 pr-2.5 pl-8 text-xs text-[#0F172A] placeholder-[#94A3B8] focus:border-[#2563EB] focus:outline-none dark:border-[#334155] dark:bg-[#0B1120] dark:text-white"
              />
            </div>

            <ViewFilterPills
              value={brandView}
              activeCount={brands.length}
              availableCount={availableExtBrands.length}
              onChange={setBrandView}
            />

            {showCustomBrand && (
              <form onSubmit={handleAddBrand} className="mt-2.5 flex gap-2">
                <input
                  type="text"
                  autoFocus
                  value={newBrandName}
                  maxLength={FIELD_LIMITS.catalogBrandName.max}
                  onChange={(e) => setNewBrandName(e.target.value)}
                  placeholder="Custom brand name"
                  aria-label="New brand name"
                  className="min-w-0 flex-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs text-[#0F172A] placeholder-[#94A3B8] focus:border-[#2563EB] focus:outline-none dark:border-[#334155] dark:bg-[#0B1120] dark:text-white"
                />
                <button
                  type="submit"
                  disabled={creatingKind === "brand" || !newBrandName.trim()}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#1D4ED8] disabled:opacity-50"
                >
                  {creatingKind === "brand" ? (
                    <LoadingSpinner size="xs" tone="inverse" srLabel="Adding" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  Add
                </button>
              </form>
            )}

            {checkedBrandIds.size > 0 && (
              <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-[#2563EB]/30 bg-[#EFF6FF] px-3 py-2 dark:border-[#2563EB]/40 dark:bg-[#2563EB]/15">
                <span className="text-xs font-bold tabular-nums text-[#1D4ED8] dark:text-[#93C5FD]">
                  {checkedBrandIds.size} selected
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCheckedBrandIds(new Set())}
                    className="text-[11px] font-semibold text-[#475569] hover:text-[#0F172A] dark:text-[#CBD5E1]"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    disabled={pickingBrandKey !== null}
                    onClick={() => {
                      const chosen = availableExtBrands.filter((b) =>
                        checkedBrandIds.has(b.externalId),
                      );
                      void handlePickBrands(chosen, false);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#2563EB] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
                  >
                    {pickingBrandKey === "bulk" && (
                      <LoadingSpinner
                        size="xs"
                        tone="inverse"
                        srLabel="Adding selected brands"
                      />
                    )}
                    Add Selected ({checkedBrandIds.size})
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="max-h-[540px] flex-1 overflow-y-auto p-2">
            {loadingBrands ? (
              <LoadingSpinner
                variant="section"
                size="sm"
                label="Loading brands..."
                className="py-10"
              />
            ) : (
              <div className="space-y-3">
                {/* Active brands in DB */}
                {brandView !== "available" && filteredBrands.length > 0 && (
                  <div>
                    <p className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-[#059669] dark:text-[#34D399]">
                      In Catalog ({filteredBrands.length})
                    </p>
                    <ul className="space-y-1">
                      {filteredBrands.map((brand) => {
                        const selected = brand.id === selectedBrandId;
                        const isEditingThis =
                          editing?.kind === "brand" && editing.id === brand.id;
                        return (
                          <li
                            key={brand.id}
                            className={`group flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm transition ${
                              selected
                                ? "bg-[#EFF6FF] text-[#1D4ED8] dark:bg-[#2563EB]/20 dark:text-[#93C5FD]"
                                : "text-[#0F172A] hover:bg-[#F8FAFC] dark:text-[#F8FAFC] dark:hover:bg-[#0B1120]/60"
                            }`}
                          >
                            {isEditingThis ? (
                              <div className="flex flex-1 items-center gap-1.5">
                                <input
                                  type="text"
                                  autoFocus
                                  maxLength={FIELD_LIMITS.catalogBrandName.max}
                                  value={editing.name}
                                  onChange={(e) =>
                                    setEditing({
                                      ...editing,
                                      name: e.target.value,
                                    })
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") void handleSaveEdit();
                                    if (e.key === "Escape") setEditing(null);
                                  }}
                                  className="min-w-0 flex-1 rounded-md border border-[#2563EB] bg-[#FFFFFF] px-2 py-1 text-xs text-[#0F172A] focus:outline-none dark:bg-[#0B1120] dark:text-white"
                                />
                                <button
                                  type="button"
                                  aria-label="Save brand name"
                                  disabled={savingEdit}
                                  onClick={() => void handleSaveEdit()}
                                  className="rounded-md bg-[#10B981] p-1 text-white hover:bg-[#059669]"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  aria-label="Cancel rename"
                                  onClick={() => setEditing(null)}
                                  className="rounded-md border border-[#E2E8F0] p-1 text-[#64748B] hover:bg-[#F1F5F9] dark:border-[#334155]"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ) : (
                              <>
                                  <button
                                    type="button"
                                    onClick={() => handleSelectBrand(brand.id)}
                                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                                  >
                                    <BrandLogo
                                      name={brand.name}
                                      slug={brand.slug}
                                      logoUrl={brand.logoUrl}
                                      size="sm"
                                    />
                                    <span className="min-w-0 flex-1">
                                      <span className="flex items-center gap-1.5 font-semibold">
                                        <span className="truncate">
                                          {brand.name}
                                        </span>
                                        <span
                                          aria-hidden="true"
                                          className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#10B981]"
                                        />
                                      </span>
                                      <span className="block truncate font-mono text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                                        {brand.slug}
                                      </span>
                                    </span>
                                  </button>
                                <div className="flex shrink-0 items-center gap-1 opacity-100 sm:opacity-0 sm:transition sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                                  <button
                                    type="button"
                                    aria-label={`Rename ${brand.name}`}
                                    onClick={() =>
                                      setEditing({
                                        kind: "brand",
                                        id: brand.id,
                                        name: brand.name,
                                      })
                                    }
                                    className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#E2E8F0]/70 hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:bg-[#334155] dark:hover:text-white"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={`Delete ${brand.name}`}
                                    onClick={() =>
                                      setDeleteTarget({
                                        kind: "brand",
                                        id: brand.id,
                                        name: brand.name,
                                      })
                                    }
                                    className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}

                {/* Available API brands */}
                {brandView !== "active" && (
                  <div>
                    <div className="sticky top-0 z-10 flex items-center justify-between gap-2 bg-[#FFFFFF]/95 px-2.5 py-1 backdrop-blur-xs dark:bg-[#1E293B]/95">
                      <p className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA]">
                        <Sparkles className="h-3 w-3" />
                        Available from {providerShortLabel} (
                        {filteredExtBrands.length})
                      </p>
                      {filteredExtBrands.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const capped = filteredExtBrands.slice(0, 100);
                            const allChecked = capped.every((item) =>
                              checkedBrandIds.has(item.externalId),
                            );
                            setCheckedBrandIds(
                              allChecked
                                ? new Set()
                                : new Set(capped.map((i) => i.externalId)),
                            );
                          }}
                          className="text-[10px] font-semibold text-[#2563EB] hover:underline dark:text-[#60A5FA]"
                        >
                          Select all
                        </button>
                      )}
                    </div>

                    {loadingExtBrands ? (
                      <LoadingSpinner
                        variant="section"
                        size="sm"
                        label={`Fetching brands from ${providerShortLabel}...`}
                        className="py-6"
                      />
                    ) : extBrandsError ? (
                      <p className="mx-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300">
                        {extBrandsError}
                      </p>
                    ) : filteredExtBrands.length === 0 ? (
                      <div className="p-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                        {brandFilter.trim() ? (
                          <div className="space-y-2">
                            <p>No brands match &ldquo;{brandFilter}&rdquo;.</p>
                            <button
                              type="button"
                              onClick={() =>
                                void createBrandByName(brandFilter)
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              Add &ldquo;{brandFilter.trim()}&rdquo; manually
                            </button>
                          </div>
                        ) : (
                          "All brands from this source are already in your catalog."
                        )}
                      </div>
                    ) : (
                      <ul className="space-y-1">
                        {filteredExtBrands.slice(0, 200).map((item) => {
                          const checked = checkedBrandIds.has(item.externalId);
                          const isPickingThis =
                            pickingBrandKey === item.externalId;
                          return (
                            <li
                              key={`${item.externalId}-${item.slug}`}
                              className={`flex items-center justify-between gap-2 rounded-xl border border-transparent px-2.5 py-2 text-sm transition ${
                                checked
                                  ? "border-[#2563EB]/30 bg-[#EFF6FF] dark:bg-[#2563EB]/10"
                                  : "hover:border-[#E2E8F0] hover:bg-[#F8FAFC] dark:hover:border-[#334155] dark:hover:bg-[#0B1120]/60"
                              }`}
                            >
                              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                                <input
                                  type="checkbox"
                                  aria-label={`Select ${item.name} from API`}
                                  checked={checked}
                                  onChange={() =>
                                    toggleSetId(
                                      setCheckedBrandIds,
                                      item.externalId,
                                    )
                                  }
                                  className="h-3.5 w-3.5 shrink-0 rounded border-[#CBD5E1] text-[#2563EB]"
                                />
                                <button
                                  type="button"
                                  disabled={pickingBrandKey !== null}
                                  onClick={() =>
                                    void handlePickBrands([item], true)
                                  }
                                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                                >
                                  <BrandLogo
                                    name={item.name}
                                    slug={item.slug}
                                    logoUrl={item.logoUrl}
                                    size="sm"
                                  />
                                  <span className="block truncate font-medium text-[#334155] dark:text-[#E2E8F0]">
                                    {item.name}
                                  </span>
                                </button>
                              </div>
                              <button
                                type="button"
                                data-testid={`pick-brand-${item.slug}`}
                                disabled={pickingBrandKey !== null}
                                onClick={() =>
                                  void handlePickBrands([item], true)
                                }
                                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#EFF6FF] px-2.5 py-1 text-[11px] font-bold text-[#2563EB] transition hover:bg-[#2563EB] hover:text-white disabled:opacity-50 dark:bg-[#2563EB]/20 dark:text-[#93C5FD] dark:hover:bg-[#2563EB] dark:hover:text-white"
                              >
                                {isPickingThis ? (
                                  <LoadingSpinner
                                    size="xs"
                                    srLabel={`Adding ${item.name}`}
                                  />
                                ) : (
                                  <>
                                    <Plus className="h-3 w-3" />
                                    Pick
                                  </>
                                )}
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                )}

                {brandView === "active" && filteredBrands.length === 0 && (
                  <p className="p-6 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                    No active brands match your filter.
                  </p>
                )}
              </div>
            )}
          </div>
        </section>

        {/* ================= COLUMN 2: MODELS ================= */}
        <section className="flex flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] shadow-xs dark:border-[#334155] dark:bg-[#1E293B]">
          <div className="border-b border-[#E2E8F0] px-5 py-3.5 dark:border-[#334155]">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="flex items-center gap-2 truncate font-display text-base font-bold text-[#0F172A] dark:text-white">
                  {selectedBrand && (
                    <BrandLogo
                      name={selectedBrand.name}
                      slug={selectedBrand.slug}
                      logoUrl={selectedBrand.logoUrl}
                      size="xs"
                    />
                  )}
                  <span className="truncate">
                    {selectedBrand ? `${selectedBrand.name} Models` : "Models"}
                  </span>
                </h2>
                <p className="text-[11px] tabular-nums text-[#64748B] dark:text-[#94A3B8]">
                  {selectedBrand
                    ? `${models.length} active · ${availableExtModels.length} from API`
                    : "Select a brand to load models"}
                </p>
              </div>
              <button
                type="button"
                disabled={!selectedBrandId}
                onClick={() => setShowCustomModel((prev) => !prev)}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#E2E8F0] px-2.5 py-1 text-[11px] font-semibold text-[#475569] transition hover:bg-[#F1F5F9] disabled:opacity-40 dark:border-[#334155] dark:text-[#CBD5E1] dark:hover:bg-[#334155]"
              >
                <Plus className="h-3 w-3" />
                Custom
              </button>
            </div>

            <div className="relative mt-2.5">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
              <input
                type="search"
                disabled={!selectedBrandId}
                value={modelFilter}
                maxLength={FIELD_LIMITS.adminSearchQuery.max}
                onChange={(e) => setModelFilter(e.target.value)}
                placeholder="Search models..."
                aria-label="Filter models"
                className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-1.5 pr-2.5 pl-8 text-xs text-[#0F172A] placeholder-[#94A3B8] focus:border-[#2563EB] focus:outline-none disabled:opacity-50 dark:border-[#334155] dark:bg-[#0B1120] dark:text-white"
              />
            </div>

            {selectedBrandId && (
              <ViewFilterPills
                value={modelView}
                activeCount={models.length}
                availableCount={availableExtModels.length}
                onChange={setModelView}
              />
            )}

            {showCustomModel && selectedBrandId && (
              <form onSubmit={handleAddModel} className="mt-2.5 flex gap-2">
                <input
                  type="text"
                  autoFocus
                  value={newModelName}
                  maxLength={FIELD_LIMITS.catalogModelName.max}
                  onChange={(e) => setNewModelName(e.target.value)}
                  placeholder={`Custom ${selectedBrand?.name ?? ""} model`}
                  aria-label="New model name"
                  className="min-w-0 flex-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs text-[#0F172A] placeholder-[#94A3B8] focus:border-[#2563EB] focus:outline-none dark:border-[#334155] dark:bg-[#0B1120] dark:text-white"
                />
                <button
                  type="submit"
                  disabled={creatingKind === "model" || !newModelName.trim()}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#1D4ED8] disabled:opacity-50"
                >
                  {creatingKind === "model" ? (
                    <LoadingSpinner size="xs" tone="inverse" srLabel="Adding" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  Add
                </button>
              </form>
            )}

            {checkedModelIds.size > 0 && (
              <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-[#2563EB]/30 bg-[#EFF6FF] px-3 py-2 dark:border-[#2563EB]/40 dark:bg-[#2563EB]/15">
                <span className="text-xs font-bold tabular-nums text-[#1D4ED8] dark:text-[#93C5FD]">
                  {checkedModelIds.size} selected
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCheckedModelIds(new Set())}
                    className="text-[11px] font-semibold text-[#475569] hover:text-[#0F172A] dark:text-[#CBD5E1]"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    disabled={pickingModelKey !== null}
                    onClick={() => {
                      const chosen = availableExtModels.filter((m) =>
                        checkedModelIds.has(m.externalId),
                      );
                      void handlePickModels(chosen, false);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#2563EB] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
                  >
                    {pickingModelKey === "bulk" && (
                      <LoadingSpinner
                        size="xs"
                        tone="inverse"
                        srLabel="Adding selected models"
                      />
                    )}
                    Add Selected ({checkedModelIds.size})
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="max-h-[540px] flex-1 overflow-y-auto p-2">
            {!selectedBrandId ? (
              <p className="p-8 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                Click or pick a brand on the left to automatically load its
                models from {providerShortLabel}.
              </p>
            ) : loadingModels ? (
              <LoadingSpinner
                variant="section"
                size="sm"
                label="Loading models..."
                className="py-10"
              />
            ) : (
              <div className="space-y-3">
                {/* Active models in DB */}
                {modelView !== "available" && filteredModels.length > 0 && (
                  <div>
                    <p className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-[#059669] dark:text-[#34D399]">
                      In Catalog ({filteredModels.length})
                    </p>
                    <ul className="space-y-1">
                      {filteredModels.map((model) => {
                        const selected = model.id === selectedModelId;
                        const isEditingThis =
                          editing?.kind === "model" && editing.id === model.id;
                        return (
                          <li
                            key={model.id}
                            className={`group flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm transition ${
                              selected
                                ? "bg-[#EFF6FF] text-[#1D4ED8] dark:bg-[#2563EB]/20 dark:text-[#93C5FD]"
                                : "text-[#0F172A] hover:bg-[#F8FAFC] dark:text-[#F8FAFC] dark:hover:bg-[#0B1120]/60"
                            }`}
                          >
                            {isEditingThis ? (
                              <div className="flex flex-1 items-center gap-1.5">
                                <input
                                  type="text"
                                  autoFocus
                                  maxLength={FIELD_LIMITS.catalogModelName.max}
                                  value={editing.name}
                                  onChange={(e) =>
                                    setEditing({
                                      ...editing,
                                      name: e.target.value,
                                    })
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") void handleSaveEdit();
                                    if (e.key === "Escape") setEditing(null);
                                  }}
                                  className="min-w-0 flex-1 rounded-md border border-[#2563EB] bg-[#FFFFFF] px-2 py-1 text-xs text-[#0F172A] focus:outline-none dark:bg-[#0B1120] dark:text-white"
                                />
                                <button
                                  type="button"
                                  aria-label="Save model name"
                                  disabled={savingEdit}
                                  onClick={() => void handleSaveEdit()}
                                  className="rounded-md bg-[#10B981] p-1 text-white hover:bg-[#059669]"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  aria-label="Cancel rename"
                                  onClick={() => setEditing(null)}
                                  className="rounded-md border border-[#E2E8F0] p-1 text-[#64748B] hover:bg-[#F1F5F9] dark:border-[#334155]"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleSelectModel(model.id)}
                                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                                >
                                  <span
                                    aria-hidden="true"
                                    className="h-2 w-2 shrink-0 rounded-full bg-[#10B981]"
                                  />
                                  <span className="min-w-0 flex-1">
                                    <span className="block truncate font-semibold">
                                      {model.name}
                                    </span>
                                    <span className="block truncate font-mono text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                                      {model.slug}
                                    </span>
                                  </span>
                                </button>
                                <div className="flex shrink-0 items-center gap-1 opacity-100 sm:opacity-0 sm:transition sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                                  <button
                                    type="button"
                                    aria-label={`Rename ${model.name}`}
                                    onClick={() =>
                                      setEditing({
                                        kind: "model",
                                        id: model.id,
                                        name: model.name,
                                      })
                                    }
                                    className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#E2E8F0]/70 hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:bg-[#334155] dark:hover:text-white"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={`Delete ${model.name}`}
                                    onClick={() =>
                                      setDeleteTarget({
                                        kind: "model",
                                        id: model.id,
                                        name: model.name,
                                      })
                                    }
                                    className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}

                {/* Available API models */}
                {modelView !== "active" && (
                  <div>
                    <div className="sticky top-0 z-10 flex items-center justify-between gap-2 bg-[#FFFFFF]/95 px-2.5 py-1 backdrop-blur-xs dark:bg-[#1E293B]/95">
                      <p className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA]">
                        <Sparkles className="h-3 w-3" />
                        Available from {providerShortLabel} (
                        {filteredExtModels.length})
                      </p>
                      {filteredExtModels.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const capped = filteredExtModels.slice(0, 100);
                            const allChecked = capped.every((item) =>
                              checkedModelIds.has(item.externalId),
                            );
                            setCheckedModelIds(
                              allChecked
                                ? new Set()
                                : new Set(capped.map((i) => i.externalId)),
                            );
                          }}
                          className="text-[10px] font-semibold text-[#2563EB] hover:underline dark:text-[#60A5FA]"
                        >
                          Select all
                        </button>
                      )}
                    </div>

                    {loadingExtModels ? (
                      <LoadingSpinner
                        variant="section"
                        size="sm"
                        label={`Fetching ${selectedBrand?.name ?? ""} models from ${providerShortLabel}...`}
                        className="py-6"
                      />
                    ) : extModelsError ? (
                      <p className="mx-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300">
                        {extModelsError}
                      </p>
                    ) : filteredExtModels.length === 0 ? (
                      <div className="space-y-2.5 p-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                        {modelFilter.trim() ? (
                          <>
                            <p>No models match &ldquo;{modelFilter}&rdquo;.</p>
                            <button
                              type="button"
                              onClick={() =>
                                void createModelByName(modelFilter)
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              Add &ldquo;{modelFilter.trim()}&rdquo; manually
                            </button>
                          </>
                        ) : extModels.length === 0 && provider === "carapi" ? (
                          <>
                            <p>
                              No models in CarAPI for{" "}
                              <strong>{selectedBrand?.name}</strong> (US-market
                              catalog).
                            </p>
                            <button
                              type="button"
                              onClick={() => setProvider("nhtsa")}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#2563EB]/30 bg-[#EFF6FF] px-3 py-1.5 text-xs font-semibold text-[#2563EB] hover:bg-[#2563EB] hover:text-white dark:bg-[#2563EB]/20 dark:text-[#93C5FD]"
                            >
                              Switch to NHTSA vPIC
                            </button>
                          </>
                        ) : (
                          "All models from this source are already in your catalog."
                        )}
                      </div>
                    ) : (
                      <ul className="space-y-1">
                        {filteredExtModels.slice(0, 200).map((item) => {
                          const checked = checkedModelIds.has(item.externalId);
                          const isPickingThis =
                            pickingModelKey === item.externalId;
                          return (
                            <li
                              key={`${item.externalId}-${item.slug}`}
                              className={`flex items-center justify-between gap-2 rounded-xl border border-transparent px-2.5 py-2 text-sm transition ${
                                checked
                                  ? "border-[#2563EB]/30 bg-[#EFF6FF] dark:bg-[#2563EB]/10"
                                  : "hover:border-[#E2E8F0] hover:bg-[#F8FAFC] dark:hover:border-[#334155] dark:hover:bg-[#0B1120]/60"
                              }`}
                            >
                              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                                <input
                                  type="checkbox"
                                  aria-label={`Select ${item.name} from API`}
                                  checked={checked}
                                  onChange={() =>
                                    toggleSetId(
                                      setCheckedModelIds,
                                      item.externalId,
                                    )
                                  }
                                  className="h-3.5 w-3.5 shrink-0 rounded border-[#CBD5E1] text-[#2563EB]"
                                />
                                <button
                                  type="button"
                                  disabled={pickingModelKey !== null}
                                  onClick={() =>
                                    void handlePickModels([item], true)
                                  }
                                  className="min-w-0 flex-1 text-left"
                                >
                                  <span className="block truncate font-medium text-[#334155] dark:text-[#E2E8F0]">
                                    {item.name}
                                  </span>
                                </button>
                              </div>
                              <button
                                type="button"
                                data-testid={`pick-model-${item.slug}`}
                                disabled={pickingModelKey !== null}
                                onClick={() =>
                                  void handlePickModels([item], true)
                                }
                                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#EFF6FF] px-2.5 py-1 text-[11px] font-bold text-[#2563EB] transition hover:bg-[#2563EB] hover:text-white disabled:opacity-50 dark:bg-[#2563EB]/20 dark:text-[#93C5FD] dark:hover:bg-[#2563EB] dark:hover:text-white"
                              >
                                {isPickingThis ? (
                                  <LoadingSpinner
                                    size="xs"
                                    srLabel={`Adding ${item.name}`}
                                  />
                                ) : (
                                  <>
                                    <Plus className="h-3 w-3" />
                                    Pick
                                  </>
                                )}
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                )}

                {modelView === "active" && filteredModels.length === 0 && (
                  <p className="p-6 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                    No active models match your filter.
                  </p>
                )}
              </div>
            )}
          </div>
        </section>

        {/* ================= COLUMN 3: TRIMS ================= */}
        <section className="flex flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] shadow-xs dark:border-[#334155] dark:bg-[#1E293B]">
          <div className="border-b border-[#E2E8F0] px-5 py-3.5 dark:border-[#334155]">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="truncate font-display text-base font-bold text-[#0F172A] dark:text-white">
                  {selectedModel ? `${selectedModel.name} Trims` : "Trims"}
                </h2>
                <p className="text-[11px] tabular-nums text-[#64748B] dark:text-[#94A3B8]">
                  {selectedModel
                    ? `${trims.length} active · ${availableExtTrims.length} from API`
                    : "Select a model to load trims"}
                </p>
              </div>
              <button
                type="button"
                disabled={!selectedModelId}
                onClick={() => setShowCustomTrim((prev) => !prev)}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#E2E8F0] px-2.5 py-1 text-[11px] font-semibold text-[#475569] transition hover:bg-[#F1F5F9] disabled:opacity-40 dark:border-[#334155] dark:text-[#CBD5E1] dark:hover:bg-[#334155]"
              >
                <Plus className="h-3 w-3" />
                Custom
              </button>
            </div>

            <div className="relative mt-2.5">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
              <input
                type="search"
                disabled={!selectedModelId}
                value={trimFilter}
                maxLength={FIELD_LIMITS.adminSearchQuery.max}
                onChange={(e) => setTrimFilter(e.target.value)}
                placeholder="Search trims..."
                aria-label="Filter trims"
                className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-1.5 pr-2.5 pl-8 text-xs text-[#0F172A] placeholder-[#94A3B8] focus:border-[#2563EB] focus:outline-none disabled:opacity-50 dark:border-[#334155] dark:bg-[#0B1120] dark:text-white"
              />
            </div>

            {selectedModelId && (
              <ViewFilterPills
                value={trimView}
                activeCount={trims.length}
                availableCount={availableExtTrims.length}
                onChange={setTrimView}
              />
            )}

            {showCustomTrim && selectedModelId && (
              <form onSubmit={handleAddTrim} className="mt-2.5 flex gap-2">
                <input
                  type="text"
                  autoFocus
                  value={newTrimName}
                  maxLength={FIELD_LIMITS.catalogTrimName.max}
                  onChange={(e) => setNewTrimName(e.target.value)}
                  placeholder={`Custom ${selectedModel?.name ?? ""} trim`}
                  aria-label="New trim name"
                  className="min-w-0 flex-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs text-[#0F172A] placeholder-[#94A3B8] focus:border-[#2563EB] focus:outline-none dark:border-[#334155] dark:bg-[#0B1120] dark:text-white"
                />
                <button
                  type="submit"
                  disabled={creatingKind === "trim" || !newTrimName.trim()}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#1D4ED8] disabled:opacity-50"
                >
                  {creatingKind === "trim" ? (
                    <LoadingSpinner size="xs" tone="inverse" srLabel="Adding" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  Add
                </button>
              </form>
            )}

            {checkedTrimIds.size > 0 && (
              <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-[#2563EB]/30 bg-[#EFF6FF] px-3 py-2 dark:border-[#2563EB]/40 dark:bg-[#2563EB]/15">
                <span className="text-xs font-bold tabular-nums text-[#1D4ED8] dark:text-[#93C5FD]">
                  {checkedTrimIds.size} selected
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCheckedTrimIds(new Set())}
                    className="text-[11px] font-semibold text-[#475569] hover:text-[#0F172A] dark:text-[#CBD5E1]"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    disabled={pickingTrimKey !== null}
                    onClick={() => {
                      const chosen = availableExtTrims.filter((t) =>
                        checkedTrimIds.has(t.externalId),
                      );
                      void handlePickTrims(chosen, false);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#2563EB] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
                  >
                    {pickingTrimKey === "bulk" && (
                      <LoadingSpinner
                        size="xs"
                        tone="inverse"
                        srLabel="Adding selected trims"
                      />
                    )}
                    Add Selected ({checkedTrimIds.size})
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="max-h-[540px] flex-1 overflow-y-auto p-2">
            {!selectedModelId ? (
              <p className="p-8 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                Click or pick a model in the middle column to automatically load
                its trims and default specs.
              </p>
            ) : loadingTrims ? (
              <LoadingSpinner
                variant="section"
                size="sm"
                label="Loading trims..."
                className="py-10"
              />
            ) : (
              <div className="space-y-3">
                {/* Active trims in DB */}
                {trimView !== "available" && filteredTrims.length > 0 && (
                  <div>
                    <p className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-[#059669] dark:text-[#34D399]">
                      In Catalog ({filteredTrims.length})
                    </p>
                    <ul className="space-y-1">
                      {filteredTrims.map((trim) => {
                        const isEditingThis =
                          editing?.kind === "trim" && editing.id === trim.id;
                        return (
                          <li
                            key={trim.id}
                            className="group flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm text-[#0F172A] transition hover:bg-[#F8FAFC] dark:text-[#F8FAFC] dark:hover:bg-[#0B1120]/60"
                          >
                            {isEditingThis ? (
                              <div className="flex flex-1 items-center gap-1.5">
                                <input
                                  type="text"
                                  autoFocus
                                  maxLength={FIELD_LIMITS.catalogTrimName.max}
                                  value={editing.name}
                                  onChange={(e) =>
                                    setEditing({
                                      ...editing,
                                      name: e.target.value,
                                    })
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") void handleSaveEdit();
                                    if (e.key === "Escape") setEditing(null);
                                  }}
                                  className="min-w-0 flex-1 rounded-md border border-[#2563EB] bg-[#FFFFFF] px-2 py-1 text-xs text-[#0F172A] focus:outline-none dark:bg-[#0B1120] dark:text-white"
                                />
                                <button
                                  type="button"
                                  aria-label="Save trim name"
                                  disabled={savingEdit}
                                  onClick={() => void handleSaveEdit()}
                                  className="rounded-md bg-[#10B981] p-1 text-white hover:bg-[#059669]"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  aria-label="Cancel rename"
                                  onClick={() => setEditing(null)}
                                  className="rounded-md border border-[#E2E8F0] p-1 text-[#64748B] hover:bg-[#F1F5F9] dark:border-[#334155]"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ) : (
                              <>
                                <div className="flex min-w-0 flex-1 items-start gap-2">
                                  <span
                                    aria-hidden="true"
                                    className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#10B981]"
                                  />
                                  <div className="min-w-0 flex-1">
                                    <p className="truncate font-semibold">
                                      {trim.name}
                                    </p>
                                    <div className="mt-0.5 flex flex-wrap items-center gap-1">
                                      <span className="truncate font-mono text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                                        {trim.slug}
                                      </span>
                                      {trim.defaultFuelType && (
                                        <span className="rounded bg-[#E2E8F0] px-1.5 py-0.5 text-[9px] font-semibold text-[#334155] dark:bg-[#334155] dark:text-[#CBD5E1]">
                                          {
                                            FUEL_TYPE_LABELS[
                                              trim.defaultFuelType
                                            ]
                                          }
                                        </span>
                                      )}
                                      {trim.defaultTransmission && (
                                        <span className="rounded bg-[#E2E8F0] px-1.5 py-0.5 text-[9px] font-semibold text-[#334155] dark:bg-[#334155] dark:text-[#CBD5E1]">
                                          {
                                            TRANSMISSION_LABELS[
                                              trim.defaultTransmission
                                            ]
                                          }
                                        </span>
                                      )}
                                      {trim.defaultBodyType && (
                                        <span className="rounded bg-[#E2E8F0] px-1.5 py-0.5 text-[9px] font-semibold text-[#334155] dark:bg-[#334155] dark:text-[#CBD5E1]">
                                          {
                                            BODY_TYPE_LABELS[
                                              trim.defaultBodyType
                                            ]
                                          }
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>
                                <div className="flex shrink-0 items-center gap-1 opacity-100 sm:opacity-0 sm:transition sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                                  <button
                                    type="button"
                                    aria-label={`Rename ${trim.name}`}
                                    onClick={() =>
                                      setEditing({
                                        kind: "trim",
                                        id: trim.id,
                                        name: trim.name,
                                      })
                                    }
                                    className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#E2E8F0]/70 hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:bg-[#334155] dark:hover:text-white"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={`Delete ${trim.name}`}
                                    onClick={() =>
                                      setDeleteTarget({
                                        kind: "trim",
                                        id: trim.id,
                                        name: trim.name,
                                      })
                                    }
                                    className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}

                {/* Available API trims */}
                {trimView !== "active" && (
                  <div>
                    <div className="sticky top-0 z-10 flex items-center justify-between gap-2 bg-[#FFFFFF]/95 px-2.5 py-1 backdrop-blur-xs dark:bg-[#1E293B]/95">
                      <p className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA]">
                        <Sparkles className="h-3 w-3" />
                        Available from {providerShortLabel} (
                        {filteredExtTrims.length})
                      </p>
                      {filteredExtTrims.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const capped = filteredExtTrims.slice(0, 100);
                            const allChecked = capped.every((item) =>
                              checkedTrimIds.has(item.externalId),
                            );
                            setCheckedTrimIds(
                              allChecked
                                ? new Set()
                                : new Set(capped.map((i) => i.externalId)),
                            );
                          }}
                          className="text-[10px] font-semibold text-[#2563EB] hover:underline dark:text-[#60A5FA]"
                        >
                          Select all
                        </button>
                      )}
                    </div>

                    {loadingExtTrims ? (
                      <LoadingSpinner
                        variant="section"
                        size="sm"
                        label={`Fetching trims from ${providerShortLabel}...`}
                        className="py-6"
                      />
                    ) : !extTrimsSupported ? (
                      <div className="mx-2 space-y-2 rounded-xl border border-blue-200 bg-blue-50 p-3.5 text-xs text-blue-900 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-200">
                        <p className="flex items-center gap-1.5 font-bold">
                          <Info className="h-3.5 w-3.5 shrink-0 text-[#2563EB] dark:text-[#60A5FA]" />
                          NHTSA doesn&apos;t include trims
                        </p>
                        <button
                          type="button"
                          onClick={() => setProvider("carapi")}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#2563EB] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#1D4ED8]"
                        >
                          Switch to CarAPI.app for trims
                        </button>
                      </div>
                    ) : extTrimsError ? (
                      <p className="mx-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300">
                        {extTrimsError}
                      </p>
                    ) : filteredExtTrims.length === 0 ? (
                      <div className="space-y-2 p-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                        {trimFilter.trim() ? (
                          <>
                            <p>No trims match &ldquo;{trimFilter}&rdquo;.</p>
                            <button
                              type="button"
                              onClick={() => void createTrimByName(trimFilter)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              Add &ldquo;{trimFilter.trim()}&rdquo; manually
                            </button>
                          </>
                        ) : (
                          "No additional trims available from this source for this model."
                        )}
                      </div>
                    ) : (
                      <ul className="space-y-1">
                        {filteredExtTrims.slice(0, 200).map((item) => {
                          const checked = checkedTrimIds.has(item.externalId);
                          const isPickingThis =
                            pickingTrimKey === item.externalId;
                          return (
                            <li
                              key={`${item.externalId}-${item.slug}`}
                              className={`flex items-center justify-between gap-2 rounded-xl border border-transparent px-2.5 py-2 text-sm transition ${
                                checked
                                  ? "border-[#2563EB]/30 bg-[#EFF6FF] dark:bg-[#2563EB]/10"
                                  : "hover:border-[#E2E8F0] hover:bg-[#F8FAFC] dark:hover:border-[#334155] dark:hover:bg-[#0B1120]/60"
                              }`}
                            >
                              <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2.5">
                                <input
                                  type="checkbox"
                                  aria-label={`Select ${item.name} from API`}
                                  checked={checked}
                                  onChange={() =>
                                    toggleSetId(
                                      setCheckedTrimIds,
                                      item.externalId,
                                    )
                                  }
                                  className="mt-1 h-3.5 w-3.5 shrink-0 rounded border-[#CBD5E1] text-[#2563EB]"
                                />
                                <div className="min-w-0 flex-1">
                                  <span className="block truncate font-medium text-[#334155] dark:text-[#E2E8F0]">
                                    {item.name}
                                  </span>
                                  <div className="mt-0.5 flex flex-wrap items-center gap-1">
                                    {item.defaultFuelType && (
                                      <span className="rounded bg-[#E2E8F0] px-1.5 py-0.5 text-[9px] font-semibold text-[#334155] dark:bg-[#334155] dark:text-[#CBD5E1]">
                                        {FUEL_TYPE_LABELS[item.defaultFuelType]}
                                      </span>
                                    )}
                                    {item.defaultTransmission && (
                                      <span className="rounded bg-[#E2E8F0] px-1.5 py-0.5 text-[9px] font-semibold text-[#334155] dark:bg-[#334155] dark:text-[#CBD5E1]">
                                        {
                                          TRANSMISSION_LABELS[
                                            item.defaultTransmission
                                          ]
                                        }
                                      </span>
                                    )}
                                    {item.defaultBodyType && (
                                      <span className="rounded bg-[#E2E8F0] px-1.5 py-0.5 text-[9px] font-semibold text-[#334155] dark:bg-[#334155] dark:text-[#CBD5E1]">
                                        {BODY_TYPE_LABELS[item.defaultBodyType]}
                                      </span>
                                    )}
                                    {item.yearFrom && (
                                      <span className="text-[9px] tabular-nums text-[#64748B] dark:text-[#94A3B8]">
                                        {item.yearFrom}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </label>
                              <button
                                type="button"
                                data-testid={`pick-trim-${item.slug}`}
                                disabled={pickingTrimKey !== null}
                                onClick={() =>
                                  void handlePickTrims([item], true)
                                }
                                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#EFF6FF] px-2.5 py-1 text-[11px] font-bold text-[#2563EB] transition hover:bg-[#2563EB] hover:text-white disabled:opacity-50 dark:bg-[#2563EB]/20 dark:text-[#93C5FD] dark:hover:bg-[#2563EB] dark:hover:text-white"
                              >
                                {isPickingThis ? (
                                  <LoadingSpinner
                                    size="xs"
                                    srLabel={`Adding ${item.name}`}
                                  />
                                ) : (
                                  <>
                                    <Plus className="h-3 w-3" />
                                    Pick
                                  </>
                                )}
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                )}

                {trimView === "active" && filteredTrims.length === 0 && (
                  <p className="p-6 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                    No active trims match your filter.
                  </p>
                )}
              </div>
            )}
          </div>
        </section>
      </div>

      <ConfirmModal
        open={deleteTarget !== null}
        title={
          deleteTarget
            ? `Delete ${deleteTarget.kind} "${deleteTarget.name}"?`
            : "Delete item?"
        }
        description="If any child models, trims, or vehicle listings reference this entry, the server will block deletion with a 409 Conflict notice."
        confirmLabel="Confirm Delete"
        tone="danger"
        busy={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
