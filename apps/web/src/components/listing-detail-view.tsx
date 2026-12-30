"use client";

import Link from "next/link";
import type { ListingDto } from "@repo/shared";
import {
  Calendar,
  Car,
  CheckCircle2,
  ChevronRight,
  Fuel,
  Gauge,
  Palette,
  Settings2,
} from "lucide-react";
import { ListingDamageReport } from "@/components/listing-damage-report";
import { ListingGallery } from "@/components/listing-gallery";
import { SellerContactCard } from "@/components/seller-contact-card";
import { VehicleCard } from "@/components/vehicle-card";
import {
  formatMileage,
  getBodyTypeLabel,
  getFeatureOption,
  getFuelTypeLabel,
  getTransmissionLabel,
} from "@/lib/format";
import { useI18n } from "@/providers/auth-provider";

interface ListingDetailViewProps {
  listing: ListingDto;
  similarListings?: ListingDto[];
}

export function ListingDetailView({
  listing,
  similarListings = [],
}: ListingDetailViewProps) {
  const { language, dict } = useI18n();

  const enabledFeatures = Object.entries(listing.features)
    .filter(([, enabled]) => enabled)
    .map(([key]) => getFeatureOption(key, language));

  const featuresByCategory = new Map<string, string[]>();
  for (const feature of enabledFeatures) {
    const catLabel = feature.categoryLabel ?? feature.category;
    const list = featuresByCategory.get(catLabel) ?? [];
    list.push(feature.label);
    featuresByCategory.set(catLabel, list);
  }

  const keySpecs = [
    {
      label: dict.listingDetail.year,
      value: String(listing.year),
      icon: Calendar,
    },
    {
      label: dict.listingDetail.mileage,
      value: formatMileage(listing.mileage),
      icon: Gauge,
    },
    {
      label: dict.listingDetail.fuelType,
      value: getFuelTypeLabel(listing.fuelType, language),
      icon: Fuel,
    },
    {
      label: dict.listingDetail.transmission,
      value: getTransmissionLabel(listing.transmission, language),
      icon: Settings2,
    },
    {
      label: dict.listingDetail.bodyType,
      value: getBodyTypeLabel(listing.bodyType, language),
      icon: Car,
    },
    {
      label: dict.listingDetail.exteriorColor,
      value: listing.color,
      icon: Palette,
    },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Breadcrumb */}
      <nav
        aria-label="Breadcrumb"
        className="mb-6 flex flex-wrap items-center gap-1.5 text-xs font-medium text-[#64748B] dark:text-[#94A3B8]"
      >
        <Link href="/" className="hover:text-[#0F172A] dark:hover:text-white">
          {dict.listingDetail.home}
        </Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <Link
          href={`/?brandId=${listing.brandId}`}
          className="hover:text-[#0F172A] dark:hover:text-white"
        >
          {listing.brand.name}
        </Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <Link
          href={`/?brandId=${listing.brandId}&modelId=${listing.modelId}`}
          className="hover:text-[#0F172A] dark:hover:text-white"
        >
          {listing.model.name}
        </Link>
        {listing.trim && (
          <>
            <ChevronRight className="h-3.5 w-3.5" />
            <span>{listing.trim.name}</span>
          </>
        )}
      </nav>

      <div className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA]">
          {listing.brand.name} · {listing.model.name}
          {listing.trim ? ` · ${listing.trim.name}` : ""}
        </p>
        <h1 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-[#0F172A] sm:text-3xl dark:text-white">
          {listing.title}
        </h1>
      </div>

      <div className="grid gap-8 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <ListingGallery
            title={listing.title}
            images={listing.images}
            isFeatured={listing.isFeatured}
            isVerifiedDealer={Boolean(listing.seller.dealerProfile?.isVerified)}
          />

          {/* 6-Item Key Specs Grid */}
          <section className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 dark:border-[#334155] dark:bg-[#1E293B]">
            <h2 className="font-display text-lg font-bold text-[#0F172A] dark:text-white">
              {dict.listingDetail.keySpecs}
            </h2>
            <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
              {keySpecs.map((spec) => {
                const Icon = spec.icon;
                return (
                  <div
                    key={spec.label}
                    className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 dark:border-[#334155] dark:bg-[#0B1120]"
                  >
                    <div className="flex items-center gap-2 text-xs text-[#64748B] dark:text-[#94A3B8]">
                      <Icon className="h-4 w-4 text-[#2563EB] dark:text-[#60A5FA]" />
                      {spec.label}
                    </div>
                    <p className="mt-1.5 text-sm font-bold text-[#0F172A] dark:text-white">
                      {spec.value}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Description */}
          <section className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 dark:border-[#334155] dark:bg-[#1E293B]">
            <h2 className="font-display text-lg font-bold text-[#0F172A] dark:text-white">
              {dict.listingDetail.description}
            </h2>
            <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-[#334155] dark:text-[#CBD5E1]">
              {listing.description}
            </p>
          </section>

          {/* Categorized Features Checklist */}
          <section className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 dark:border-[#334155] dark:bg-[#1E293B]">
            <h2 className="font-display text-lg font-bold text-[#0F172A] dark:text-white">
              {dict.listingDetail.equipmentFeatures}
            </h2>
            {enabledFeatures.length === 0 ? (
              <p className="mt-3 text-sm text-[#64748B] dark:text-[#94A3B8]">
                {dict.listingDetail.noFeatures}
              </p>
            ) : (
              <div className="mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from(featuresByCategory.entries()).map(
                  ([category, items]) => (
                    <div key={category}>
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                        {category}
                      </h3>
                      <ul className="mt-2.5 space-y-2">
                        {items.map((label) => (
                          <li
                            key={label}
                            className="flex items-center gap-2 text-sm text-[#0F172A] dark:text-[#F8FAFC]"
                          >
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#10B981]" />
                            {label}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ),
                )}
              </div>
            )}
          </section>

          {/* Paint & Damage Report */}
          <ListingDamageReport
            bodyType={listing.bodyType}
            damageReport={listing.damageReport}
          />
        </div>

        <div>
          <SellerContactCard listing={listing} />
        </div>
      </div>

      {similarListings.length > 0 && (
        <section className="mt-12 border-t border-[#E2E8F0] pt-10 dark:border-[#334155]">
          <div className="mb-6">
            <h2 className="font-display text-xl font-bold text-[#0F172A] dark:text-white">
              {dict.listingDetail.similarVehiclesTitle}
            </h2>
            <p className="mt-1 text-sm text-[#64748B] dark:text-[#94A3B8]">
              {dict.listingDetail.similarVehiclesSubtitle}
            </p>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {similarListings.map((item) => (
              <VehicleCard key={item.id} listing={item} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
