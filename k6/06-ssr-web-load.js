import http from "k6/http";
import { check, sleep } from "k6";
import { Trend } from "k6/metrics";
import {
  API_URL,
  WEB_URL,
  fetchSeededDiscoveryData,
  randomItem,
  vuHeaders,
} from "./lib/helpers.js";

const ssrHomeMs = new Trend("ssr_home_ms", true);
const ssrSpotlightMs = new Trend("ssr_spotlight_ms", true);
const ssrDealershipsMs = new Trend("ssr_dealerships_ms", true);
const ssrDetailMs = new Trend("ssr_detail_ms", true);

export const options = {
  stages: [
    { duration: "10s", target: 25 },
    { duration: "10s", target: 50 },
    { duration: "20s", target: 50 },
    { duration: "10s", target: 0 },
  ],
  thresholds: {
    checks: ["rate==1"],
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<1500"],
  },
};

export function setup() {
  return fetchSeededDiscoveryData(API_URL);
}

export default function (data) {
  const headers = vuHeaders(__VU, __ITER, { Accept: "text/html" }, 240);
  const roll = Math.random();

  if (roll < 0.35) {
    const res = http.get(`${WEB_URL}/`, { headers, tags: { endpoint: "ssr_home" } });
    ssrHomeMs.add(res.timings.duration);
    check(res, {
      "SSR / 200 with listings": (r) =>
        r.status === 200 && r.body.includes("/listings/"),
    });
  } else if (roll < 0.60) {
    const res = http.get(`${WEB_URL}/?sort=price_asc`, {
      headers,
      tags: { endpoint: "ssr_spotlight" },
    });
    ssrSpotlightMs.add(res.timings.duration);
    check(res, {
      "SSR /?sort=price_asc 200 with listings": (r) =>
        r.status === 200 && r.body.includes("/listings/"),
    });
  } else if (roll < 0.80) {
    const res = http.get(`${WEB_URL}/dealerships`, {
      headers,
      tags: { endpoint: "ssr_dealerships" },
    });
    ssrDealershipsMs.add(res.timings.duration);
    check(res, {
      "SSR /dealerships 200 with verified dealers": (r) =>
        r.status === 200 && r.body.includes("Bosphorus Auto Gallery"),
    });
  } else {
    const slug = randomItem(data.slugs);
    const res = http.get(`${WEB_URL}/listings/${encodeURIComponent(slug)}`, {
      headers,
      tags: { endpoint: "ssr_detail" },
    });
    ssrDetailMs.add(res.timings.duration);
    check(res, {
      "SSR /listings/:slug 200 with vehicle specs": (r) =>
        r.status === 200 &&
        (r.body.includes("Key Specifications") ||
          r.body.includes("Temel Özellikler")),
    });
  }

  sleep(0.3 + Math.random() * 0.4);
}
