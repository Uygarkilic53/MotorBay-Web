"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  BodyType,
  FIELD_LIMITS,
  FuelType,
  getMaxVehicleYear,
  Transmission,
  type BrandDto,
  type ListingFilterInput,
  type ListingSort,
  type ModelDto,
  type PaginatedListingsResponse,
  type TrimDto,
} from "@repo/shared";
import {
  BadgeCheck,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import { LoadingSpinner } from "@/components/loading-spinner";
import { VehicleCard } from "@/components/vehicle-card";
import { ApiClientError, buildListingQueryString, catalogApi, listingsApi } from "@/lib/api";
import {
  getBodyTypeLabel,
  getFuelTypeLabel,
  getTransmissionLabel,
} from "@/lib/format";
import { notify } from "@/lib/toast";
import { useI18n } from "@/providers/auth-provider";

interface MarketplaceHomeProps {
  initialBrands: BrandDto[];
  initialData: PaginatedListingsResponse;
  initialFilters: Partial<ListingFilterInput>;
}

const CITY_SUGGESTIONS = [
  "İstanbul",
  "Ankara",
  "İzmir",
  "Bursa",
  "Antalya",
  "Eskişehir",
];

export function MarketplaceHome({
  initialBrands,
  initialData,
  initialFilters,
}: MarketplaceHomeProps) {
  const router = useRouter();
  const { language, dict, fmt } = useI18n();

  const [brands] = useState<BrandDto[]>(initialBrands);
  const [models, setModels] = useState<ModelDto[]>([]);
  const [trims, setTrims] = useState<TrimDto[]>([]);

  const [filters, setFilters] = useState<Partial<ListingFilterInput>>({
    sort: "featured",
    page: 1,
    limit: 12,
    ...initialFilters,
  });

  const [data, setData] = useState<PaginatedListingsResponse>(initialData);
  const [loading, setLoading] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  // Hero quick-search state synced from filters
  const [heroBrandId, setHeroBrandId] = useState(initialFilters.brandId ?? "");
  const [heroModelId, setHeroModelId] = useState(initialFilters.modelId ?? "");
  const [heroCity, setHeroCity] = useState(initialFilters.city ?? "");
  const [heroMaxPrice, setHeroMaxPrice] = useState(
    initialFilters.maxPrice ? String(initialFilters.maxPrice) : "",
  );
  const [heroModels, setHeroModels] = useState<ModelDto[]>([]);

  const initialFiltersSignature = JSON.stringify(initialFilters);
  useEffect(() => {
    const synced: Partial<ListingFilterInput> = {
      sort: "featured",
      page: 1,
      limit: 12,
      ...initialFilters,
    };
    setFilters(synced);
    setData(initialData);
    setHeroBrandId(synced.brandId ?? "");
    setHeroModelId(synced.modelId ?? "");
    setHeroCity(synced.city ?? "");
    setHeroMaxPrice(synced.maxPrice ? String(synced.maxPrice) : "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialFiltersSignature, initialData]);

  useEffect(() => {
    if (!filters.brandId) {
      setModels([]);
      return;
    }
    let active = true;
    catalogApi
      .models(filters.brandId)
      .then((res) => {
        if (active) setModels(res.models);
      })
      .catch(() => {
        if (active) setModels([]);
      });
    return () => {
      active = false;
    };
  }, [filters.brandId]);

  useEffect(() => {
    if (!filters.modelId) {
      setTrims([]);
      return;
    }
    let active = true;
    catalogApi
      .trims(filters.modelId)
      .then((res) => {
        if (active) setTrims(res.trims);
      })
      .catch(() => {
        if (active) setTrims([]);
      });
    return () => {
      active = false;
    };
  }, [filters.modelId]);

  useEffect(() => {
    if (!heroBrandId) {
      setHeroModels([]);
      return;
    }
    let active = true;
    catalogApi
      .models(heroBrandId)
      .then((res) => {
        if (active) setHeroModels(res.models);
      })
      .catch(() => {
        if (active) setHeroModels([]);
      });
    return () => {
      active = false;
    };
  }, [heroBrandId]);

  async function applyFilters(next: Partial<ListingFilterInput>) {
    const cleaned: Partial<ListingFilterInput> = {
      ...next,
      sort: next.sort ?? "featured",
      page: next.page ?? 1,
      limit: next.limit ?? 12,
    };

    setFilters(cleaned);
    setHeroBrandId(cleaned.brandId ?? "");
    setHeroModelId(cleaned.modelId ?? "");
    setHeroCity(cleaned.city ?? "");
    setHeroMaxPrice(cleaned.maxPrice ? String(cleaned.maxPrice) : "");

    const query = buildListingQueryString({
      ...cleaned,
      page: cleaned.page === 1 ? undefined : cleaned.page,
      limit: cleaned.limit === 12 ? undefined : cleaned.limit,
      sort: cleaned.sort === "featured" ? undefined : cleaned.sort,
    });
    router.replace(`/${query}`, { scroll: false });

    setLoading(true);
    try {
      const response = await listingsApi.search(cleaned);
      setData(response);
    } catch (error) {
      const message =
        error instanceof ApiClientError
          ? error.message
          : dict.home.loadListingsError;
      notify.error(message);
    } finally {
      setLoading(false);
    }
  }

  function handleHeroSubmit(event: FormEvent) {
    event.preventDefault();
    void applyFilters({
      ...filters,
      brandId: heroBrandId || undefined,
      modelId: heroModelId || undefined,
      trimId: heroModelId ? filters.trimId : undefined,
      city: heroCity.trim() || undefined,
      maxPrice: heroMaxPrice ? Number(heroMaxPrice) : undefined,
      page: 1,
    });
  }

  function handleReset() {
    void applyFilters({
      sort: "featured",
      page: 1,
      limit: 12,
    });
  }

  const activeFilterChips = useMemo(() => {
    const chips: Array<{ key: string; label: string; clear: () => void }> = [];

    if (filters.q) {
      chips.push({
        key: "q",
        label: `Search: "${filters.q}"`,
        clear: () => void applyFilters({ ...filters, q: undefined, page: 1 }),
      });
    }
    if (filters.brandId) {
      const name =
        brands.find((b) => b.id === filters.brandId)?.name ?? "Brand";
      chips.push({
        key: "brandId",
        label: `Brand: ${name}`,
        clear: () =>
          void applyFilters({
            ...filters,
            brandId: undefined,
            modelId: undefined,
            trimId: undefined,
            page: 1,
          }),
      });
    }
    if (filters.modelId) {
      const name =
        models.find((m) => m.id === filters.modelId)?.name ?? "Model";
      chips.push({
        key: "modelId",
        label: `Model: ${name}`,
        clear: () =>
          void applyFilters({
            ...filters,
            modelId: undefined,
            trimId: undefined,
            page: 1,
          }),
      });
    }
    if (filters.fuelType) {
      chips.push({
        key: "fuelType",
        label: getFuelTypeLabel(filters.fuelType, language),
        clear: () =>
          void applyFilters({ ...filters, fuelType: undefined, page: 1 }),
      });
    }
    if (filters.transmission) {
      chips.push({
        key: "transmission",
        label: getTransmissionLabel(filters.transmission, language),
        clear: () =>
          void applyFilters({ ...filters, transmission: undefined, page: 1 }),
      });
    }
    if (filters.bodyType) {
      chips.push({
        key: "bodyType",
        label: getBodyTypeLabel(filters.bodyType, language),
        clear: () =>
          void applyFilters({ ...filters, bodyType: undefined, page: 1 }),
      });
    }
    if (filters.city) {
      chips.push({
        key: "city",
        label: `${dict.home.cityLabel}: ${filters.city}`,
        clear: () => void applyFilters({ ...filters, city: undefined, page: 1 }),
      });
    }
    if (filters.dealerSlug) {
      chips.push({
        key: "dealerSlug",
        label: fmt(dict.home.dealerFilterBadge, { slug: filters.dealerSlug }),
        clear: () =>
          void applyFilters({ ...filters, dealerSlug: undefined, page: 1 }),
      });
    }
    if (filters.verifiedDealersOnly) {
      chips.push({
        key: "verified",
        label: dict.home.verifiedOnlyLabel,
        clear: () =>
          void applyFilters({
            ...filters,
            verifiedDealersOnly: undefined,
            page: 1,
          }),
      });
    }
    return chips;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters, brands, models, language, dict, fmt]);

  const filterSidebarContent = (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-base font-bold text-[#0F172A] dark:text-white">
          {dict.home.filtersTitle}
        </h2>
        <button
          type="button"
          onClick={handleReset}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline dark:text-[#60A5FA]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          {dict.common.reset}
        </button>
      </div>

      <div>
        <label
          htmlFor="filter-q"
          className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]"
        >
          {dict.common.search}
        </label>
        <input
          id="filter-q"
          type="text"
          maxLength={FIELD_LIMITS.searchQuery.max}
          value={filters.q ?? ""}
          onChange={(e) =>
            void applyFilters({
              ...filters,
              q: e.target.value || undefined,
              page: 1,
            })
          }
          placeholder={dict.home.searchPlaceholder}
          className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none dark:border-[#334155] dark:bg-[#0B1120] dark:text-white"
        />
      </div>

      <div className="space-y-3">
        <div>
          <label
            htmlFor="filter-brand"
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]"
          >
            {dict.home.brandLabel}
          </label>
          <select
            id="filter-brand"
            value={filters.brandId ?? ""}
            onChange={(e) =>
              void applyFilters({
                ...filters,
                brandId: e.target.value || undefined,
                modelId: undefined,
                trimId: undefined,
                page: 1,
              })
            }
            className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none dark:border-[#334155] dark:bg-[#0B1120] dark:text-white"
          >
            <option value="">{dict.home.allBrands}</option>
            {brands.map((brand) => (
              <option key={brand.id} value={brand.id}>
                {brand.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="filter-model"
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]"
          >
            {dict.home.modelLabel}
          </label>
          <select
            id="filter-model"
            disabled={!filters.brandId}
            value={filters.modelId ?? ""}
            onChange={(e) =>
              void applyFilters({
                ...filters,
                modelId: e.target.value || undefined,
                trimId: undefined,
                page: 1,
              })
            }
            className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none disabled:opacity-50 dark:border-[#334155] dark:bg-[#0B1120] dark:text-white"
          >
            <option value="">{dict.home.allModels}</option>
            {models.map((model) => (
              <option key={model.id} value={model.id}>
                {model.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="filter-trim"
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]"
          >
            {dict.listingForm.trimLabel}
          </label>
          <select
            id="filter-trim"
            disabled={!filters.modelId}
            value={filters.trimId ?? ""}
            onChange={(e) =>
              void applyFilters({
                ...filters,
                trimId: e.target.value || undefined,
                page: 1,
              })
            }
            className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none disabled:opacity-50 dark:border-[#334155] dark:bg-[#0B1120] dark:text-white"
          >
            <option value="">{dict.common.all}</option>
            {trims.map((trim) => (
              <option key={trim.id} value={trim.id}>
                {trim.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
          {dict.home.priceRange}
        </p>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            min={0}
            max={FIELD_LIMITS.listingPrice.max}
            aria-label={dict.home.minPriceLabel}
            placeholder={dict.home.minPlaceholder}
            value={filters.minPrice ?? ""}
            onChange={(e) =>
              void applyFilters({
                ...filters,
                minPrice: e.target.value ? Number(e.target.value) : undefined,
                page: 1,
              })
            }
            className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none dark:border-[#334155] dark:bg-[#0B1120] dark:text-white"
          />
          <input
            type="number"
            min={0}
            max={FIELD_LIMITS.listingPrice.max}
            aria-label={dict.home.maxPriceLabel}
            placeholder={dict.home.maxPlaceholder}
            value={filters.maxPrice ?? ""}
            onChange={(e) =>
              void applyFilters({
                ...filters,
                maxPrice: e.target.value ? Number(e.target.value) : undefined,
                page: 1,
              })
            }
            className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none dark:border-[#334155] dark:bg-[#0B1120] dark:text-white"
          />
        </div>
      </div>

      <div>
        <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
          {dict.home.yearRange}
        </p>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            min={FIELD_LIMITS.listingYear.min}
            max={getMaxVehicleYear()}
            aria-label={dict.home.minYearLabel}
            placeholder={dict.home.minYearLabel}
            value={filters.minYear ?? ""}
            onChange={(e) =>
              void applyFilters({
                ...filters,
                minYear: e.target.value ? Number(e.target.value) : undefined,
                page: 1,
              })
            }
            className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none dark:border-[#334155] dark:bg-[#0B1120] dark:text-white"
          />
          <input
            type="number"
            min={FIELD_LIMITS.listingYear.min}
            max={getMaxVehicleYear()}
            aria-label={dict.home.maxYearLabel}
            placeholder={dict.home.maxYearLabel}
            value={filters.maxYear ?? ""}
            onChange={(e) =>
              void applyFilters({
                ...filters,
                maxYear: e.target.value ? Number(e.target.value) : undefined,
                page: 1,
              })
            }
            className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none dark:border-[#334155] dark:bg-[#0B1120] dark:text-white"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor="filter-max-mileage"
          className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]"
        >
          {dict.home.maxMileageLabel}
        </label>
        <input
          id="filter-max-mileage"
          type="number"
          min={FIELD_LIMITS.listingMileage.min}
          max={FIELD_LIMITS.listingMileage.max}
          step={5000}
          placeholder="80000"
          value={filters.maxMileage ?? ""}
          onChange={(e) =>
            void applyFilters({
              ...filters,
              maxMileage: e.target.value ? Number(e.target.value) : undefined,
              page: 1,
            })
          }
          className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none dark:border-[#334155] dark:bg-[#0B1120] dark:text-white"
        />
      </div>

      <div>
        <label
          htmlFor="filter-fuel"
          className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]"
        >
          {dict.home.fuelTypeLabel}
        </label>
        <select
          id="filter-fuel"
          value={filters.fuelType ?? ""}
          onChange={(e) =>
            void applyFilters({
              ...filters,
              fuelType: (e.target.value as FuelType) || undefined,
              page: 1,
            })
          }
          className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none dark:border-[#334155] dark:bg-[#0B1120] dark:text-white"
        >
          <option value="">{dict.home.allFuels}</option>
          {Object.values(FuelType).map((fuel) => (
            <option key={fuel} value={fuel}>
              {getFuelTypeLabel(fuel, language)}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label
          htmlFor="filter-transmission"
          className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]"
        >
          {dict.home.transmissionLabel}
        </label>
        <select
          id="filter-transmission"
          value={filters.transmission ?? ""}
          onChange={(e) =>
            void applyFilters({
              ...filters,
              transmission: (e.target.value as Transmission) || undefined,
              page: 1,
            })
          }
          className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none dark:border-[#334155] dark:bg-[#0B1120] dark:text-white"
        >
          <option value="">{dict.home.allTransmissions}</option>
          {Object.values(Transmission).map((tr) => (
            <option key={tr} value={tr}>
              {getTransmissionLabel(tr, language)}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label
          htmlFor="filter-body"
          className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]"
        >
          {dict.home.bodyTypeLabel}
        </label>
        <select
          id="filter-body"
          value={filters.bodyType ?? ""}
          onChange={(e) =>
            void applyFilters({
              ...filters,
              bodyType: (e.target.value as BodyType) || undefined,
              page: 1,
            })
          }
          className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none dark:border-[#334155] dark:bg-[#0B1120] dark:text-white"
        >
          <option value="">{dict.home.allBodyTypes}</option>
          {Object.values(BodyType).map((bt) => (
            <option key={bt} value={bt}>
              {getBodyTypeLabel(bt, language)}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label
          htmlFor="filter-city"
          className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]"
        >
          {dict.home.cityLabel}
        </label>
        <input
          id="filter-city"
          list="motorbay-cities"
          type="text"
          maxLength={FIELD_LIMITS.city.max}
          value={filters.city ?? ""}
          onChange={(e) =>
            void applyFilters({
              ...filters,
              city: e.target.value || undefined,
              page: 1,
            })
          }
          placeholder={dict.home.cityPlaceholder}
          className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm text-[#0F172A] focus:border-[#2563EB] focus:outline-none dark:border-[#334155] dark:bg-[#0B1120] dark:text-white"
        />
        <datalist id="motorbay-cities">
          {CITY_SUGGESTIONS.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </div>

      <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#334155] dark:bg-[#0B1120]">
        <span className="flex items-center gap-2 text-sm font-medium text-[#0F172A] dark:text-[#F8FAFC]">
          <BadgeCheck className="h-4 w-4 text-[#10B981]" />
          {dict.home.verifiedOnlyLabel}
        </span>
        <input
          type="checkbox"
          checked={Boolean(filters.verifiedDealersOnly)}
          onChange={(e) =>
            void applyFilters({
              ...filters,
              verifiedDealersOnly: e.target.checked ? true : undefined,
              page: 1,
            })
          }
          className="h-4 w-4 rounded border-[#CBD5E1] text-[#2563EB] focus:ring-[#2563EB]"
        />
      </label>
    </div>
  );

  return (
    <div>
      {/* Hero + Elevated Quick Search Bar */}
      <section className="border-b border-[#E2E8F0] bg-gradient-to-b from-[#EFF6FF]/70 via-[#F8FAFC] to-[#F8FAFC] py-12 dark:border-[#334155] dark:from-[#0F172A] dark:via-[#0B1120] dark:to-[#0B1120]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#2563EB]/20 bg-[#2563EB]/10 px-3 py-1 text-xs font-semibold text-[#2563EB] dark:border-[#60A5FA]/25 dark:bg-[#2563EB]/20 dark:text-[#60A5FA]">
              <BadgeCheck className="h-3.5 w-3.5" />
              {dict.home.heroBadge}
            </span>
            <h1 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-[#0F172A] sm:text-4xl lg:text-[42px] lg:leading-[1.15] dark:text-white">
              {dict.home.heroTitle}
            </h1>
            <p className="mt-3 text-base text-[#475569] dark:text-[#CBD5E1]">
              {dict.home.heroSubtitle}
            </p>
          </div>

          <form
            onSubmit={handleHeroSubmit}
            className="mt-8 grid gap-3 rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-3 shadow-lg shadow-slate-900/5 sm:grid-cols-2 lg:grid-cols-5 dark:border-[#334155] dark:bg-[#1E293B] dark:shadow-none"
          >
            <select
              aria-label={dict.home.brandLabel}
              value={heroBrandId}
              onChange={(e) => {
                setHeroBrandId(e.target.value);
                setHeroModelId("");
              }}
              className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-3 text-sm font-medium text-[#0F172A] focus:border-[#2563EB] focus:outline-none dark:border-[#334155] dark:bg-[#0B1120] dark:text-white"
            >
              <option value="">{dict.home.allBrands}</option>
              {brands.map((brand) => (
                <option key={brand.id} value={brand.id}>
                  {brand.name}
                </option>
              ))}
            </select>

            <select
              aria-label={dict.home.modelLabel}
              disabled={!heroBrandId}
              value={heroModelId}
              onChange={(e) => setHeroModelId(e.target.value)}
              className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-3 text-sm font-medium text-[#0F172A] focus:border-[#2563EB] focus:outline-none disabled:opacity-50 dark:border-[#334155] dark:bg-[#0B1120] dark:text-white"
            >
              <option value="">{dict.home.allModels}</option>
              {heroModels.map((model) => (
                <option key={model.id} value={model.id}>
                  {model.name}
                </option>
              ))}
            </select>

            <input
              type="text"
              aria-label={dict.home.cityLabel}
              list="motorbay-cities"
              maxLength={FIELD_LIMITS.city.max}
              value={heroCity}
              onChange={(e) => setHeroCity(e.target.value)}
              placeholder={dict.home.cityPlaceholder}
              className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-3 text-sm font-medium text-[#0F172A] placeholder-[#94A3B8] focus:border-[#2563EB] focus:outline-none dark:border-[#334155] dark:bg-[#0B1120] dark:text-white"
            />

            <input
              type="number"
              min={0}
              max={FIELD_LIMITS.listingPrice.max}
              aria-label={dict.home.maxPriceLabel}
              value={heroMaxPrice}
              onChange={(e) => setHeroMaxPrice(e.target.value)}
              placeholder={dict.home.maxPriceLabel}
              className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-3 text-sm font-medium text-[#0F172A] placeholder-[#94A3B8] focus:border-[#2563EB] focus:outline-none dark:border-[#334155] dark:bg-[#0B1120] dark:text-white"
            />

            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1D4ED8]"
            >
              <Search className="h-4 w-4" />
              {dict.home.searchButton}
            </button>
          </form>
        </div>
      </section>

      {/* Main 2-Column Faceted Search */}
      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-8 lg:flex-row lg:items-start">
          {/* Desktop Sticky Sidebar */}
          <aside className="hidden w-72 shrink-0 rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-5 lg:sticky lg:top-20 lg:block dark:border-[#334155] dark:bg-[#1E293B]">
            {filterSidebarContent}
          </aside>

          {/* Mobile Filter Drawer Trigger */}
          <div className="flex items-center justify-between lg:hidden">
            <button
              type="button"
              onClick={() => setMobileFiltersOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-4 py-2 text-sm font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#1E293B] dark:text-white"
            >
              <SlidersHorizontal className="h-4 w-4" />
              {dict.home.showFilters}
            </button>
            <span className="text-sm text-[#64748B] dark:text-[#94A3B8]">
              {data.pagination.total === 1
                ? dict.home.vehicleFoundOne
                : fmt(dict.home.vehiclesFound, { count: data.pagination.total })}
            </span>
          </div>

          {mobileFiltersOpen && (
            <div className="fixed inset-0 z-50 flex lg:hidden">
              <div
                className="fixed inset-0 bg-slate-950/50"
                onClick={() => setMobileFiltersOpen(false)}
              />
              <div className="relative z-10 h-full w-80 max-w-full overflow-y-auto border-r border-[#E2E8F0] bg-[#FFFFFF] p-5 dark:border-[#334155] dark:bg-[#1E293B]">
                <div className="mb-4 flex justify-end">
                  <button
                    type="button"
                    aria-label={dict.home.hideFilters}
                    onClick={() => setMobileFiltersOpen(false)}
                    className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F1F5F9] dark:text-[#94A3B8] dark:hover:bg-[#334155]"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
                {filterSidebarContent}
              </div>
            </div>
          )}

          {/* Right Results Grid */}
          <div className="min-w-0 flex-1">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] px-4 py-3 dark:border-[#334155] dark:bg-[#1E293B]">
              <p className="text-sm font-medium text-[#475569] dark:text-[#CBD5E1]">
                {data.pagination.total === 1
                  ? dict.home.vehicleFoundOne
                  : fmt(dict.home.vehiclesFound, {
                      count: data.pagination.total,
                    })}
              </p>

              <div className="flex items-center gap-2">
                <label
                  htmlFor="sort-select"
                  className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]"
                >
                  {dict.home.sortLabel}:
                </label>
                <select
                  id="sort-select"
                  value={filters.sort ?? "featured"}
                  onChange={(e) =>
                    void applyFilters({
                      ...filters,
                      sort: e.target.value as ListingSort,
                      page: 1,
                    })
                  }
                  className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-sm font-medium text-[#0F172A] focus:border-[#2563EB] focus:outline-none dark:border-[#334155] dark:bg-[#0B1120] dark:text-white"
                >
                  <option value="featured">{dict.home.sortFeatured}</option>
                  <option value="newest">{dict.home.sortNewest}</option>
                  <option value="price_asc">{dict.home.sortPriceAsc}</option>
                  <option value="price_desc">{dict.home.sortPriceDesc}</option>
                </select>
              </div>
            </div>

            {activeFilterChips.length > 0 && (
              <div className="mb-5 flex flex-wrap items-center gap-2">
                {activeFilterChips.map((chip) => (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={chip.clear}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#2563EB]/25 bg-[#EFF6FF] px-3 py-1 text-xs font-medium text-[#2563EB] transition hover:bg-[#DBEAFE] dark:border-[#60A5FA]/30 dark:bg-[#1E293B] dark:text-[#60A5FA]"
                  >
                    {chip.label}
                    <X className="h-3 w-3" />
                  </button>
                ))}
              </div>
            )}

            {!loading &&
              data.spotlight &&
              data.spotlight.length > 0 &&
              (filters.sort ?? "featured") !== "featured" &&
              (filters.page ?? 1) === 1 && (
                <section className="mb-6 rounded-2xl border border-[#F59E0B]/40 bg-gradient-to-br from-[#FFFBEB] via-[#FFFFFF] to-[#FEF3C7]/40 p-4 shadow-xs sm:p-5 dark:border-[#F59E0B]/30 dark:from-[#1E293B] dark:via-[#1E293B] dark:to-[#451A03]/20">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F59E0B]/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#B45309] dark:bg-[#F59E0B]/20 dark:text-[#FBBF24]">
                        <Sparkles className="h-3 w-3" />
                        {dict.home.featuredSpotlightBadge}
                      </span>
                      <h2 className="mt-1.5 font-display text-base font-bold text-[#0F172A] dark:text-white">
                        {dict.home.featuredSpotlightTitle}
                      </h2>
                      <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                        {dict.home.featuredSpotlightSubtitle}
                      </p>
                    </div>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {data.spotlight.map((listing) => (
                      <VehicleCard
                        key={`spotlight-${listing.id}`}
                        listing={listing}
                      />
                    ))}
                  </div>
                </section>
              )}

            {loading ? (
              <div className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 dark:border-[#334155] dark:bg-[#1E293B]">
                <LoadingSpinner
                  variant="section"
                  size="lg"
                  label={dict.home.loadingListings}
                />
              </div>
            ) : data.items.length === 0 ? (
              <div className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-12 text-center dark:border-[#334155] dark:bg-[#1E293B]">
                <p className="font-display text-lg font-bold text-[#0F172A] dark:text-white">
                  {dict.home.noVehiclesTitle}
                </p>
                <p className="mt-2 text-sm text-[#64748B] dark:text-[#94A3B8]">
                  {dict.home.noVehiclesDesc}
                </p>
                <button
                  type="button"
                  onClick={handleReset}
                  className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1D4ED8]"
                >
                  <RotateCcw className="h-4 w-4" />
                  {dict.home.resetFiltersBtn}
                </button>
              </div>
            ) : (
              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {data.items.map((listing) => (
                  <VehicleCard key={listing.id} listing={listing} />
                ))}
              </div>
            )}

            {/* Pagination */}
            {data.pagination.totalPages > 1 && (
              <div className="mt-8 flex items-center justify-center gap-2">
                <button
                  type="button"
                  disabled={data.pagination.page <= 1 || loading}
                  onClick={() =>
                    void applyFilters({
                      ...filters,
                      page: data.pagination.page - 1,
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-3.5 py-2 text-sm font-medium text-[#0F172A] transition hover:bg-[#F8FAFC] disabled:opacity-50 dark:border-[#334155] dark:bg-[#1E293B] dark:text-white"
                >
                  <ChevronLeft className="h-4 w-4" />
                  {dict.common.previous}
                </button>
                <span className="px-3 text-sm font-medium text-[#475569] dark:text-[#CBD5E1]">
                  {fmt(dict.common.pageOf, {
                    page: data.pagination.page,
                    total: data.pagination.totalPages,
                  })}
                </span>
                <button
                  type="button"
                  disabled={
                    data.pagination.page >= data.pagination.totalPages || loading
                  }
                  onClick={() =>
                    void applyFilters({
                      ...filters,
                      page: data.pagination.page + 1,
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-3.5 py-2 text-sm font-medium text-[#0F172A] transition hover:bg-[#F8FAFC] disabled:opacity-50 dark:border-[#334155] dark:bg-[#1E293B] dark:text-white"
                >
                  {dict.common.next}
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
