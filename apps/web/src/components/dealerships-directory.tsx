"use client";

import Image from "next/image";
import Link from "next/link";
import type { PublicDealerDto } from "@repo/shared";
import { ArrowRight, BadgeCheck, Building2, MapPin, Phone } from "lucide-react";
import { DealershipsHeaderAction } from "@/components/dealerships-header-action";
import { useI18n } from "@/providers/auth-provider";

interface DealershipsDirectoryProps {
  dealers: PublicDealerDto[];
  loadError: boolean;
}

export function DealershipsDirectory({
  dealers,
  loadError,
}: DealershipsDirectoryProps) {
  const { dict, fmt } = useI18n();

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA]">
            {dict.dealerships.eyebrow}
          </p>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-[#0F172A] dark:text-white">
            {dict.dealerships.title}
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[#64748B] dark:text-[#94A3B8]">
            {dict.dealerships.subtitle}
          </p>
        </div>

        <DealershipsHeaderAction />
      </div>

      {loadError ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-10 text-center dark:border-[#334155] dark:bg-[#1E293B]">
          <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">
            {dict.dealerships.loadError}
          </p>
        </div>
      ) : dealers.length === 0 ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-10 text-center dark:border-[#334155] dark:bg-[#1E293B]">
          <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">
            {dict.dealerships.empty}
          </p>
        </div>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {dealers.map((dealer) => (
            <div
              key={dealer.id}
              className="flex flex-col rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 shadow-xs transition hover:-translate-y-0.5 hover:shadow-md dark:border-[#334155] dark:bg-[#1E293B]"
            >
              <div className="flex items-start gap-4">
                <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] dark:border-[#334155] dark:bg-[#0B1120]">
                  {dealer.logoUrl ? (
                    <Image
                      src={dealer.logoUrl}
                      alt={dealer.companyName}
                      fill
                      sizes="56px"
                      className="object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-[#64748B]">
                      <Building2 className="h-6 w-6" />
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="truncate font-display text-lg font-bold text-[#0F172A] dark:text-white">
                      {dealer.companyName}
                    </h2>
                    {dealer.isVerified && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#10B981]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#059669] dark:bg-[#10B981]/20 dark:text-[#34D399]">
                        <BadgeCheck className="h-3.5 w-3.5" />
                        {dict.dealerships.verified}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 inline-flex items-center gap-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
                    <MapPin className="h-3.5 w-3.5" />
                    {dealer.city}, {dealer.district}
                  </p>
                </div>
              </div>

              <p className="mt-4 line-clamp-2 text-xs text-[#475569] dark:text-[#CBD5E1]">
                {dealer.address}
              </p>

              {dealer.phone && (
                <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-[#64748B] dark:text-[#94A3B8]">
                  <Phone className="h-3.5 w-3.5" />
                  {dealer.phone}
                </p>
              )}

              <div className="mt-auto flex items-center justify-between border-t border-[#E2E8F0] pt-4 dark:border-[#334155]">
                <span className="text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                  {fmt(
                    dealer.listingsCount === 1
                      ? dict.dealerships.activeVehicleOne
                      : dict.dealerships.activeVehicleMany,
                    { count: dealer.listingsCount },
                  )}
                </span>
                <Link
                  href={`/?dealerSlug=${encodeURIComponent(dealer.slug)}`}
                  className="inline-flex items-center gap-1 text-sm font-semibold text-[#2563EB] transition hover:gap-1.5 dark:text-[#60A5FA]"
                >
                  {dict.dealerships.viewInventory}
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
