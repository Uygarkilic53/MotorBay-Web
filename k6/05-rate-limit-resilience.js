import http from "k6/http";
import { check, sleep } from "k6";
import { Counter } from "k6/metrics";
import { API_URL } from "./lib/helpers.js";

// Dedicated RFC 5737 TEST-NET-2 IP so localhost (127.0.0.1) is never blocked
const ABUSE_IP = "198.51.100.77";
const LOGIN_ABUSE_IP = "198.51.100.88";

const global429Count = new Counter("global_429_count");
const login429Count = new Counter("login_429_count");
const health200Count = new Counter("health_200_count");
const rateLimitHeadersPresent = new Counter("rate_limit_headers_present");

http.setResponseCallback(http.expectedStatuses(200, 401, 429));

export const options = {
  scenarios: {
    global_api_burst: {
      executor: "constant-vus",
      exec: "burstListings",
      vus: 15,
      duration: "15s",
    },
    login_bruteforce_burst: {
      executor: "constant-vus",
      exec: "burstBadLogin",
      vus: 3,
      duration: "15s",
    },
    health_probe_stays_alive: {
      executor: "constant-vus",
      exec: "probeHealth",
      vus: 2,
      duration: "15s",
    },
  },
  thresholds: {
    checks: ["rate==1"],
    http_req_failed: ["rate==0"],
    global_429_count: ["count>50"],
    login_429_count: ["count>5"],
    health_200_count: ["count>20"],
    rate_limit_headers_present: ["count>50"],
  },
};

export function burstListings() {
  const res = http.get(`${API_URL}/api/listings?limit=12`, {
    headers: { "X-Forwarded-For": ABUSE_IP },
    tags: { endpoint: "ratelimit_listings" },
  });

  if (res.status === 429) {
    global429Count.add(1);
    const hasHeaders =
      Boolean(res.headers["Retry-After"]) &&
      Boolean(res.headers["Ratelimit-Limit"] || res.headers["RateLimit-Limit"]) &&
      Boolean(res.headers["Ratelimit-Remaining"] || res.headers["RateLimit-Remaining"]) &&
      Boolean(res.headers["Ratelimit-Reset"] || res.headers["RateLimit-Reset"]);
    if (hasHeaders) {
      rateLimitHeadersPresent.add(1);
    }
    check(res, {
      "429 has RATE_LIMIT_EXCEEDED": (r) => r.body.includes("RATE_LIMIT_EXCEEDED"),
      "429 has Retry-After & RateLimit headers": () => hasHeaders,
    });
  } else {
    check(res, { "allowed request 200": (r) => r.status === 200 });
  }

  sleep(0.15);
}

export function burstBadLogin() {
  const res = http.post(
    `${API_URL}/api/auth/login`,
    JSON.stringify({ email: "ahmet.yilmaz@example.com", password: "WrongPassword!" }),
    {
      headers: {
        "Content-Type": "application/json",
        "X-Forwarded-For": LOGIN_ABUSE_IP,
      },
      tags: { endpoint: "ratelimit_login" },
    },
  );

  if (res.status === 429) {
    login429Count.add(1);
    check(res, {
      "login 429 enforced": (r) => r.status === 429 && r.body.includes("RATE_LIMIT_EXCEEDED"),
    });
  } else {
    check(res, { "bad login 401": (r) => r.status === 401 });
  }

  sleep(0.25);
}

export function probeHealth() {
  const res = http.get(`${API_URL}/api/health`, {
    headers: { "X-Forwarded-For": ABUSE_IP },
    tags: { endpoint: "ratelimit_health" },
  });
  if (res.status === 200) {
    health200Count.add(1);
  }
  check(res, { "health exempt from rate limit (200)": (r) => r.status === 200 });
  sleep(0.5);
}
