import { headers } from "next/headers";
import {
  listingFilterSchema,
  type BrandDto,
  type ListingFilterInput,
  type PaginatedListingsResponse,
} from "@repo/shared";
import { MarketplaceHome } from "@/components/marketplace-home";
import { buildListingQueryString, serverFetch } from "@/lib/api";

export const dynamic = "force-dynamic";

interface HomePageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const rawParams = await searchParams;
  const flatParams: Record<string, string> = {};
  for (const [key, value] of Object.entries(rawParams)) {
    if (typeof value === "string") {
      flatParams[key] = value;
    } else if (Array.isArray(value) && typeof value[0] === "string") {
      flatParams[key] = value[0];
    }
  }

  const parsedFilters = listingFilterSchema.safeParse(flatParams);
  const initialFilters: Partial<ListingFilterInput> = parsedFilters.success
    ? parsedFilters.data
    : { sort: "featured", page: 1, limit: 12 };

  let initialBrands: BrandDto[] = [];
  let initialData: PaginatedListingsResponse = {
    items: [],
    pagination: { total: 0, page: 1, limit: 12, totalPages: 1 },
  };

  try {
    const reqHeaders = await headers();
    const forwardedFor =
      reqHeaders.get("x-forwarded-for") ??
      reqHeaders.get("x-real-ip") ??
      undefined;
    const [brandsRes, listingsRes] = await Promise.all([
      serverFetch<{ brands: BrandDto[] }>("/api/catalog/brands", {
        forwardedFor,
      }),
      serverFetch<PaginatedListingsResponse>(
        `/api/listings${buildListingQueryString(initialFilters)}`,
        { forwardedFor },
      ),
    ]);
    initialBrands = brandsRes.brands;
    initialData = listingsRes;
  } catch {
    // Render graceful empty state if API is unreachable during build/startup
  }

  return (
    <MarketplaceHome
      initialBrands={initialBrands}
      initialData={initialData}
      initialFilters={initialFilters}
    />
  );
}
