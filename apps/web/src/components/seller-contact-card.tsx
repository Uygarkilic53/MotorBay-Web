"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import type { ListingDto } from "@repo/shared";
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  Eye,
  MapPin,
  Phone,
  Share2,
  User as UserIcon,
} from "lucide-react";
import { formatDate, formatPrice } from "@/lib/format";
import { notify } from "@/lib/toast";
import { useI18n } from "@/providers/auth-provider";

interface SellerContactCardProps {
  listing: ListingDto;
}

export function SellerContactCard({ listing }: SellerContactCardProps) {
  const { language, dict, fmt } = useI18n();
  const [phoneRevealed, setPhoneRevealed] = useState(false);
  const dealer = listing.seller.dealerProfile;

  async function handleShare() {
    const shareUrl = window.location.href;
    try {
      await navigator.clipboard.writeText(shareUrl);
      notify.success(dict.listingDetail.linkCopied);
    } catch {
      notify.info(dict.listingDetail.shareFallback);
    }
  }

  return (
    <div className="space-y-4 lg:sticky lg:top-20">
      <div className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 shadow-xs dark:border-[#334155] dark:bg-[#1E293B]">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
              {dict.listingDetail.askingPrice}
            </p>
            <p className="mt-1 font-display text-3xl font-extrabold text-[#0F172A] dark:text-white">
              {formatPrice(listing.price, listing.currency)}
            </p>
          </div>
          <button
            type="button"
            onClick={handleShare}
            aria-label={dict.listingDetail.shareListing}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E2E8F0] text-[#475569] transition hover:bg-[#F8FAFC] hover:text-[#0F172A] dark:border-[#334155] dark:text-[#CBD5E1] dark:hover:bg-[#334155]"
          >
            <Share2 className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-4 border-y border-[#E2E8F0] py-3 text-xs text-[#64748B] dark:border-[#334155] dark:text-[#94A3B8]">
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5" />
            {listing.city}, {listing.district}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Eye className="h-3.5 w-3.5" />
            {fmt(dict.listingDetail.viewsCount, { count: listing.viewsCount })}
          </span>
          <span>
            {fmt(dict.listingDetail.listedOn, {
              date: formatDate(listing.createdAt, language),
            })}
          </span>
        </div>

        <div className="mt-5 space-y-2.5">
          {listing.seller.phone ? (
            phoneRevealed ? (
              <a
                href={`tel:${listing.seller.phone}`}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#10B981] px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#059669]"
              >
                <Phone className="h-4 w-4" />
                {listing.seller.phone}
              </a>
            ) : (
              <button
                type="button"
                onClick={() => setPhoneRevealed(true)}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#1D4ED8]"
              >
                <Phone className="h-4 w-4" />
                {dict.listingDetail.showPhone}
              </button>
            )
          ) : (
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-center text-xs text-[#64748B] dark:border-[#334155] dark:bg-[#0B1120] dark:text-[#94A3B8]">
              {dict.listingDetail.noPhone}
            </div>
          )}
        </div>
      </div>

      {/* Seller / Dealership Profile Card */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 shadow-xs dark:border-[#334155] dark:bg-[#1E293B]">
        {dealer ? (
          <>
            <div className="flex items-start gap-3.5">
              <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] dark:border-[#334155] dark:bg-[#0B1120]">
                {dealer.logoUrl ? (
                  <Image
                    src={dealer.logoUrl}
                    alt={dealer.companyName}
                    fill
                    sizes="48px"
                    className="object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-[#64748B]">
                    <Building2 className="h-5 w-5" />
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h2 className="truncate font-display text-base font-bold text-[#0F172A] dark:text-white">
                    {dealer.companyName}
                  </h2>
                  {dealer.isVerified && (
                    <BadgeCheck
                      aria-label={dict.listingDetail.verifiedDealer}
                      className="h-4 w-4 shrink-0 text-[#10B981]"
                    />
                  )}
                </div>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                  {fmt(dict.listingDetail.contactLabel, {
                    name: listing.seller.fullName,
                  })}
                </p>
              </div>
            </div>

            {dealer.isVerified && (
              <div className="mt-4 rounded-xl border border-[#10B981]/25 bg-[#10B981]/10 px-3.5 py-2.5 text-xs font-medium text-[#065F46] dark:text-[#34D399]">
                {dict.listingDetail.verifiedBanner}
              </div>
            )}

            <p className="mt-4 text-xs text-[#475569] dark:text-[#CBD5E1]">
              {dealer.address}
            </p>

            <Link
              href={`/?dealerSlug=${encodeURIComponent(dealer.slug)}`}
              className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[#2563EB] hover:underline dark:text-[#60A5FA]"
            >
              {dict.listingDetail.browseDealerInventory}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </>
        ) : (
          <div className="flex items-center gap-3.5">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#2563EB]/10 text-[#2563EB] dark:bg-[#2563EB]/20 dark:text-[#60A5FA]">
              <UserIcon className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-display text-base font-bold text-[#0F172A] dark:text-white">
                {listing.seller.fullName}
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                {fmt(dict.listingDetail.privateSeller, { city: listing.city })}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
