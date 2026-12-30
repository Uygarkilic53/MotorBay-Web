"use client";

import {
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from "react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import {
  BodyType,
  BOOST_DURATION_DAYS,
  BOOST_PRICE_TRY,
  CarBodyPartId,
  createListingSchema,
  deriveLegacyDamageLists,
  FIELD_LIMITS,
  FuelType,
  getBodyPartsForBodyType,
  getMaxVehicleYear,
  LISTING_DURATION_DAYS,
  LISTING_PUBLISH_PRICE_TRY,
  ListingStatus,
  SubscriptionStatus,
  Transmission,
  type BodyPartDamageEntry,
  type ListingImageDto,
  type SubscriptionSummaryDto,
} from "@repo/shared";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Car,
  Check,
  ImagePlus,
  ShieldAlert,
  Sparkles,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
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
import { ApiClientError, catalogApi, listingsApi, paymentsApi } from "@/lib/api";
import {
  getBodyPartConditionMeta,
  getLocalizedBodyPartLabel,
  getNonOriginalParts,
} from "@/lib/damage";
import {
  formatMileage,
  formatPrice,
  getBodyTypeLabel,
  getFuelTypeLabel,
  getTransmissionLabel,
  getVehicleFeatureOptions,
} from "@/lib/format";
import { notify } from "@/lib/toast";
import { useAuth, useI18n } from "@/providers/auth-provider";

const MAX_FILES = 10;
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
const ACCEPTED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

interface SelectedPhoto {
  file: File;
  previewUrl: string;
}

