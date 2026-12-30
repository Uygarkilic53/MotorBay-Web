import http from "k6/http";
import { check, sleep } from "k6";
import { Trend } from "k6/metrics";
import {
  API_URL,
  fetchSeededDiscoveryData,
  randomItem,
  vuHeaders,
} from "./lib/helpers.js";

const listingsFeaturedMs = new Trend("listings_featured_ms", true);
const listingsSpotlightMs = new Trend("listings_spotlight_ms", true);
const listingDetailMs = new Trend("listing_detail_ms", true);
const similarListingsMs = new Trend("similar_listings_ms", true);
const catalogMs = new Trend("catalog_ms", true);
const dealersMs = new Trend("dealers_ms", true);

export const options = {
  stages: [
    { duration: "15s", target: 50 },
    { duration: "15s", target: 100 },
    { duration: "30s", target: 100 },
    { duration: "15s", target: 0 },
  ],
  thresholds: {
    checks: ["rate==1"],
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<500", "p(99)<1000"],
    listings_featured_ms: ["p(95)<450"],
    dealers_ms: ["p(95)<200"],
  },
};

export function setup() {
  return fetchSeededDiscoveryData(API_URL);
}

export default function (data) {
  const headers = vuHeaders(__VU, __ITER, {}, 20);
  const roll = Math.random();

  if (roll < 0.35) {
    // 35%: Featured rotation browse
    const res = http.get(`${API_URL}/api/listings?sort=featured&page=1&limit=12`, {
      headers,
      tags: { endpoint: "listings_featured" },
    });
    listingsFeaturedMs.add(res.timings.duration);
    check(res, { "featured 200": (r) => r.status === 200 });
  } else if (roll < 0.55) {
    // 20%: Strict price sort + filter-aware Sponsored Spotlight
    const brandId = randomItem(data.brandIds);
    const res = http.get(
      `${API_URL}/api/listings?sort=price_asc&page=1&limit=12&brandId=${brandId}`,
      {
        headers,
        tags: { endpoint: "listings_spotlight" },
      },
    );
    listingsSpotlightMs.add(res.timings.duration);
    check(res, { "spotlight sort 200": (r) => r.status === 200 });
  } else if (roll < 0.75) {
    // 20%: Listing detail + featured/similar vehicles
    const slug = randomItem(data.slugs);
    const detail = http.get(`${API_URL}/api/listings/${encodeURIComponent(slug)}`, {
      headers,
      tags: { endpoint: "listing_detail" },
    });
    listingDetailMs.add(detail.timings.duration);
    check(detail, { "detail 200": (r) => r.status === 200 });

    const similar = http.get(
      `${API_URL}/api/listings/${encodeURIComponent(slug)}/similar?limit=4`,
      {
        headers,
        tags: { endpoint: "similar_listings" },
      },
    );
    similarListingsMs.add(similar.timings.duration);
    check(similar, { "similar 200": (r) => r.status === 200 });
  } else if (roll < 0.90) {
    // 15%: Redis-cached brand & model catalog
    const brandId = randomItem(data.brandIds);
    const brands = http.get(`${API_URL}/api/catalog/brands`, {
      headers,
      tags: { endpoint: "catalog_brands" },
    });
    catalogMs.add(brands.timings.duration);
    check(brands, { "brands 200": (r) => r.status === 200 });

    const models = http.get(`${API_URL}/api/catalog/brands/${brandId}/models`, {
      headers,
      tags: { endpoint: "catalog_models" },
    });
    catalogMs.add(models.timings.duration);
    check(models, { "models 200": (r) => r.status === 200 });
  } else {
    // 10%: Redis micro-cached dealership directory
    const res = http.get(`${API_URL}/api/dealers`, {
      headers,
      tags: { endpoint: "dealers" },
    });
    dealersMs.add(res.timings.duration);
    check(res, { "dealers 200": (r) => r.status === 200 });
  }

  sleep(0.25 + Math.random() * 0.35);
}
