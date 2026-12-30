"use client";

import Image from "next/image";
import Link from "next/link";
import type { ListingDto } from "@repo/shared";
import {
  BadgeCheck,
  Calendar,
  Fuel,
  Gauge,
  MapPin,
  Settings2,
  Sparkles,
} from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import {
  formatMileage,
  formatPrice,
  getFuelTypeLabel,
  getTransmissionLabel,
} from "@/lib/format";
import { useI18n } from "@/providers/auth-provider";

interface VehicleCardProps {
  listing: ListingDto;
}

export function VehicleCard({ listing }: VehicleCardProps) {
  const { language, dict } = useI18n();
  const coverImage =
    listing.images.find((img) => img.isCover) ?? listing.images[0] ?? null;
  const isVerifiedDealer = Boolean(listing.seller.dealerProfile?.isVerified);
  const sellerDisplay =
    listing.seller.dealerProfile?.companyName ?? listing.seller.fullName;

  return (
    <Link
      href={`/listings/${listing.slug}`}
      className={`group flex flex-col overflow-hidden rounded-2xl border bg-[#FFFFFF] shadow-xs transition duration-200 hover:-translate-y-0.5 hover:shadow-md dark:bg-[#1E293B] ${
        listing.isFeatured
          ? "border-[#F59E0B]/60 ring-1 ring-[#F59E0B]/25 hover:border-[#F59E0B] dark:border-[#F59E0B]/50 dark:ring-[#F59E0B]/20 dark:hover:border-[#F59E0B]"
          : "border-[#E2E8F0] hover:border-[#CBD5E1] dark:border-[#334155] dark:hover:border-[#475569]"
      }`}
    >
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#F1F5F9] dark:bg-[#0F172A]">
        {coverImage ? (
          <Image
            src={coverImage.url}
            alt={listing.title}
            fill
            sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
            className="object-cover transition duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
            {dict.home.noPhoto}
          </div>
        )}

        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
          {listing.isFeatured && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#F59E0B] px-2.5 py-1 text-[11px] font-bold tracking-wide text-slate-950 shadow-sm">
              <Sparkles className="h-3 w-3" />
              {dict.home.featuredBadge}
            </span>
          )}
          {isVerifiedDealer && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#10B981] px-2.5 py-1 text-[11px] font-semibold text-white shadow-sm">
              <BadgeCheck className="h-3 w-3" />
              {dict.home.verifiedDealerBadge}
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-center justify-between gap-2">
          <p className="flex min-w-0 items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA]">
            <BrandLogo
              name={listing.brand.name}
              slug={listing.brand.slug}
              logoUrl={listing.brand.logoUrl}
              size="xs"
            />
            <span className="truncate">
              {listing.brand.name} · {listing.model.name}
            </span>
          </p>
          <span className="shrink-0 text-xs text-[#64748B] dark:text-[#94A3B8]">
            {listing.year}
          </span>
        </div>

        <h3 className="mt-1 line-clamp-2 font-display text-base font-bold text-[#0F172A] transition group-hover:text-[#2563EB] dark:text-[#F8FAFC] dark:group-hover:text-[#60A5FA]">
          {listing.title}
        </h3>

        <p className="mt-2 font-display text-xl font-extrabold text-[#0F172A] dark:text-white">
          {formatPrice(listing.price, listing.currency)}
        </p>

        <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[#E2E8F0] pt-3 text-xs text-[#475569] dark:border-[#334155] dark:text-[#CBD5E1]">
          <span className="inline-flex items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]" />
            {listing.year}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Gauge className="h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]" />
            {formatMileage(listing.mileage)}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Fuel className="h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]" />
            {getFuelTypeLabel(listing.fuelType, language)}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Settings2 className="h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]" />
            {getTransmissionLabel(listing.transmission, language)}
          </span>
        </div>

        <div className="mt-auto flex items-center justify-between gap-2 border-t border-[#E2E8F0] pt-3 text-xs text-[#64748B] dark:border-[#334155] dark:text-[#94A3B8]">
          <span className="inline-flex items-center gap-1 truncate">
            <MapPin className="h-3.5 w-3.5 shrink-0" />
            {listing.city}, {listing.district}
          </span>
          <span className="truncate font-medium text-[#334155] dark:text-[#CBD5E1]">
            {sellerDisplay}
          </span>
        </div>
      </div>
    </Link>
  );
}