function CreateListingWizard() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, isLoading } = useAuth();
  const { language, dict, fmt } = useI18n();
  const steps = [
    { id: 1, label: dict.listingForm.step1 },
    { id: 2, label: dict.listingForm.step2 },
    { id: 3, label: dict.listingForm.step3 },
    { id: 4, label: dict.listingForm.step4 },
  ];
  const localizedFeatures = getVehicleFeatureOptions(language);

  const [step, setStep] = useState(1);

  // Step 1 fields
  const [catalogSelection, setCatalogSelection] =
    useState<VehicleCatalogSelection>({
      provider: "carapi",
      brand: null,
      model: null,
      trim: null,
    });
  const [title, setTitle] = useState("");
  const [year, setYear] = useState("2023");
  const [mileage, setMileage] = useState("25000");
  const [price, setPrice] = useState("1500000");
  const [color, setColor] = useState("");
  const [city, setCity] = useState("");
  const [district, setDistrict] = useState("");

  // Step 2 fields
  const [fuelType, setFuelType] = useState<FuelType>(FuelType.GASOLINE);
  const [transmission, setTransmission] = useState<Transmission>(
    Transmission.AUTOMATIC,
  );
  const [bodyType, setBodyType] = useState<BodyType>(BodyType.SEDAN);
  const [description, setDescription] = useState("");
  const [features, setFeatures] = useState<Record<string, boolean>>({});

  // Step 3 fields
  const [photos, setPhotos] = useState<SelectedPhoto[]>([]);
  const [existingPhotos, setExistingPhotos] = useState<ListingImageDto[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [tramerRecordTry, setTramerRecordTry] = useState("0");
  const [damageParts, setDamageParts] = useState<
    Record<string, BodyPartDamageEntry>
  >({});
  const [damageModalOpen, setDamageModalOpen] = useState(false);

  // Step 4 fields
  const [wantBoost, setWantBoost] = useState(false);
  const [activeListingId, setActiveListingId] = useState<string | null>(null);
  const [hydratingDraft, setHydratingDraft] = useState(false);
  const [paymentFailureBanner, setPaymentFailureBanner] = useState<
    string | null
  >(null);
  const [submitting, setSubmitting] = useState(false);
  const [cancellingDraft, setCancellingDraft] = useState(false);
  const [subscriptionSummary, setSubscriptionSummary] =
    useState<SubscriptionSummaryDto | null>(null);

  const hydratedListingRef = useRef<string | null>(null);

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

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace("/login?next=/listings/new");
    }
  }, [isLoading, user, router]);

  useEffect(() => {
    if (!user) return;
    paymentsApi
      .subscription()
      .then((res) => setSubscriptionSummary(res.subscription))
      .catch(() => {
        // Non-blocking; fallback uses auth user snapshot
      });
  }, [user]);

  // Hydrate draft when returning from failed/cancelled Stripe boost checkout
  useEffect(() => {
    if (isLoading || !user) return;
    const resumeListingId = searchParams.get("listingId");
    if (!resumeListingId || hydratedListingRef.current === resumeListingId) {
      return;
    }

    const stepParam = searchParams.get("step");
    const paymentParam = searchParams.get("payment");
    hydratedListingRef.current = resumeListingId;
    setHydratingDraft(true);

    listingsApi
      .myAll()
      .then(async ({ items }) => {
        const matched = items.find((item) => item.id === resumeListingId);
        if (!matched) {
          notify.error("Could not find the saved draft listing to resume.");
          return;
        }

        setActiveListingId(matched.id);
        setCatalogSelection((prev) => ({
          ...prev,
          brand: {
            id: matched.brand.id,
            name: matched.brand.name,
            slug: matched.brand.slug,
            logoUrl: matched.brand.logoUrl,
          },
          model: {
            id: matched.model.id,
            name: matched.model.name,
            slug: matched.model.slug,
          },
          trim: matched.trim
            ? {
                id: matched.trim.id,
                name: matched.trim.name,
                slug: matched.trim.slug,
                defaultFuelType: matched.trim.defaultFuelType,
                defaultTransmission: matched.trim.defaultTransmission,
                defaultBodyType: matched.trim.defaultBodyType,
                yearFrom: matched.trim.yearFrom,
                yearTo: matched.trim.yearTo,
              }
            : null,
        }));
        setTitle(matched.title);
        setYear(String(matched.year));
        setMileage(String(matched.mileage));
        setPrice(String(matched.price));
        setColor(matched.color);
        setCity(matched.city);
        setDistrict(matched.district);
        setFuelType(matched.fuelType);
        setTransmission(matched.transmission);
        setBodyType(matched.bodyType);
        setDescription(matched.description);
        setFeatures(matched.features ?? {});
        setExistingPhotos(matched.images ?? []);
        setTramerRecordTry(String(matched.damageReport.tramerRecordTry ?? 0));
        setDamageParts(matched.damageReport.parts ?? {});
        setWantBoost(true);
        setStep(stepParam === "4" || paymentParam ? 4 : 1);

        if (paymentParam === "cancelled" || paymentParam === "failed") {
          void paymentsApi.cancelBoost(matched.id).catch(() => {
            // Non-blocking cleanup for pending payment
          });
          setPaymentFailureBanner(
            "Your publishing payment was not completed. Your listing is safely saved as a draft — you can retry checkout, adjust your Featured Boost selection, save as draft, or cancel manually.",
          );
          notify.warning(
            "Payment was not completed. Returned to Boost & Publish.",
          );
          router.replace(`/listings/new?step=4&listingId=${matched.id}`, {
            scroll: false,
          });
        }
      })
      .catch(() => {
        notify.error("Failed to restore your listing draft.");
      })
      .finally(() => {
        setHydratingDraft(false);
      });
  }, [isLoading, user, searchParams, router]);

  useEffect(() => {
    return () => {
      for (const photo of photos) {
        URL.revokeObjectURL(photo.previewUrl);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function addFiles(incoming: FileList | null) {
    if (!incoming) return;
    const validPhotos: SelectedPhoto[] = [];
    const totalExisting = existingPhotos.length;

    for (const file of Array.from(incoming)) {
      if (!ACCEPTED_TYPES.has(file.type)) {
        notify.error(`${file.name}: Only JPG, PNG, and WebP are supported.`);
        continue;
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        notify.error(`${file.name}: Maximum image size is 5MB.`);
        continue;
      }
      if (totalExisting + photos.length + validPhotos.length >= MAX_FILES) {
        notify.warning(`Maximum ${MAX_FILES} photos allowed per listing.`);
        break;
      }
      validPhotos.push({
        file,
        previewUrl: URL.createObjectURL(file),
      });
    }

    if (validPhotos.length > 0) {
      setPhotos((prev) => [...prev, ...validPhotos]);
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

  function removePhoto(index: number) {
    setPhotos((prev) => {
      const target = prev[index];
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((_, i) => i !== index);
    });
  }

  async function removeExistingPhoto(imageId: string) {
    if (!activeListingId) return;
    try {
      await listingsApi.removeImage(activeListingId, imageId);
      setExistingPhotos((prev) => prev.filter((img) => img.id !== imageId));
      notify.success("Photo removed.");
    } catch (error) {
      notify.error(
        error instanceof ApiClientError
          ? error.message
          : "Failed to remove photo.",
      );
    }
  }

  function toggleFeature(key: string) {
    setFeatures((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  }

  function validateStep(currentStep: number): boolean {
    if (currentStep === 1) {
      if (!catalogSelection.brand || !catalogSelection.model) {
        notify.error(dict.listingForm.catalogPicker.selectBrandAndModelError);
        return false;
      }
      if (title.trim().length < 5) {
        notify.error("Listing title must be at least 5 characters.");
        return false;
      }
      if (!price || Number(price) <= 0) {
        notify.error("Please enter a valid price.");
        return false;
      }
      if (
        color.trim().length < 2 ||
        city.trim().length < 2 ||
        district.trim().length < 2
      ) {
        notify.error("Please complete color, city, and district.");
        return false;
      }
    }

    if (currentStep === 2) {
      if (description.trim().length < 20) {
        notify.error("Description must be at least 20 characters.");
        return false;
      }
    }

    if (currentStep === 3) {
      if (existingPhotos.length + photos.length < 1) {
        notify.error(dict.listingForm.photoRequiredError);
        return false;
      }
    }

    return true;
  }

  async function handleSubmit(
    targetStatus: ListingStatus.DRAFT | ListingStatus.PENDING,
  ) {
    if (!catalogSelection.brand || !catalogSelection.model) {
      setStep(1);
      notify.error(dict.listingForm.catalogPicker.selectBrandAndModelError);
      return;
    }

    if (existingPhotos.length + photos.length < 1) {
      setStep(3);
      notify.error(dict.listingForm.photoRequiredError);
      return;
    }

    const isPublishAction = targetStatus === ListingStatus.PENDING;
    const { paintedParts, replacedParts } = deriveLegacyDamageLists(
      bodyType,
      filteredDamageParts,
    );

    setSubmitting(true);
    let resolvedBrandId = catalogSelection.brand.id ?? "";
    let resolvedModelId = catalogSelection.model.id ?? "";
    let resolvedTrimId = catalogSelection.trim?.id ?? null;

    if (needsCatalogResolve(catalogSelection)) {
      const payload = buildResolveCatalogPayload(catalogSelection);
      if (!payload) {
        setSubmitting(false);
        setStep(1);
        notify.error(dict.listingForm.catalogPicker.selectBrandAndModelError);
        return;
      }
      try {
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
      } catch (error) {
        setSubmitting(false);
        notify.error(
          error instanceof ApiClientError
            ? error.message
            : dict.listingForm.catalogPicker.resolveFailedToast,
        );
        return;
      }
    }

    const parsed = createListingSchema.safeParse({
      brandId: resolvedBrandId,
      modelId: resolvedModelId,
      trimId: resolvedTrimId,
      title,
      description,
      price: Number(price),
      currency: "TRY",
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
        summary: "",
        parts: filteredDamageParts,
      },
      // Always save as DRAFT before initiating publish checkout / free Dealer Pro submission
      status: ListingStatus.DRAFT,
    });

    if (!parsed.success) {
      setSubmitting(false);
      const firstIssue = parsed.error.issues[0];
      notify.error(firstIssue?.message ?? "Please review your listing fields.");
      return;
    }

    try {
      const { listing } = activeListingId
        ? await listingsApi.update(activeListingId, parsed.data)
        : await listingsApi.create(parsed.data);

      setActiveListingId(listing.id);

      let persistedPhotosCount = existingPhotos.length;
      if (photos.length > 0) {
        try {
          const uploaded = await listingsApi.uploadImages(
            listing.id,
            photos.map((p) => p.file),
          );
          persistedPhotosCount += uploaded.images.length;
          setExistingPhotos((prev) => [...prev, ...uploaded.images]);
          for (const photo of photos) {
            URL.revokeObjectURL(photo.previewUrl);
          }
          setPhotos([]);
        } catch (uploadError) {
          const msg =
            uploadError instanceof ApiClientError
              ? uploadError.message
              : "Image upload failed";
          if (isPublishAction && persistedPhotosCount < 1) {
            notify.error(dict.listingForm.photoUploadRequiredToPublish);
            return;
          }
          notify.warning(
            `Listing saved, but photo upload was skipped: ${msg}`,
          );
        }
      }

      if (isPublishAction && persistedPhotosCount < 1) {
        setStep(3);
        notify.error(dict.listingForm.photoRequiredError);
        return;
      }

      if (isPublishAction) {
        try {
          const checkout = await paymentsApi.publishCheckout({
            listingId: listing.id,
            includeBoost: wantBoost,
            source: "wizard",
            mode: "publish",
          });
          setPaymentFailureBanner(null);

          if (checkout.freeSubmission) {
            notify.success(
              "Listing submitted for admin review (included with Dealer Pro)!",
            );
            router.push("/dashboard?tab=listings");
            return;
          }

          if (checkout.url) {
            window.location.href = checkout.url;
            return;
          }

          throw new Error("Stripe checkout URL missing");
        } catch (stripeError) {
          const msg =
            stripeError instanceof ApiClientError
              ? stripeError.message
              : stripeError instanceof Error
                ? stripeError.message
                : "Stripe checkout unavailable";
          setPaymentFailureBanner(
            `Publishing checkout could not start: ${msg}. Your listing is saved as a draft — you can retry, save as draft, or cancel manually.`,
          );
          notify.error(`Checkout failed: ${msg}`);
          return;
        }
      }

      notify.success("Listing saved as draft.");
      router.push("/dashboard?tab=listings");
    } catch (error) {
      const message =
        error instanceof ApiClientError
          ? error.message
          : "Failed to save listing.";
      notify.error(message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancelListing() {
    if (!activeListingId) {
      router.push("/dashboard?tab=listings");
      return;
    }

    setCancellingDraft(true);
    try {
      await listingsApi.remove(activeListingId);
      notify.info("Listing cancelled and draft removed.");
      router.push("/dashboard?tab=listings");
    } catch (error) {
      notify.error(
        error instanceof ApiClientError
          ? error.message
          : "Failed to cancel draft listing.",
      );
    } finally {
      setCancellingDraft(false);
    }
  }

  if (isLoading || !user) {
    return <LoadingSpinner variant="page" label="Checking your session..." />;
  }

  if (hydratingDraft) {
    return <LoadingSpinner variant="page" label="Restoring your listing..." />;
  }

  const selectedBrandName = catalogSelection.brand?.name ?? "—";
  const selectedModelName = catalogSelection.model?.name ?? "—";
  const selectedTrimName = catalogSelection.trim?.name;
  const totalPhotosCount = existingPhotos.length + photos.length;
  const tramerAmount = Number(tramerRecordTry || 0);
  const isActiveDealerPro = Boolean(
    subscriptionSummary?.plan === "DEALER_PRO" ||
      (user.dealerProfile?.subscriptionStatus === SubscriptionStatus.ACTIVE &&
        (!user.dealerProfile.subscriptionEndsAt ||
          new Date(user.dealerProfile.subscriptionEndsAt).getTime() >
            Date.now())),
  );
  const isActiveIndividualPro = Boolean(
    subscriptionSummary?.plan === "INDIVIDUAL_PRO",
  );
  const hasFreePublishPerk = Boolean(
    subscriptionSummary
      ? subscriptionSummary.freePublishAvailable
      : isActiveDealerPro,
  );
  const publishFeeTry = hasFreePublishPerk ? 0 : LISTING_PUBLISH_PRICE_TRY;
  const boostFeeTry = wantBoost ? BOOST_PRICE_TRY : 0;
  const totalCheckoutTry = publishFeeTry + boostFeeTry;
  const liveDurationDays =
    LISTING_DURATION_DAYS + (wantBoost ? BOOST_DURATION_DAYS : 0);

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA]">
          {dict.nav.sellYourCar}
        </p>
        <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-[#0F172A] dark:text-white">
          {dict.listingForm.pageTitle}
        </h1>
      </div>

      {/* 4-Step Progress Stepper */}
      <ol className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {steps.map((item) => {
          const isCompleted = step > item.id;
          const isCurrent = step === item.id;
          return (
            <li
              key={item.id}
              className={`flex items-center gap-2.5 rounded-xl border p-3 text-xs font-semibold transition ${
                isCurrent
                  ? "border-[#2563EB] bg-[#EFF6FF] text-[#2563EB] dark:border-[#60A5FA] dark:bg-[#1E293B] dark:text-[#60A5FA]"
                  : isCompleted
                    ? "border-[#10B981]/40 bg-[#10B981]/10 text-[#059669] dark:text-[#34D399]"
                    : "border-[#E2E8F0] bg-[#FFFFFF] text-[#64748B] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#94A3B8]"
              }`}
            >
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                  isCurrent
                    ? "bg-[#2563EB] text-white"
                    : isCompleted
                      ? "bg-[#10B981] text-white"
                      : "bg-[#E2E8F0] text-[#475569] dark:bg-[#334155] dark:text-[#CBD5E1]"
                }`}
              >
                {isCompleted ? <Check className="h-3.5 w-3.5" /> : item.id}
              </span>
              <span>{item.label}</span>
            </li>
          );
        })}
      </ol>

      <div className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 shadow-xs sm:p-8 dark:border-[#334155] dark:bg-[#1E293B]">
        {/* STEP 1 */}
        {step === 1 && (
          <div className="space-y-5">
            <h2 className="font-display text-xl font-bold text-[#0F172A] dark:text-white">
              1. {dict.listingForm.step1}
            </h2>

            <VehicleCatalogPicker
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
                  notify.info(dict.listingForm.catalogPicker.specsPrefilledToast);
                }
              }}
            />

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label className="block text-sm font-medium">
                  {dict.listingForm.titleLabel} *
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
                placeholder={dict.listingForm.titlePlaceholder}
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm dark:border-[#334155] dark:bg-[#0B1120]"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-sm font-medium">
                  {dict.listingForm.priceLabel} *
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
                  {dict.listingForm.yearLabel} *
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
                  {dict.listingForm.mileageLabel} *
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
                  {dict.listingForm.colorLabel} *
                </label>
                <input
                  type="text"
                  minLength={FIELD_LIMITS.listingColor.min}
                  maxLength={FIELD_LIMITS.listingColor.max}
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  placeholder={dict.listingForm.colorPlaceholder}
                  className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm dark:border-[#334155] dark:bg-[#0B1120]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium">
                  {dict.listingForm.cityLabel} *
                </label>
                <input
                  type="text"
                  minLength={FIELD_LIMITS.city.min}
                  maxLength={FIELD_LIMITS.city.max}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="İstanbul"
                  className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm dark:border-[#334155] dark:bg-[#0B1120]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium">
                  {dict.listingForm.districtLabel} *
                </label>
                <input
                  type="text"
                  minLength={FIELD_LIMITS.district.min}
                  maxLength={FIELD_LIMITS.district.max}
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  placeholder="Beşiktaş"
                  className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm dark:border-[#334155] dark:bg-[#0B1120]"
                />
              </div>
            </div>
          </div>
        )}

        {/* STEP 2 */}
        {step === 2 && (
          <div className="space-y-6">
            <h2 className="font-display text-xl font-bold text-[#0F172A] dark:text-white">
              2. {dict.listingForm.step2}
            </h2>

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
                rows={4}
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

        {/* STEP 3 */}
        {step === 3 && (
          <div className="space-y-6">
            <h2 className="font-display text-xl font-bold text-[#0F172A] dark:text-white">
              3. {dict.listingForm.step3}
            </h2>

            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-bold text-[#0F172A] dark:text-white">
                    {dict.listingForm.photosTitle}{" "}
                    <span className="text-rose-500">*</span>
                  </h3>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      totalPhotosCount < 1
                        ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                        : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                    }`}
                  >
                    {totalPhotosCount < 1
                      ? dict.listingForm.photoRequiredBadge
                      : `${totalPhotosCount} / ${MAX_FILES}`}
                  </span>
                </div>
                {totalPhotosCount >= 1 && (
                  <span className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                    {totalPhotosCount} / {MAX_FILES}
                  </span>
                )}
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition ${
                  isDragging
                    ? "border-[#2563EB] bg-[#EFF6FF] dark:bg-[#0F172A]"
                    : totalPhotosCount < 1
                      ? "border-amber-300 bg-amber-50/40 dark:border-amber-800/70 dark:bg-amber-950/15"
                      : "border-[#CBD5E1] bg-[#F8FAFC] dark:border-[#334155] dark:bg-[#0B1120]"
                }`}
              >
                <UploadCloud className="h-10 w-10 text-[#2563EB] dark:text-[#60A5FA]" />
                <p className="mt-3 text-sm font-semibold text-[#0F172A] dark:text-white">
                  Drag &amp; drop up to 10 photos here
                </p>
                <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
                  JPG, PNG, or WebP up to 5MB each. Automatically optimized to WebP
                  via Cloudinary.
                </p>
                <label className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8]">
                  <ImagePlus className="h-4 w-4" />
                  Choose Photos
                  <input
                    data-testid="listing-photo-input"
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {(existingPhotos.length > 0 || photos.length > 0) && (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {existingPhotos.map((img, index) => (
                  <div
                    key={img.id}
                    className="group relative aspect-[16/10] overflow-hidden rounded-xl border border-[#E2E8F0] dark:border-[#334155]"
                  >
                    <Image
                      src={img.url}
                      alt={`Uploaded photo ${index + 1}`}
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
                      aria-label="Remove uploaded photo"
                      onClick={() => void removeExistingPhoto(img.id)}
                      className="absolute top-2 right-2 rounded-lg bg-slate-950/70 p-1.5 text-white opacity-90 transition hover:bg-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}

                {photos.map((photo, index) => (
                  <div
                    key={photo.previewUrl}
                    className="group relative aspect-[16/10] overflow-hidden rounded-xl border border-[#E2E8F0] dark:border-[#334155]"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={photo.previewUrl}
                      alt={`Upload preview ${index + 1}`}
                      className="h-full w-full object-cover"
                    />
                    {existingPhotos.length === 0 && index === 0 && (
                      <span className="absolute top-2 left-2 rounded-full bg-[#2563EB] px-2 py-0.5 text-[10px] font-bold text-white">
                        Cover
                      </span>
                    )}
                    <button
                      type="button"
                      aria-label="Remove photo"
                      onClick={() => removePhoto(index)}
                      className="absolute top-2 right-2 rounded-lg bg-slate-950/70 p-1.5 text-white opacity-90 transition hover:bg-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Interactive Body Part Paint & Damage Section */}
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
                    <p className="text-xs leading-relaxed text-[#475569] dark:text-[#CBD5E1]">
                      Open the interactive{" "}
                      <span className="font-semibold text-[#0F172A] dark:text-white">
                        {getBodyTypeLabel(bodyType, language)}
                      </span>{" "}
                      body selector to mark painted, locally painted, replaced,
                      fixed, or damaged panels and add an explanation for each
                      part.
                    </p>

                    <BodyConditionLegend compact />

                    {markedDamageEntries.length === 0 ? (
                      <div className="rounded-xl border border-[#10B981]/30 bg-[#10B981]/10 px-3.5 py-2.5 text-xs font-semibold text-[#047857] dark:text-[#6EE7B7]">
                        {dict.damage.allOriginal}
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

        {/* STEP 4 */}
        {step === 4 && (
          <div className="space-y-6">
            <h2 className="font-display text-xl font-bold text-[#0F172A] dark:text-white">
              4. Review, Boost &amp; Publish
            </h2>

            {paymentFailureBanner && (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/35 dark:text-amber-200"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <div className="flex-1 space-y-1">
                  <p className="font-bold">Payment not completed</p>
                  <p>{paymentFailureBanner}</p>
                </div>
                <button
                  type="button"
                  aria-label="Dismiss payment notice"
                  onClick={() => setPaymentFailureBanner(null)}
                  className="rounded-lg p-1 text-amber-700 hover:bg-amber-100 dark:text-amber-300 dark:hover:bg-amber-900/40"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {totalPhotosCount < 1 && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-300 bg-rose-50 p-4 text-xs text-rose-900 dark:border-rose-900/70 dark:bg-rose-950/35 dark:text-rose-200"
              >
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                  <p className="font-semibold">
                    {dict.dashboard.modals.photoRequiredWarning}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
                >
                  <ImagePlus className="h-3.5 w-3.5" />
                  {dict.dashboard.modals.addPhotosBtn}
                </button>
              </div>
            )}

            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-5 dark:border-[#334155] dark:bg-[#0B1120]">
              <div className="flex items-center gap-2.5">
                {catalogSelection.brand && (
                  <BrandLogo
                    name={catalogSelection.brand.name}
                    slug={catalogSelection.brand.slug}
                    logoUrl={catalogSelection.brand.logoUrl}
                    size="sm"
                  />
                )}
                <p className="text-xs font-semibold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA]">
                  {selectedBrandName} · {selectedModelName}
                  {selectedTrimName ? ` · ${selectedTrimName}` : ""}
                </p>
              </div>
              <h3 className="mt-1 font-display text-lg font-bold text-[#0F172A] dark:text-white">
                {title}
              </h3>
              <p className="mt-1 font-display text-2xl font-extrabold text-[#0F172A] dark:text-white">
                {formatPrice(Number(price || 0), "TRY")}
              </p>
              <div className="mt-3 flex flex-wrap gap-3 text-xs text-[#64748B] dark:text-[#94A3B8]">
                <span>{year}</span>
                <span>·</span>
                <span>{formatMileage(Number(mileage || 0))}</span>
                <span>·</span>
                <span>{getFuelTypeLabel(fuelType, language)}</span>
                <span>·</span>
                <span>{getTransmissionLabel(transmission, language)}</span>
                <span>·</span>
                <span>{getBodyTypeLabel(bodyType, language)}</span>
                <span>·</span>
                <span>
                  {city}, {district}
                </span>
                <span>·</span>
                <span>{totalPhotosCount} photo(s) attached</span>
              </div>
              <p className="mt-2.5 text-xs font-medium text-[#475569] dark:text-[#CBD5E1]">
                {dict.damage.title}:{" "}
                {markedDamageEntries.length === 0 && tramerAmount === 0
                  ? dict.damage.cleanReport
                  : `${fmt(dict.damage.partsMarkedSummary, {
                      count: markedDamageEntries.length,
                    })} · Tramer ${formatPrice(tramerAmount, "TRY")}`}
              </p>
            </div>

            {/* Publishing Fee & Refund Policy */}
            <div className="rounded-2xl border border-[#2563EB]/30 bg-[#EFF6FF] p-5 dark:border-[#60A5FA]/30 dark:bg-[#1E293B]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-base font-bold text-[#0F172A] dark:text-white">
                  Publishing Fee &amp; Refund Guarantee
                </h3>
                <span className="rounded-full bg-[#2563EB] px-3 py-0.5 text-xs font-extrabold text-white">
                  {hasFreePublishPerk
                    ? isActiveDealerPro
                      ? "₺0 TRY (Dealer Pro)"
                      : "₺0 TRY (Individual Pro)"
                    : `₺${LISTING_PUBLISH_PRICE_TRY} TRY`}
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#334155] dark:text-[#CBD5E1]">
                {hasFreePublishPerk ? (
                  isActiveDealerPro ? (
                    <>
                      Your active Dealer Pro subscription covers the{" "}
                      <strong>₺{LISTING_PUBLISH_PRICE_TRY} TRY</strong>{" "}
                      publishing fee. Your advert will stay live for{" "}
                      <strong>{LISTING_DURATION_DAYS} days</strong> once
                      approved by an admin.
                    </>
                  ) : (
                    <>
                      Your active Individual Pro subscription covers the{" "}
                      <strong>₺{LISTING_PUBLISH_PRICE_TRY} TRY</strong>{" "}
                      publishing fee (
                      <strong>
                        {subscriptionSummary?.activeListingsUsed ?? 0} /{" "}
                        {subscriptionSummary?.freePublishQuota ?? 3}
                      </strong>{" "}
                      active/pending slots currently used). Your advert will
                      stay live for <strong>{LISTING_DURATION_DAYS} days</strong>{" "}
                      once approved by an admin.
                    </>
                  )
                ) : (
                  <>
                    {isActiveIndividualPro && (
                      <>
                        All{" "}
                        <strong>
                          {subscriptionSummary?.freePublishQuota ?? 3}
                        </strong>{" "}
                        Individual Pro free active/pending advert slots are
                        currently in use.{" "}
                      </>
                    )}
                    Submitting your advert charges{" "}
                    <strong>₺{LISTING_PUBLISH_PRICE_TRY} TRY</strong> via
                    Stripe Checkout and sends it to admin review. Once approved,
                    your advert stays live for{" "}
                    <strong>{LISTING_DURATION_DAYS} days</strong>. If an admin
                    rejects your advert or you cancel while it is pending,{" "}
                    <strong>
                      100% of your payment is refunded automatically
                    </strong>
                    .
                  </>
                )}
              </p>
            </div>

            <label className="flex cursor-pointer items-start gap-4 rounded-2xl border-2 border-[#F59E0B]/40 bg-[#FFFBEB] p-5 transition hover:border-[#F59E0B] dark:bg-[#F59E0B]/10">
              <input
                type="checkbox"
                checked={wantBoost}
                onChange={(e) => setWantBoost(e.target.checked)}
                className="mt-1 h-5 w-5 rounded border-[#F59E0B] text-[#F59E0B] focus:ring-[#F59E0B]"
              />
              <div className="flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-display text-base font-bold text-[#0F172A] dark:text-white">
                    <Sparkles className="h-4 w-4 text-[#F59E0B]" />
                    7-Day Featured Listing Boost (+7 Bonus Days)
                  </span>
                  <span className="rounded-full bg-[#F59E0B] px-3 py-0.5 text-xs font-extrabold text-slate-950">
                    +₺{BOOST_PRICE_TRY} TRY
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#475569] dark:text-[#CBD5E1]">
                  Pin your vehicle at the top of search results with an amber
                  Featured badge for {BOOST_DURATION_DAYS} days starting on
                  admin approval, and add{" "}
                  <strong>+{BOOST_DURATION_DAYS} bonus days</strong> to your
                  advert&apos;s duration ({" "}
                  <strong>
                    {LISTING_DURATION_DAYS + BOOST_DURATION_DAYS} days total
                  </strong>
                  ).
                </p>
              </div>
            </label>

            {/* Checkout Summary */}
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-sm dark:border-[#334155] dark:bg-[#0B1120]">
              <div className="flex items-center justify-between text-xs text-[#475569] dark:text-[#CBD5E1]">
                <span>
                  Publishing Fee ({LISTING_DURATION_DAYS} days after approval)
                </span>
                <span className="font-semibold">
                  {hasFreePublishPerk
                    ? isActiveDealerPro
                      ? "Free (Dealer Pro)"
                      : "Free (Individual Pro)"
                    : `₺${publishFeeTry} TRY`}
                </span>
              </div>
              {wantBoost && (
                <div className="mt-2 flex items-center justify-between text-xs text-[#475569] dark:text-[#CBD5E1]">
                  <span>
                    {BOOST_DURATION_DAYS}-Day Featured Boost (+
                    {BOOST_DURATION_DAYS} bonus days)
                  </span>
                  <span className="font-semibold">₺{boostFeeTry} TRY</span>
                </div>
              )}
              <div className="mt-3 flex items-center justify-between border-t border-[#E2E8F0] pt-3 dark:border-[#334155]">
                <div>
                  <span className="font-display text-sm font-bold text-[#0F172A] dark:text-white">
                    Total Due Today
                  </span>
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    Live for {liveDurationDays} days once approved by admin
                  </p>
                </div>
                <span className="font-display text-xl font-extrabold tabular-nums text-[#0F172A] dark:text-white">
                  ₺{totalCheckoutTry} TRY
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Wizard Footer Controls */}
        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-6 dark:border-[#334155]">
          {step > 1 ? (
            <button
              type="button"
              disabled={submitting || cancellingDraft}
              onClick={() => setStep((s) => s - 1)}
              className="inline-flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-4 py-2.5 text-sm font-semibold text-[#0F172A] hover:bg-[#F8FAFC] disabled:opacity-60 dark:border-[#334155] dark:bg-[#0B1120] dark:text-white"
            >
              <ArrowLeft className="h-4 w-4" />
              {dict.listingForm.backBtn}
            </button>
          ) : (
            <div />
          )}

          {step < 4 ? (
            <button
              type="button"
              onClick={() => {
                if (validateStep(step)) {
                  setStep((s) => s + 1);
                }
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8]"
            >
              {dict.listingForm.continueBtn}
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled={submitting || cancellingDraft}
                onClick={() => void handleCancelListing()}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-60 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300"
              >
                {cancellingDraft && (
                  <LoadingSpinner size="xs" srLabel={dict.common.loading} />
                )}
                {cancellingDraft ? dict.common.loading : dict.common.cancel}
              </button>
              <button
                type="button"
                disabled={submitting || cancellingDraft}
                onClick={() => void handleSubmit(ListingStatus.DRAFT)}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-5 py-2.5 text-sm font-semibold text-[#0F172A] transition hover:bg-[#F8FAFC] disabled:opacity-60 dark:border-[#334155] dark:bg-[#0B1120] dark:text-white"
              >
                {submitting && (
                  <LoadingSpinner size="xs" srLabel={dict.listingForm.savingDraft} />
                )}
                {submitting ? dict.common.saving : dict.listingForm.saveDraft}
              </button>
              <button
                type="button"
                disabled={submitting || cancellingDraft || totalPhotosCount < 1}
                onClick={() => void handleSubmit(ListingStatus.PENDING)}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1D4ED8] disabled:opacity-60"
              >
                {submitting ? (
                  <LoadingSpinner
                    size="xs"
                    tone="inverse"
                    srLabel={dict.listingForm.submitting}
                  />
                ) : (
                  <Check className="h-4 w-4" />
                )}
                {submitting
                  ? dict.listingForm.submitting
                  : totalCheckoutTry === 0
                    ? dict.dashboard.modals.submitPublishFree
                    : fmt(dict.dashboard.modals.payAndPublish, {
                        amount: totalCheckoutTry,
                      })}
              </button>
            </div>
          )}
        </div>
      </div>

      <DamagePartSelectorModal
        open={damageModalOpen}
        bodyType={bodyType}
        initialParts={filteredDamageParts}
        onClose={() => setDamageModalOpen(false)}
        onSave={(parts) => setDamageParts(parts)}
      />
    </div>
  );
}

export default function CreateListingPage() {
  return (
    <Suspense
      fallback={
        <LoadingSpinner variant="page" label="Loading listing wizard..." />
      }
    >
      <CreateListingWizard />
    </Suspense>
  );
}
