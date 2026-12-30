import http from "k6/http";
import { check, sleep } from "k6";
import { API_URL, fetchSeededDiscoveryData, vuHeaders } from "./lib/helpers.js";

export const options = {
  vus: 5,
  duration: "20s",
  thresholds: {
    checks: ["rate==1"],
    http_req_failed: ["rate==0"],
    http_req_duration: ["p(95)<250"],
  },
};

export function setup() {
  return fetchSeededDiscoveryData(API_URL);
}

export default function (data) {
  const slug = data.slugs[(__VU + __ITER) % data.slugs.length];
  const headers = vuHeaders(__VU, __ITER, {}, 10);

  const health = http.get(`${API_URL}/api/health`, { headers, tags: { endpoint: "health" } });
  check(health, {
    "health 200": (r) => r.status === 200,
    "health db+redis ok": (r) => {
      try {
        const b = r.json();
        return b.status === "ok" && b.services?.database === "connected" && b.services?.redis === "connected";
      } catch {
        return false;
      }
    },
    "has X-Request-Id": (r) => Boolean(r.headers["X-Request-Id"]),
    "has X-Response-Time": (r) => Boolean(r.headers["X-Response-Time"]),
  });

  const featured = http.get(`${API_URL}/api/listings?sort=featured&page=1&limit=12`, {
    headers,
    tags: { endpoint: "listings_featured" },
  });
  check(featured, { "featured 200": (r) => r.status === 200 });

  const sorted = http.get(`${API_URL}/api/listings?sort=price_asc&page=1&limit=12`, {
    headers,
    tags: { endpoint: "listings_spotlight" },
  });
  check(sorted, {
    "price_asc 200": (r) => r.status === 200,
    "spotlight array present": (r) => {
      try {
        return Array.isArray(r.json()?.data?.spotlight);
      } catch {
        return false;
      }
    },
  });

  const detail = http.get(`${API_URL}/api/listings/${encodeURIComponent(slug)}`, {
    headers,
    tags: { endpoint: "listing_detail" },
  });
  check(detail, { "detail 200": (r) => r.status === 200 });

  const similar = http.get(`${API_URL}/api/listings/${encodeURIComponent(slug)}/similar?limit=4`, {
    headers,
    tags: { endpoint: "similar_listings" },
  });
  check(similar, { "similar 200": (r) => r.status === 200 });

  const dealers = http.get(`${API_URL}/api/dealers`, { headers, tags: { endpoint: "dealers" } });
  check(dealers, { "dealers 200": (r) => r.status === 200 });

  const brands = http.get(`${API_URL}/api/catalog/brands`, { headers, tags: { endpoint: "catalog_brands" } });
  check(brands, { "brands 200": (r) => r.status === 200 });

  const docs = http.get(`${API_URL}/api/docs.json`, { headers, tags: { endpoint: "openapi_docs" } });
  check(docs, {
    "docs 200": (r) => r.status === 200,
    "docs openapi 3.0.3": (r) => r.body.includes('"openapi":"3.0.3"'),
  });

  sleep(0.5);
}
