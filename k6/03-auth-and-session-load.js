import http from "k6/http";
import { check, sleep } from "k6";
import { Trend } from "k6/metrics";
import { API_URL, loginAccount, vuHeaders } from "./lib/helpers.js";

const authMeCachedMs = new Trend("auth_me_cached_ms", true);
const myListingsMs = new Trend("my_listings_ms", true);
const unreadCountMs = new Trend("unread_count_ms", true);
const authLoginScryptMs = new Trend("auth_login_scrypt_ms", true);

const DEMO_ACCOUNTS = [
  { email: "ahmet.yilmaz@example.com", password: "User123!" },
  { email: "zeynep.kaya@example.com", password: "User123!" },
  { email: "dealer.istanbul@motorbay.com.tr", password: "Dealer123!" },
  { email: "dealer.ankara@motorbay.com.tr", password: "Dealer123!" },
];

export const options = {
  scenarios: {
    authenticated_sessions: {
      executor: "ramping-vus",
      exec: "sessionTraffic",
      startVUs: 10,
      stages: [
        { duration: "10s", target: 40 },
        { duration: "10s", target: 80 },
        { duration: "30s", target: 80 },
        { duration: "10s", target: 0 },
      ],
    },
    concurrent_logins: {
      executor: "ramping-vus",
      exec: "loginTraffic",
      startVUs: 2,
      stages: [
        { duration: "10s", target: 10 },
        { duration: "10s", target: 20 },
        { duration: "30s", target: 20 },
        { duration: "10s", target: 0 },
      ],
    },
  },
  thresholds: {
    checks: ["rate==1"],
    http_req_failed: ["rate<0.01"],
    auth_me_cached_ms: ["p(95)<250"],
    unread_count_ms: ["p(95)<200"],
    my_listings_ms: ["p(95)<400"],
    auth_login_scrypt_ms: ["p(95)<1500"],
  },
};

export function setup() {
  const sessions = DEMO_ACCOUNTS.map((acct, idx) => ({
    ...acct,
    token: loginAccount(API_URL, acct.email, acct.password, `10.251.0.${idx + 1}`),
  }));
  return { sessions };
}

export function sessionTraffic(data) {
  const session = data.sessions[__VU % data.sessions.length];
  const headers = vuHeaders(
    __VU,
    __ITER,
    { Authorization: `Bearer ${session.token}` },
    50,
  );

  const meRes = http.get(`${API_URL}/api/auth/me`, {
    headers,
    tags: { endpoint: "auth_me" },
  });
  authMeCachedMs.add(meRes.timings.duration);
  check(meRes, { "auth/me 200": (r) => r.status === 200 });

  const myRes = http.get(`${API_URL}/api/listings/my/all`, {
    headers,
    tags: { endpoint: "my_listings" },
  });
  myListingsMs.add(myRes.timings.duration);
  check(myRes, { "listings/my/all 200": (r) => r.status === 200 });

  const notifRes = http.get(`${API_URL}/api/notifications/unread-count`, {
    headers,
    tags: { endpoint: "unread_count" },
  });
  unreadCountMs.add(notifRes.timings.duration);
  check(notifRes, { "unread-count 200": (r) => r.status === 200 });

  sleep(0.3 + Math.random() * 0.3);
}

export function loginTraffic(data) {
  const acct = data.sessions[(__VU + __ITER) % data.sessions.length];
  const headers = vuHeaders(
    __VU,
    __ITER,
    { "Content-Type": "application/json" },
    150,
  );

  const res = http.post(
    `${API_URL}/api/auth/login`,
    JSON.stringify({ email: acct.email, password: acct.password }),
    { headers, tags: { endpoint: "auth_login_scrypt" } },
  );
  authLoginScryptMs.add(res.timings.duration);
  check(res, { "login 200": (r) => r.status === 200 });

  sleep(0.5 + Math.random() * 0.5);
}
