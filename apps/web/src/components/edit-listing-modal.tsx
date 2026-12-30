"use client";

import {
  useEffect,
  useMemo,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from "react";
import Image from "next/image";
import {
  BodyType,
  CarBodyPartId,
  createListingSchema,
  deriveLegacyDamageLists,
  FIELD_LIMITS,
  FuelType,
  getBodyPartsForBodyType,
  getMaxVehicleYear,
  ListingStatus,
  Transmission,
  type BodyPartDamageEntry,
  type ListingDto,
  type ListingImageDto,
} from "@repo/shared";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Car,
  Check,
  ImagePlus,
  ShieldAlert,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import {
  BodyConditionLegend,
  CarBodyDiagram,
} from "@/components/car-body-diagram";
import { DamagePartSelectorModal } from "@/components/damage-part-selector-modal";
import { LoadingSpinner } from "@/components/loading-spinner";
import {
  buildResolveCatalogPayload,
  needsCatalogResolve,
  VehicleCatalogPicker,
  type VehicleCatalogSelection,
} from "@/components/vehicle-catalog-picker";
import { ApiClientError, catalogApi, listingsApi } from "@/lib/api";
import {
  getBodyPartConditionMeta,
  getLocalizedBodyPartLabel,
  getNonOriginalParts,
} from "@/lib/damage";
import {
  getBodyTypeLabel,
  getFuelTypeLabel,
  getListingStatusLabel,
  getTransmissionLabel,
  getVehicleFeatureOptions,
} from "@/lib/format";
import { notify } from "@/lib/toast";
import { useI18n } from "@/providers/auth-provider";

const MAX_FILES = 10;
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
const ACCEPTED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

interface SelectedPhoto {
  file: File;
  previewUrl: string;
}

interface EditListingModalProps {
  listing: ListingDto | null;
  initialSection?: 1 | 2 | 3;
  onClose: () => void;
  onUpdated: (listing: ListingDto) => void;
}

export function EditListingModal({
  listing,
  initialSection = 1,
  onClose,
  onUpdated,
}: EditListingModalProps) {
  const { language, dict, fmt } = useI18n();
  const sections = [
    { id: 1 as const, label: dict.listingForm.step1 },
    { id: 2 as const, label: dict.listingForm.step2 },
    { id: 3 as const, label: dict.listingForm.step3 },
  ];
  const localizedFeatures = getVehicleFeatureOptions(language);
  const [section, setSection] = useState<1 | 2 | 3>(1);

  // Section 1: Vehicle Info
  const [catalogSelection, setCatalogSelection] =
    useState<VehicleCatalogSelection>({
      provider: "carapi",
      brand: null,
      model: null,
      trim: null,
    });
  const [title, setTitle] = useState("");
  const [price, setPrice] = useState("");
  const [year, setYear] = useState("");
  const [mileage, setMileage] = useState("");
  const [color, setColor] = useState("");
  const [city, setCity] = useState("");
  const [district, setDistrict] = useState("");

  // Section 2: Specs & Features
  const [fuelType, setFuelType] = useState<FuelType>(FuelType.GASOLINE);
  const [transmission, setTransmission] = useState<Transmission>(
    Transmission.AUTOMATIC,
  );
  const [bodyType, setBodyType] = useState<BodyType>(BodyType.SEDAN);
  const [description, setDescription] = useState("");
  const [features, setFeatures] = useState<Record<string, boolean>>({});

  // Section 3: Photos & Damage (staged until Update Listing)
  const [existingPhotos, setExistingPhotos] = useState<ListingImageDto[]>([]);
  const [removedImageIds, setRemovedImageIds] = useState<string[]>([]);
  const [newPhotos, setNewPhotos] = useState<SelectedPhoto[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [tramerRecordTry, setTramerRecordTry] = useState("0");
  const [damageParts, setDamageParts] = useState<
    Record<string, BodyPartDamageEntry>
  >({});
  const [damageModalOpen, setDamageModalOpen] = useState(false);

  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!listing) return;

    setSection(initialSection);
    setCatalogSelection((prev) => ({
      ...prev,
      brand: {
        id: listing.brand.id,
        name: listing.brand.name,
        slug: listing.brand.slug,
        logoUrl: listing.brand.logoUrl,
      },
      model: {
        id: listing.model.id,
        name: listing.model.name,
        slug: listing.model.slug,
      },
      trim: listing.trim
        ? {
            id: listing.trim.id,
            name: listing.trim.name,
            slug: listing.trim.slug,
            defaultFuelType: listing.trim.defaultFuelType,
            defaultTransmission: listing.trim.defaultTransmission,
            defaultBodyType: listing.trim.defaultBodyType,
            yearFrom: listing.trim.yearFrom,
            yearTo: listing.trim.yearTo,
          }
        : null,
    }));
    setTitle(listing.title);
    setPrice(String(listing.price));
    setYear(String(listing.year));
    setMileage(String(listing.mileage));
    setColor(listing.color);
    setCity(listing.city);
    setDistrict(listing.district);
    setFuelType(listing.fuelType);
    setTransmission(listing.transmission);
    setBodyType(listing.bodyType);
    setDescription(listing.description);
    setFeatures({ ...(listing.features ?? {}) });
    setExistingPhotos(listing.images ?? []);
    setRemovedImageIds([]);
    setNewPhotos((prev) => {
      for (const p of prev) URL.revokeObjectURL(p.previewUrl);
      return [];
    });
    setTramerRecordTry(String(listing.damageReport.tramerRecordTry ?? 0));
    setDamageParts({ ...(listing.damageReport.parts ?? {}) });
    setDamageModalOpen(false);
  }, [listing, initialSection]);

  useEffect(() => {
    return () => {
      for (const photo of newPhotos) {
        URL.revokeObjectURL(photo.previewUrl);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!listing) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !damageModalOpen && !saving) {
        onClose();
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [listing, damageModalOpen, saving, onClose]);

  const visibleExistingPhotos = useMemo(
    () => existingPhotos.filter((img) => !removedImageIds.includes(img.id)),
    [existingPhotos, removedImageIds],
  );

  const validBodyPartIds = useMemo(
    () => new Set<string>(getBodyPartsForBodyType(bodyType).map((p) => p.id)),
    [bodyType],
  );

  const filteredDamageParts = useMemo(() => {
    const filtered: Record<string, BodyPartDamageEntry> = {};
    for (const [partId, entry] of Object.entries(damageParts)) {
      if (validBodyPartIds.has(partId)) {
        filtered[partId] = entry;
      }
    }
    return filtered;
  }, [damageParts, validBodyPartIds]);

  const markedDamageEntries = useMemo(
    () => getNonOriginalParts(filteredDamageParts),
    [filteredDamageParts],
  );

  if (!listing) {
    return null;
  }

  function addFiles(incoming: FileList | null) {
    if (!incoming) return;
    const validPhotos: SelectedPhoto[] = [];
    const currentCount = visibleExistingPhotos.length + newPhotos.length;

    for (const file of Array.from(incoming)) {
      if (!ACCEPTED_TYPES.has(file.type)) {
        notify.error(`${file.name}: Only JPG, PNG, and WebP are supported.`);
        continue;
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        notify.error(`${file.name}: Maximum image size is 5MB.`);
        continue;
      }
      if (currentCount + validPhotos.length >= MAX_FILES) {
        notify.warning(`Maximum ${MAX_FILES} photos allowed per listing.`);
        break;
      }
      validPhotos.push({
        file,
        previewUrl: URL.createObjectURL(file),
      });
    }

    if (validPhotos.length > 0) {
      setNewPhotos((prev) => [...prev, ...validPhotos]);
    }
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    addFiles(event.target.files);
    event.target.value = "";
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    addFiles(event.dataTransfer.files);
  }

  function removeNewPhoto(index: number) {
    setNewPhotos((prev) => {
      const target = prev[index];
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((_, i) => i !== index);
    });
  }

  function stageRemoveExistingPhoto(imageId: string) {
    setRemovedImageIds((prev) =>
      prev.includes(imageId) ? prev : [...prev, imageId],
    );
  }

  function toggleFeature(key: string) {
    setFeatures((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!listing) return;

    if (!catalogSelection.brand || !catalogSelection.model) {
      setSection(1);
      notify.error(dict.listingForm.catalogPicker.selectBrandAndModelError);
      return;
    }

    if (
      listing.status === ListingStatus.PUBLISHED &&
      visibleExistingPhotos.length + newPhotos.length < 1
    ) {
      setSection(3);
      notify.error(dict.listingForm.publishedPhotoRequiredError);
      return;
    }

    const { paintedParts, replacedParts } = deriveLegacyDamageLists(
      bodyType,
      filteredDamageParts,
    );

    setSaving(true);
    let resolvedBrandId = catalogSelection.brand.id ?? "";
    let resolvedModelId = catalogSelection.model.id ?? "";
    let resolvedTrimId = catalogSelection.trim?.id ?? null;

    try {
      if (needsCatalogResolve(catalogSelection)) {
        const payload = buildResolveCatalogPayload(catalogSelection);
        if (!payload) {
          setSection(1);
          notify.error(dict.listingForm.catalogPicker.selectBrandAndModelError);
          return;
        }
        const resolved = await catalogApi.resolve(payload);
        resolvedBrandId = resolved.brand.id;
        resolvedModelId = resolved.model.id;
        resolvedTrimId = resolved.trim?.id ?? null;
        setCatalogSelection((prev) => ({
          ...prev,
          brand: {
            ...prev.brand!,
            id: resolved.brand.id,
            name: resolved.brand.name,
            slug: resolved.brand.slug,
            logoUrl: resolved.brand.logoUrl,
          },
          model: {
            ...prev.model!,
            id: resolved.model.id,
            name: resolved.model.name,
            slug: resolved.model.slug,
          },
          trim: resolved.trim
            ? {
                ...(prev.trim ?? {
                  name: resolved.trim.name,
                  slug: resolved.trim.slug,
                }),
                id: resolved.trim.id,
                name: resolved.trim.name,
                slug: resolved.trim.slug,
                defaultFuelType: resolved.trim.defaultFuelType,
                defaultTransmission: resolved.trim.defaultTransmission,
                defaultBodyType: resolved.trim.defaultBodyType,
                yearFrom: resolved.trim.yearFrom,
                yearTo: resolved.trim.yearTo,
              }
            : null,
        }));
      }

      const updatePayloadSchema = createListingSchema.omit({ status: true });
      const parsed = updatePayloadSchema.safeParse({
        brandId: resolvedBrandId,
        modelId: resolvedModelId,
        trimId: resolvedTrimId,
        title,
        description,
        price: Number(price),
        currency: listing.currency || "TRY",
        year: Number(year),
        mileage: Number(mileage),
        fuelType,
        transmission,
        bodyType,
        color,
        city,
        district,
        features,
        damageReport: {
          tramerRecordTry: Number(tramerRecordTry || 0),
          paintedParts,
          replacedParts,
          summary: listing.damageReport.summary ?? "",
          parts: filteredDamageParts,
        },
      });

      if (!parsed.success) {
        const firstIssue = parsed.error.issues[0];
        const field = firstIssue?.path[0];
        if (
          field === "fuelType" ||
          field === "transmission" ||
          field === "bodyType" ||
          field === "description" ||
          field === "features"
        ) {
          setSection(2);
        } else if (field === "damageReport") {
          setSection(3);
        } else {
          setSection(1);
        }
        notify.error(firstIssue?.message ?? "Please review your listing fields.");
        return;
      }

      const { listing: updated } = await listingsApi.update(listing.id, {
        ...parsed.data,
        trimId: parsed.data.trimId ?? null,
      });

      let finalImages = updated.images;
      let uploadSucceededCount = 0;

      // Upload new photos BEFORE deleting removed ones so replacing the last
      // photo on a published listing never trips the backend photo-required guard.
      if (newPhotos.length > 0) {
        try {
          const uploaded = await listingsApi.uploadImages(
            listing.id,
            newPhotos.map((p) => p.file),
          );
          uploadSucceededCount = uploaded.images.length;
          finalImages = [...finalImages, ...uploaded.images];
          for (const photo of newPhotos) {
            URL.revokeObjectURL(photo.previewUrl);
          }
          setNewPhotos([]);
        } catch (uploadError) {
          const msg =
            uploadError instanceof ApiClientError
              ? uploadError.message
              : "Image upload failed";
          notify.warning(
            `Listing updated, but new photos were skipped: ${msg}`,
          );
        }
      }

      if (removedImageIds.length > 0) {
        const remainingIfDeleted = finalImages.length - removedImageIds.length;
        if (
          listing.status === ListingStatus.PUBLISHED &&
          remainingIfDeleted < 1 &&
          uploadSucceededCount === 0
        ) {
          notify.warning(dict.listingForm.publishedPhotoRequiredError);
        } else {
          for (const imageId of removedImageIds) {
            try {
              await listingsApi.removeImage(listing.id, imageId);
              finalImages = finalImages.filter((img) => img.id !== imageId);
            } catch (deleteError) {
              notify.warning(
                deleteError instanceof ApiClientError
                  ? deleteError.message
                  : "One or more removed photos could not be deleted.",
              );
            }
          }
        }
      }

      // Normalize cover image indicator if the original cover was removed
      if (finalImages.length > 0 && !finalImages.some((i) => i.isCover)) {
        finalImages = finalImages.map((img, idx) => ({
          ...img,
          isCover: idx === 0,
        }));
      }

      onUpdated({
        ...updated,
        images: finalImages,
      });
      notify.success("Listing updated successfully.");
      onClose();
    } catch (error) {
      notify.error(
        error instanceof ApiClientError
          ? error.message
          : "Failed to update listing.",
      );
    } finally {
      setSaving(false);
    }
  }

  const totalPhotosCount = visibleExistingPhotos.length + newPhotos.length;

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={dict.listingForm.editTitle}
        className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5"
      >
        <div
          className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs"
          onClick={() => {
            if (!saving) onClose();
          }}
        />

        <form
          onSubmit={handleSubmit}
          className="relative z-10 flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] shadow-2xl dark:border-[#334155] dark:bg-[#1E293B]"
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] px-6 py-4 dark:border-[#334155]">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-xl font-bold text-[#0F172A] dark:text-white">
                  {dict.listingForm.editTitle}
                </h2>
                <span className="rounded-full bg-[#E2E8F0] px-2.5 py-0.5 text-[11px] font-semibold text-[#475569] dark:bg-[#334155] dark:text-[#CBD5E1]">
                  {getListingStatusLabel(listing.status, language)}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#94A3B8]">
                {listing.status === ListingStatus.PUBLISHED
                  ? "Changes save directly to your live advert. Boost & expiry settings stay unchanged."
                  : listing.status === ListingStatus.EXPIRED
                    ? "Save your edits here, then use Refresh Advert on the listing card to republish."
                    : "Update any section freely. Use the Publish button on your listing card when ready."}
              </p>
            </div>
            <button
              type="button"
              aria-label={dict.common.close}
              disabled={saving}
              onClick={onClose}
              className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F1F5F9] dark:hover:bg-[#334155]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Clickable Section Navigation */}
          <div className="grid grid-cols-3 gap-2 border-b border-[#E2E8F0] bg-[#F8FAFC] px-6 py-3 dark:border-[#334155] dark:bg-[#0B1120]">
            {sections.map((item) => {
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                    active
                      ? "border-[#2563EB] bg-[#EFF6FF] text-[#2563EB] dark:border-[#60A5FA] dark:bg-[#1E293B] dark:text-[#60A5FA]"
                      : "border-[#E2E8F0] bg-[#FFFFFF] text-[#475569] hover:border-[#CBD5E1] hover:text-[#0F172A] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#CBD5E1] dark:hover:text-white"
                  }`}
                >
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                      active
                        ? "bg-[#2563EB] text-white"
                        : "bg-[#E2E8F0] text-[#475569] dark:bg-[#334155] dark:text-[#CBD5E1]"
                    }`}
                  >
                    {item.id}
                  </span>
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
            {listing.status === ListingStatus.DRAFT &&
              listing.rejectionReason && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs dark:border-amber-900/60 dark:bg-amber-950/30">
                  <p className="flex items-center gap-1.5 font-bold text-amber-900 dark:text-amber-300">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    Moderator Feedback
                  </p>
                  <p className="mt-1 whitespace-pre-line text-amber-800 dark:text-amber-200">
                    {listing.rejectionReason}
                  </p>
                </div>
              )}

            {/* SECTION 1: Vehicle Info */}
            {section === 1 && (
              <div className="space-y-5">
                <h3 className="font-display text-lg font-bold text-[#0F172A] dark:text-white">
                  1. Vehicle Information
                </h3>

                <VehicleCatalogPicker
                  compact
                  value={catalogSelection}
                  onChange={setCatalogSelection}
                  onTrimSpecsPrefill={(specs) => {
                    let prefilled = false;
                    if (specs.fuelType) {
                      setFuelType(specs.fuelType);
                      prefilled = true;
                    }
                    if (specs.transmission) {
                      setTransmission(specs.transmission);
                      prefilled = true;
                    }
                    if (specs.bodyType) {
                      setBodyType(specs.bodyType);
                      prefilled = true;
                    }
                    if (prefilled) {
                      notify.info(
                        dict.listingForm.catalogPicker.specsPrefilledToast,
                      );
                    }
                  }}
                />

                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label className="block text-sm font-medium">
                      Listing Title *
                    </label>
                    <span className="font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                      {title.length}/{FIELD_LIMITS.listingTitle.max}
                    </span>
                  </div>
                  <input
                    type="text"
                    minLength={FIELD_LIMITS.listingTitle.min}
                    maxLength={FIELD_LIMITS.listingTitle.max}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. 2023 BMW 320i M Sport — Low Mileage, Sunroof"
                    className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm dark:border-[#334155] dark:bg-[#0B1120]"
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className="mb-1.5 block text-sm font-medium">
                      Price ({listing.currency || "TRY"}) *
                    </label>
                    <input
                      type="number"
                      min={FIELD_LIMITS.listingPrice.min}
                      max={FIELD_LIMITS.listingPrice.max}
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                      className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm dark:border-[#334155] dark:bg-[#0B1120]"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-sm font-medium">
                      Model Year *
                    </label>
                    <input
                      type="number"
                      min={FIELD_LIMITS.listingYear.min}
                      max={getMaxVehicleYear()}
                      value={year}
                      onChange={(e) => setYear(e.target.value)}
                      className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm dark:border-[#334155] dark:bg-[#0B1120]"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-sm font-medium">
                      Mileage (km) *
                    </label>
                    <input
                      type="number"
                      min={FIELD_LIMITS.listingMileage.min}
                      max={FIELD_LIMITS.listingMileage.max}
                      value={mileage}
                      onChange={(e) => setMileage(e.target.value)}
                      className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm dark:border-[#334155] dark:bg-[#0B1120]"
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className="mb-1.5 block text-sm font-medium">
                      Exterior Color *
                    </label>
                    <input
                      type="text"
                      minLength={FIELD_LIMITS.listingColor.min}
                      maxLength={FIELD_LIMITS.listingColor.max}
                      value={color}
                      onChange={(e) => setColor(e.target.value)}
                      className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm dark:border-[#334155] dark:bg-[#0B1120]"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-sm font-medium">
                      City *
                    </label>
                    <input
                      type="text"
                      minLength={FIELD_LIMITS.city.min}
                      maxLength={FIELD_LIMITS.city.max}
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm dark:border-[#334155] dark:bg-[#0B1120]"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-sm font-medium">
                      District *
                    </label>
                    <input
                      type="text"
                      minLength={FIELD_LIMITS.district.min}
                      maxLength={FIELD_LIMITS.district.max}
                      value={district}
                      onChange={(e) => setDistrict(e.target.value)}
                      className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm dark:border-[#334155] dark:bg-[#0B1120]"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* SECTION 2: Specs & Features */}
            {section === 2 && (
              <div className="space-y-6">
                <h3 className="font-display text-lg font-bold text-[#0F172A] dark:text-white">
                  2. {dict.listingForm.step2}
                </h3>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className="mb-1.5 block text-sm font-medium">
                      {dict.listingForm.fuelTypeLabel} *
                    </label>
                    <select
                      value={fuelType}
                      onChange={(e) => setFuelType(e.target.value as FuelType)}
                      className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm dark:border-[#334155] dark:bg-[#0B1120]"
                    >
                      {Object.values(FuelType).map((ft) => (
                        <option key={ft} value={ft}>
                          {getFuelTypeLabel(ft, language)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-sm font-medium">
                      {dict.listingForm.transmissionLabel} *
                    </label>
                    <select
                      value={transmission}
                      onChange={(e) =>
                        setTransmission(e.target.value as Transmission)
                      }
                      className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm dark:border-[#334155] dark:bg-[#0B1120]"
                    >
                      {Object.values(Transmission).map((tr) => (
                        <option key={tr} value={tr}>
                          {getTransmissionLabel(tr, language)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-sm font-medium">
                      {dict.listingForm.bodyTypeLabel} *
                    </label>
                    <select
                      value={bodyType}
                      onChange={(e) => setBodyType(e.target.value as BodyType)}
                      className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm dark:border-[#334155] dark:bg-[#0B1120]"
                    >
                      {Object.values(BodyType).map((bt) => (
                        <option key={bt} value={bt}>
                          {getBodyTypeLabel(bt, language)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label className="block text-sm font-medium">
                      {dict.listingForm.descriptionLabel} *
                    </label>
                    <span className="font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                      {description.length}/{FIELD_LIMITS.listingDescription.max}
                    </span>
                  </div>
                  <textarea
                    rows={5}
                    minLength={FIELD_LIMITS.listingDescription.min}
                    maxLength={FIELD_LIMITS.listingDescription.max}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder={dict.listingForm.descriptionPlaceholder}
                    className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm dark:border-[#334155] dark:bg-[#0B1120]"
                  />
                </div>

                <div>
                  <p className="mb-2.5 text-sm font-medium text-[#0F172A] dark:text-white">
                    {dict.listingForm.featuresTitle}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {localizedFeatures.map((option) => {
                      const active = Boolean(features[option.key]);
                      return (
                        <button
                          key={option.key}
                          type="button"
                          onClick={() => toggleFeature(option.key)}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                            active
                              ? "border-[#2563EB] bg-[#2563EB] text-white"
                              : "border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] hover:border-[#2563EB] dark:border-[#334155] dark:bg-[#0B1120] dark:text-[#CBD5E1]"
                          }`}
                        >
                          {active && <Check className="h-3 w-3" />}
                          {option.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* SECTION 3: Photos & Damage */}
            {section === 3 && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-lg font-bold text-[#0F172A] dark:text-white">
                      3. Photos &amp; Paint / Damage Report{" "}
                      <span className="text-rose-500">*</span>
                    </h3>
                    {totalPhotosCount < 1 && (
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                        {dict.listingForm.photoRequiredBadge}
                      </span>
                    )}
                  </div>
                  <span className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                    {totalPhotosCount} / {MAX_FILES} photo(s)
                  </span>
                </div>

                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                  className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-6 text-center transition ${
                    isDragging
                      ? "border-[#2563EB] bg-[#EFF6FF] dark:bg-[#0F172A]"
                      : "border-[#CBD5E1] bg-[#F8FAFC] dark:border-[#334155] dark:bg-[#0B1120]"
                  }`}
                >
                  <UploadCloud className="h-8 w-8 text-[#2563EB] dark:text-[#60A5FA]" />
                  <p className="mt-2 text-sm font-semibold text-[#0F172A] dark:text-white">
                    Drag &amp; drop photos here (max {MAX_FILES})
                  </p>
                  <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
                    JPG, PNG, or WebP up to 5MB. Photo changes apply when you
                    click Update Listing.
                  </p>
                  <label className="mt-3 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8]">
                    <ImagePlus className="h-4 w-4" />
                    Add Photos
                    <input
                      type="file"
                      multiple
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </label>
                </div>

                {(visibleExistingPhotos.length > 0 || newPhotos.length > 0) && (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {visibleExistingPhotos.map((img, index) => (
                      <div
                        key={img.id}
                        className="group relative aspect-[16/10] overflow-hidden rounded-xl border border-[#E2E8F0] dark:border-[#334155]"
                      >
                        <Image
                          src={img.url}
                          alt={`Listing photo ${index + 1}`}
                          fill
                          sizes="200px"
                          className="object-cover"
                        />
                        {img.isCover && (
                          <span className="absolute top-2 left-2 rounded-full bg-[#2563EB] px-2 py-0.5 text-[10px] font-bold text-white">
                            Cover
                          </span>
                        )}
                        <button
                          type="button"
                          aria-label="Remove photo"
                          onClick={() => stageRemoveExistingPhoto(img.id)}
                          className="absolute top-2 right-2 rounded-lg bg-slate-950/70 p-1.5 text-white opacity-90 transition hover:bg-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}

                    {newPhotos.map((photo, index) => (
                      <div
                        key={photo.previewUrl}
                        className="group relative aspect-[16/10] overflow-hidden rounded-xl border border-[#2563EB]/50 dark:border-[#60A5FA]/50"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={photo.previewUrl}
                          alt={`New photo ${index + 1}`}
                          className="h-full w-full object-cover"
                        />
                        <span className="absolute top-2 left-2 rounded-full bg-[#10B981] px-2 py-0.5 text-[10px] font-bold text-white">
                          New
                        </span>
                        <button
                          type="button"
                          aria-label="Remove new photo"
                          onClick={() => removeNewPhoto(index)}
                          className="absolute top-2 right-2 rounded-lg bg-slate-950/70 p-1.5 text-white opacity-90 transition hover:bg-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {removedImageIds.length > 0 && (
                  <p className="text-xs font-medium text-amber-700 dark:text-amber-300">
                    {removedImageIds.length} existing photo(s) marked for
                    removal upon clicking Update Listing.{" "}
                    <button
                      type="button"
                      onClick={() => setRemovedImageIds([])}
                      className="underline hover:no-underline"
                    >
                      Undo
                    </button>
                  </p>
                )}

                {/* Paint & Damage Report */}
                <div className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-5 dark:border-[#334155] dark:bg-[#0B1120]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-bold text-[#0F172A] dark:text-white">
                      <ShieldAlert className="h-4 w-4 text-[#F59E0B]" />
                      {dict.damage.title}
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#2563EB]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#2563EB] dark:bg-[#2563EB]/20 dark:text-[#93C5FD]">
                      <Car className="h-3.5 w-3.5" />
                      {getBodyTypeLabel(bodyType, language)}
                    </span>
                  </div>

                  <div className="max-w-xs">
                    <label className="mb-1.5 block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]">
                      {dict.listingForm.tramerLabel}
                    </label>
                    <input
                      type="number"
                      min={FIELD_LIMITS.tramerRecordTry.min}
                      max={FIELD_LIMITS.tramerRecordTry.max}
                      value={tramerRecordTry}
                      onChange={(e) => setTramerRecordTry(e.target.value)}
                      className="w-full rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-3.5 py-2 text-sm dark:border-[#334155] dark:bg-[#1E293B]"
                    />
                  </div>

                  <div className="grid gap-5 lg:grid-cols-12">
                    <div className="lg:col-span-5">
                      <CarBodyDiagram
                        bodyType={bodyType}
                        parts={filteredDamageParts}
                        onSelectPart={() => setDamageModalOpen(true)}
                        interactive
                        compact
                      />
                    </div>
                    <div className="flex flex-col justify-between gap-4 lg:col-span-7">
                      <div className="space-y-3">
                        <BodyConditionLegend compact />
                        {markedDamageEntries.length === 0 ? (
                          <div className="rounded-xl border border-[#10B981]/30 bg-[#10B981]/10 px-3.5 py-2.5 text-xs font-semibold text-[#047857] dark:text-[#6EE7B7]">
                            All body panels are currently marked factory
                            original.
                          </div>
                        ) : (
                          <ul className="space-y-2">
                            {markedDamageEntries.map(([partId, entry]) => {
                              const meta = getBodyPartConditionMeta(
                                entry.condition,
                                language,
                              );
                              return (
                                <li
                                  key={partId}
                                  className="rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-3 py-2 text-xs dark:border-[#334155] dark:bg-[#1E293B]"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="font-bold text-[#0F172A] dark:text-white">
                                      {getLocalizedBodyPartLabel(
                                        bodyType,
                                        partId as CarBodyPartId,
                                        language,
                                      )}
                                    </span>
                                    <span
                                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${meta.badgeClass}`}
                                    >
                                      <span
                                        className={`h-2 w-2 rounded-full ${meta.swatchClass}`}
                                        aria-hidden="true"
                                      />
                                      {meta.label}
                                    </span>
                                  </div>
                                  {entry.comment.trim() && (
                                    <p className="mt-1 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                                      {entry.comment}
                                    </p>
                                  )}
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </div>

                      <div>
                        <button
                          type="button"
                          onClick={() => setDamageModalOpen(true)}
                          className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#1D4ED8]"
                        >
                          <Car className="h-4 w-4" />
                          {markedDamageEntries.length > 0
                            ? fmt(dict.damage.editInspectionCountBtn, {
                                count: markedDamageEntries.length,
                              })
                            : dict.damage.selectBodyPartsBtn}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Footer: Section navigation + Cancel + Update Listing (NO Boost/Publish) */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] bg-[#F8FAFC] px-6 py-4 dark:border-[#334155] dark:bg-[#0B1120]">
            <div className="flex items-center gap-2">
              {section > 1 && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    setSection((prev) => (prev > 1 ? ((prev - 1) as 1 | 2 | 3) : prev))
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-3.5 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F1F5F9] disabled:opacity-60 dark:border-[#334155] dark:bg-[#1E293B] dark:text-white"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  {dict.common.previous}
                </button>
              )}
              {section < 3 && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    setSection((prev) => (prev < 3 ? ((prev + 1) as 1 | 2 | 3) : prev))
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-3.5 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F1F5F9] disabled:opacity-60 dark:border-[#334155] dark:bg-[#1E293B] dark:text-white"
                >
                  {dict.common.next}
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={saving}
                onClick={onClose}
                className="rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-4 py-2 text-sm font-semibold text-[#334155] hover:bg-[#F1F5F9] disabled:opacity-60 dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#CBD5E1]"
              >
                {dict.common.cancel}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-5 py-2 text-sm font-bold text-white shadow-sm hover:bg-[#1D4ED8] disabled:opacity-60"
              >
                {saving ? (
                  <LoadingSpinner
                    size="xs"
                    tone="inverse"
                    srLabel={dict.common.saving}
                  />
                ) : (
                  <Check className="h-4 w-4" />
                )}
                {saving ? dict.common.saving : dict.common.save}
              </button>
            </div>
          </div>
        </form>
      </div>

      <DamagePartSelectorModal
        open={damageModalOpen}
        bodyType={bodyType}
        initialParts={filteredDamageParts}
        onClose={() => setDamageModalOpen(false)}
        onSave={(parts) => setDamageParts(parts)}
      />
    </>
  );
}
