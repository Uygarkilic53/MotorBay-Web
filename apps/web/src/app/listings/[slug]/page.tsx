import { cache } from "react";
import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { forbidden, notFound, unauthorized } from "next/navigation";
import type { ListingDto } from "@repo/shared";
import { ListingDetailView } from "@/components/listing-detail-view";
import { ListingSellerSuspendedView } from "@/components/localized-status-views";
import { ApiClientError, serverFetch } from "@/lib/api";
import { formatMileage, formatPrice, FUEL_TYPE_LABELS } from "@/lib/format";

export const dynamic = "force-dynamic";

interface ListingDetailPageProps {
  params: Promise<{ slug: string }>;
}

type ListingFetchResult =
  | { ok: true; listing: ListingDto }
  | { ok: false; status: number | null; code: string | null; error: unknown };

const fetchListingResult = cache(
  async (slug: string): Promise<ListingFetchResult> => {
    try {
      const [cookieStore, reqHeaders] = await Promise.all([
        cookies(),
        headers(),
      ]);
      const cookieHeader = cookieStore.toString() || undefined;
      const forwardedFor =
        reqHeaders.get("x-forwarded-for") ??
        reqHeaders.get("x-real-ip") ??
        undefined;

      const res = await serverFetch<{ listing: ListingDto }>(
        `/api/listings/${encodeURIComponent(slug)}`,
        { cookieHeader, forwardedFor },
      );
      return { ok: true, listing: res.listing };
    } catch (error) {
      const status = error instanceof ApiClientError ? error.status : null;
      const code = error instanceof ApiClientError ? error.code : null;
      return { ok: false, status, code, error };
    }
  },
);

export async function generateMetadata({
  params,
}: ListingDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  const result = await fetchListingResult(slug);

  if (!result.ok) {
    if (result.code === "SELLER_SUSPENDED" || result.status === 410) {
      return {
        title: "Advert Unavailable — Seller Suspended",
        robots: { index: false, follow: false },
      };
    }
    return {
      title: result.status === 404 ? "Vehicle Not Found" : "Vehicle Listing",
    };
  }

  const { listing } = result;

  const priceText = formatPrice(listing.price, listing.currency);
  const coverImage =
    listing.images.find((img) => img.isCover) ?? listing.images[0];
  const ogTitle = `${listing.title} — ${priceText}`;
  const ogDescription = `${listing.year} · ${formatMileage(listing.mileage)} · ${FUEL_TYPE_LABELS[listing.fuelType]} · ${listing.city}, ${listing.district}`;

  return {
    title: listing.title,
    description: ogDescription,
    openGraph: {
      title: ogTitle,
      description: ogDescription,
      type: "website",
      images: coverImage ? [{ url: coverImage.url, alt: listing.title }] : [],
    },
  };
}

export default async function ListingDetailPage({
  params,
}: ListingDetailPageProps) {
  const { slug } = await params;
  const result = await fetchListingResult(slug);

  if (!result.ok) {
    if (result.code === "SELLER_SUSPENDED" || result.status === 410) {
      return <ListingSellerSuspendedView />;
    }
    if (result.status === 404) {
      notFound();
    }
    if (result.status === 403) {
      forbidden();
    }
    if (result.status === 401) {
      unauthorized();
    }
    throw result.error;
  }

  let similarListings: ListingDto[] = [];
  if (result.listing.status === "PUBLISHED") {
    try {
      const reqHeaders = await headers();
      const forwardedFor =
        reqHeaders.get("x-forwarded-for") ??
        reqHeaders.get("x-real-ip") ??
        undefined;
      const similarRes = await serverFetch<{ items: ListingDto[] }>(
        `/api/listings/${encodeURIComponent(slug)}/similar?limit=4`,
        { forwardedFor },
      );
      similarListings = similarRes.items;
    } catch {
      similarListings = [];
    }
  }

  return (
    <ListingDetailView
      listing={result.listing}
      similarListings={similarListings}
    />
  );
}
