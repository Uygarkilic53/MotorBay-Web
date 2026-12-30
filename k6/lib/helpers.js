import http from "k6/http";
import { check } from "k6";

export const API_URL = (__ENV.API_URL || "http://localhost:4000").replace(/\/+$/, "");
export const WEB_URL = (__ENV.WEB_URL || "http://localhost:3000").replace(/\/+$/, "");

export function syntheticIp(vu, iter, seedOffset = 0) {
  const a = 10;
  const b = (Math.floor((vu + seedOffset) / 250) % 250) + 1;
  const c = ((vu + seedOffset) % 250) + 1;
  const d = (iter % 250) + 1;
  return `${a}.${b}.${c}.${d}`;
}

export function vuHeaders(vu, iter, extra = {}, seedOffset = 0) {
  return {
    "Accept-Encoding": "gzip",
    "X-Forwarded-For": syntheticIp(vu, iter, seedOffset),
    ...extra,
  };
}

export function randomItem(list) {
  return list[Math.floor(Math.random() * list.length)];
}

export function fetchSeededDiscoveryData(apiUrl = API_URL) {
  const listingsRes = http.get(`${apiUrl}/api/listings?limit=24&sort=featured`, {
    headers: { "X-Forwarded-For": "10.250.0.1" },
  });
  check(listingsRes, {
    "setup: /api/listings 200": (r) => r.status === 200,
  });

  const brandsRes = http.get(`${apiUrl}/api/catalog/brands`, {
    headers: { "X-Forwarded-For": "10.250.0.2" },
  });
  check(brandsRes, {
    "setup: /api/catalog/brands 200": (r) => r.status === 200,
  });

  let slugs = [];
  let brandIds = [];

  try {
    const listingsJson = listingsRes.json();
    slugs = (listingsJson?.data?.items || []).map((item) => item.slug).filter(Boolean);
  } catch {
    slugs = [];
  }

  try {
    const brandsJson = brandsRes.json();
    brandIds = (brandsJson?.data?.brands || []).map((b) => b.id).filter(Boolean);
  } catch {
    brandIds = [];
  }

  if (slugs.length === 0) {
    throw new Error("No seeded listing slugs found via /api/listings");
  }
  if (brandIds.length === 0) {
    throw new Error("No seeded brand IDs found via /api/catalog/brands");
  }

  return { slugs, brandIds };
}

export function loginAccount(apiUrl, email, password, ip) {
  const res = http.post(
    `${apiUrl}/api/auth/login`,
    JSON.stringify({ email, password }),
    {
      headers: {
        "Content-Type": "application/json",
        "X-Forwarded-For": ip,
      },
      tags: { endpoint: "auth_login" },
    },
  );
  if (res.status !== 200) {
    throw new Error(`Login failed for ${email}: HTTP ${res.status} ${res.body}`);
  }
  const body = res.json();
  const token = body?.data?.tokens?.accessToken;
  if (!token) {
    throw new Error(`Missing accessToken in login response for ${email}`);
  }
  return token;
}
