import http from "k6/http";
import { check, sleep } from "k6";
import {
  API_URL,
  fetchSeededDiscoveryData,
  randomItem,
  vuHeaders,
} from "./lib/helpers.js";

export const options = {
  stages: [
    { duration: "10s", target: 10 },
    { duration: "5s", target: 150 },
    { duration: "20s", target: 150 },
    { duration: "5s", target: 10 },
    { duration: "15s", target: 10 },
  ],
  thresholds: {
    checks: ["rate==1"],
    http_req_failed: ["rate<0.02"],
    http_req_duration: ["p(95)<1000"],
  },
};

export function setup() {
  return fetchSeededDiscoveryData(API_URL);
}

export default function (data) {
  const headers = vuHeaders(__VU, __ITER, {}, 200);
  const roll = Math.random();

  if (roll < 0.45) {
    const res = http.get(`${API_URL}/api/listings?sort=featured&page=1&limit=12`, {
      headers,
      tags: { endpoint: "spike_listings" },
    });
    check(res, { "spike listings 200": (r) => r.status === 200 });
  } else if (roll < 0.70) {
    const slug = randomItem(data.slugs);
    const res = http.get(`${API_URL}/api/listings/${encodeURIComponent(slug)}`, {
      headers,
      tags: { endpoint: "spike_detail" },
    });
    check(res, { "spike detail 200": (r) => r.status === 200 });
  } else if (roll < 0.85) {
    const res = http.get(`${API_URL}/api/catalog/brands`, {
      headers,
      tags: { endpoint: "spike_catalog" },
    });
    check(res, { "spike brands 200": (r) => r.status === 200 });
  } else {
    const res = http.get(`${API_URL}/api/dealers`, {
      headers,
      tags: { endpoint: "spike_dealers" },
    });
    check(res, { "spike dealers 200": (r) => r.status === 200 });
  }

  sleep(0.2 + Math.random() * 0.25);
}
