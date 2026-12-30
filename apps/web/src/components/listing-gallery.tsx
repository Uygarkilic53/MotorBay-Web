"use client";

import { useState } from "react";
import Image from "next/image";
import { BadgeCheck, ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
import type { ListingImageDto } from "@repo/shared";
import { useI18n } from "@/providers/auth-provider";

interface ListingGalleryProps {
  title: string;
  images: ListingImageDto[];
  isFeatured: boolean;
  isVerifiedDealer: boolean;
}

export function ListingGallery({
  title,
  images,
  isFeatured,
  isVerifiedDealer,
}: ListingGalleryProps) {
  const { dict, fmt } = useI18n();
  const [activeIndex, setActiveIndex] = useState(0);

  if (images.length === 0) {
    return (
      <div className="flex aspect-[16/10] w-full items-center justify-center rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] text-sm text-[#64748B] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#94A3B8]">
        {dict.listingDetail.noPhotos}
      </div>
    );
  }

  const activeImage = images[activeIndex] ?? images[0];

  function handlePrev() {
    setActiveIndex((prev) => (prev === 0 ? images.length - 1 : prev - 1));
  }

  function handleNext() {
    setActiveIndex((prev) => (prev === images.length - 1 ? 0 : prev + 1));
  }

  return (
    <div className="space-y-3">
      <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#0F172A] dark:border-[#334155]">
        {activeImage && (
          <Image
            src={activeImage.url}
            alt={fmt(dict.listingDetail.photoAlt, {
              title,
              index: activeIndex + 1,
            })}
            fill
            priority
            sizes="(max-width: 1024px) 100vw, 66vw"
            className="object-cover"
          />
        )}

        <div className="absolute top-4 left-4 flex flex-wrap gap-2">
          {isFeatured && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#F59E0B] px-3 py-1 text-xs font-bold text-slate-950 shadow">
              <Sparkles className="h-3.5 w-3.5" />
              {dict.listingDetail.featuredListing}
            </span>
          )}
          {isVerifiedDealer && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#10B981] px-3 py-1 text-xs font-semibold text-white shadow">
              <BadgeCheck className="h-3.5 w-3.5" />
              {dict.listingDetail.verifiedDealer}
            </span>
          )}
        </div>

        {images.length > 1 && (
          <>
            <button
              type="button"
              aria-label={dict.listingDetail.prevPhoto}
              onClick={handlePrev}
              className="absolute top-1/2 left-3 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-slate-950/60 text-white backdrop-blur-xs transition hover:bg-slate-950/80"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              aria-label={dict.listingDetail.nextPhoto}
              onClick={handleNext}
              className="absolute top-1/2 right-3 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-slate-950/60 text-white backdrop-blur-xs transition hover:bg-slate-950/80"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
            <span className="absolute right-4 bottom-4 rounded-full bg-slate-950/70 px-3 py-1 text-xs font-medium text-white">
              {activeIndex + 1} / {images.length}
            </span>
          </>
        )}
      </div>

      {images.length > 1 && (
        <div className="grid grid-cols-5 gap-2.5 sm:grid-cols-6">
          {images.map((img, index) => (
            <button
              key={img.id}
              type="button"
              onClick={() => setActiveIndex(index)}
              className={`relative aspect-[16/10] overflow-hidden rounded-xl border-2 transition ${
                index === activeIndex
                  ? "border-[#2563EB] ring-2 ring-[#2563EB]/25"
                  : "border-transparent opacity-75 hover:opacity-100"
              }`}
            >
              <Image
                src={img.url}
                alt={fmt(dict.listingDetail.thumbnailAlt, {
                  title,
                  index: index + 1,
                })}
                fill
                sizes="150px"
                className="object-cover"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
