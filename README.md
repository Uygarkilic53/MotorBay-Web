# MotorBay

**Full-Stack Automotive Marketplace & Dealership Platform** built as a TypeScript monorepo with Next.js 15 (App Router), Express, PostgreSQL 16 (`pgvector`), Redis 7, Stripe, Cloudinary, and a grounded AI Concierge powered by Gemini / Ollama.

![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-15-000000?logo=next.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-4-000000?logo=express&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL_16-pgvector-4169E1?logo=postgresql&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-7-DC382D?logo=redis&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-6-2D3748?logo=prisma&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)
![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)

---

## Visual Showcase

### 1. Marketplace Discovery, Filters & Featured Boost Engine
![Marketplace Discovery, Filters and Featured Listings](images/image1.gif)

### 2. Seller Dashboard & Grounded AI Concierge (Hybrid SQL + `pgvector`)
![MotorBay AI Concierge Semantic Search](images/image2.gif)

### 3. Individual Pro Subscription, Billing & Listing Management
![Individual Pro Billing and Seller Listings](images/image3.gif)

### 4. Verified Dealership Hub & Showroom Inventory
![Verified Dealership Showroom Management](images/image4.gif)

### 5. Real-Time SSE Notifications & Live Split-Screen Moderation
![Real-Time SSE Notifications and Moderation](images/image5.gif)

### 6. Admin Console Overview, Audit Trail & Stripe Payments Ledger
![Admin Console Overview and Stripe Payments Ledger](images/image6.gif)

---

## System Architecture

```mermaid
flowchart LR
    Browser["Browser (EN/TR, Light/Dark)"] --> Web["Next.js 15 App Router (SSR + Client)"]
    Web --> API["Express 4 REST API (OpenAPI 3.0.3)"]
    API --> PG["PostgreSQL 16 + pgvector (HNSW)"]
    API --> Redis["Redis 7 (Cache, Pub/Sub SSE, Lua Rate Limit)"]
    API --> AI["Gemini / Ollama (Tool Calling + 768-d Embeddings)"]
    API --> Stripe["Stripe (Checkout, Subscriptions, Refunds)"]
    API --> Cloud["Cloudinary (Vehicle & Dealer Media)"]
    API --> Cat["CarAPI / NHTSA (External Vehicle Catalog)"]
```

### Monorepo Layout

| Workspace | Package | Responsibility |
| --- | --- | --- |
| `apps/web` | `@repo/web` | Next.js 15 App Router UI, SSR listing pages, interactive SVG damage inspector, admin panel, AI chat drawer, EN/TR i18n |
| `apps/api` | `@repo/api` | Express + TypeScript REST API, Prisma ORM, Redis caching/PubSub/rate limiting, Stripe webhooks, background schedulers, Swagger UI |
| `packages/shared` | `@repo/shared` | Single source of truth for Zod validation schemas, enums, constants, DTO types, and car body-part helpers |
| `e2e` | — | Playwright end-to-end tests covering smoke flows, admin/notifications, damage/boost, i18n, and AI chat |

---

## Core Engineering Highlights

### 1. MotorBay Boost Engine (Featured Adverts Algorithm)
Paying to boost a listing (`499 TRY / 7 days`) previously only set a boolean flag and sorted by `createdAt`, which buried older boosted cars and disappeared entirely on non-featured sorts. The redesigned engine delivers genuine value across every discovery surface:

- **Composite Ranking Score (`sort=featured`):**

  $$
  \text{BoostScore} = 0.55 \cdot \text{TimeBucketRotation} + 0.25 \cdot \text{BoostFreshness} + 0.20 \cdot \text{ListingQuality}
  $$

  - **Time-Bucket Rotation (`0.55`):** Deterministic SHA-256 hash of `listingId:timeBucket` using **15-minute buckets** so every paying seller rotates fairly through Page-1 slots while keeping pagination (`page=1` → `page=2`) deterministic.
  - **Boost Freshness (`0.25`):** Linear remaining-duration fraction of the 7-day boost window, giving newly boosted listings a launch lift.
  - **Listing Quality (`0.20`):** Rewards photo count (up to 6), verified dealership status, transparent Tramer/body-panel reports, detailed descriptions, and feature richness.
- **Filter-Aware Sponsored Spotlight:** On `price_asc`, `price_desc`, and `newest` sorts (`page=1`), `items` remain **strictly sorted** while `spotlight` returns up to 3 rotated featured listings matching the buyer's exact active filters.
- **Detail-Page Cross-Promotion (`GET /api/listings/:slug/similar`):** Matches vehicles by model, brand, body type, fuel type, city, and `±35%` price band, giving actively featured vehicles a discovery lift on high-intent pages.
- **Relevance-Guarded AI Boost:** In `pgvector` semantic search, featured listings receive a bounded cosine distance bonus (`-0.035`) only when already within the similarity threshold (`<= 0.55`), ensuring promoted matches never override relevance or hard constraints.

### 2. Hybrid SQL + `pgvector` AI Concierge
- Tool-calling assistant (`POST /api/ai/chat`) grounded strictly in live PostgreSQL inventory, dealership verification records, and the user's own account summary.
- Uses **Prisma hard filters** (price, year, mileage, fuel, transmission, body type, city, Tramer/accident-free, features) followed by **`pgvector` HNSW cosine similarity ranking** (`768`-dimension embeddings).
- Protected by **plan-tiered Redis Lua rate limits** (`FREE`: 4/min & 20/day, `PRO`: 8/min & 75/day, `ADMIN`: 15/min & 150/day) plus a **global daily request/token budget circuit breaker**.

### 3. Interactive 13-Panel Paint & Damage Report (Tramer)
- Body-type-aware interactive SVG inspection map (`SEDAN`, `HATCHBACK`, `SUV`, `COUPE`, `STATION_WAGON`, `PICKUP`) tracking panel conditions (`ORIGINAL`, `PAINTED`, `LOCALLY_PAINTED`, `REPLACED`, `FIXED`, `DAMAGED`), technician notes, and Tramer record totals.

### 4. Real-Time Notifications via Redis Pub/Sub & SSE
- Multi-instance-safe notification delivery using Server-Sent Events (`GET /api/notifications/stream`) backed by Redis Pub/Sub, covering listing approvals/rejections/expirations, boosts, refunds, subscriptions, and dealership verification.
- Response compression explicitly bypasses SSE streams so events flush immediately.

### 5. Pre-`k6` Performance & Security Hardening
- **Non-Blocking Async `scrypt` Auth:** Uses `promisify(crypto.scrypt)` to offload password hashing/verification to libuv's native C++ threadpool instead of blocking the Node.js event loop (while preserving legacy `bcrypt` verification compatibility).
- **Redis Micro-Caching:** Short-TTL (`45s`) caches on `requireAuth` active-user lookups (`auth:user:<id>`) and the public dealership directory (`dealers:public:v1`), with explicit invalidation on admin/dealer/listing mutations and fail-open behavior if Redis is unavailable.
- **Response Compression & Observability:** Gzip/deflate compression (SSE-safe) plus `X-Request-Id` and `X-Response-Time` headers on every response.
- **Session Security:** Dual HttpOnly cookie / Bearer JWT access tokens with Redis-backed refresh token rotation and revocation, global Helmet headers, strict Zod validation, and explicit DTO serialization.

### 6. Payments, Subscriptions & Moderation
- Stripe Checkout for publishing fees (`200 TRY`), 7-day Featured Boosts (`499 TRY`), Individual Pro (`399 TRY/mo`), and Dealer Pro (`1,499 TRY/mo`), with raw-body webhook signature verification and automated refunds on cancelled/rejected pending submissions.
- Role-based Admin Console (`/admin`) with audit logs (`AdminAuditLog`), bulk listing moderation, dealership verification/rejection workflows, external vehicle catalog sync (`CarAPI` / `NHTSA`), user suspension and role assignment (`INDIVIDUAL` / `DEALER` / `ADMIN`), and payment history.
- Full **English & Turkish (EN/TR)** internationalization with persisted user theme (`LIGHT`/`DARK`) and language preferences.

---

## Quickstart (1-Command Docker Demo)

```bash
git clone https://github.com/Uygarkilic53/MotorBay-Web.git
cd MotorBay-Web
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
docker compose up --build
```

`docker-compose.yml` starts PostgreSQL 16 (`pgvector`), Redis 7, the Express API (with `SEED_ON_START=true` by default to apply migrations and load demo data automatically), and the Next.js 15 web app:

- **Web App:** http://localhost:3000
- **API Health:** http://localhost:4000/api/health
- **Swagger UI:** http://localhost:4000/api/docs
- **OpenAPI JSON:** http://localhost:4000/api/docs.json

> **Live-reloading Docker development mode:** While actively editing code, run `npm run docker:dev` (`docker-compose.dev.yml`) to enable hot reload via `tsx watch` (`@repo/api`), `next dev` (`@repo/web`), and `tsc --watch` (`@repo/shared`) with polling enabled for Windows/macOS bind mounts. Use `npm run docker:dev:down` to stop. Keep `docker compose up --build` (production `runner` target) for portfolio demos and `k6` load testing.

> **Optional integrations:** Core browsing, auth, listing CRUD, featured ranking, admin moderation, and real-time notifications run locally with zero external API keys. Configure `GEMINI_API_KEY`, `CLOUDINARY_URL`, `STRIPE_*`, or `CARAPI_*` in `apps/api/.env` to enable AI chat/embeddings, live media uploads, Stripe checkout, or CarAPI sync. Set `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` in `apps/api/.env` if you want custom seeded admin credentials.

### Seeded Demo Accounts

| Role | Email | Password | Notes |
| --- | --- | --- | --- |
| `ADMIN` | `admin@motorbay.com.tr` | `Admin123!` | Full moderation, dealers, catalog, users, payments & audit logs |
| `DEALER` (Verified · Pro) | `dealer.istanbul@motorbay.com.tr` | `Dealer123!` | Bosphorus Auto Gallery (İstanbul) — Dealer Pro active |
| `DEALER` (Verified · Pro) | `dealer.ankara@motorbay.com.tr` | `Dealer123!` | Anatolia Motors (Ankara) — Dealer Pro active |
| `DEALER` (Verified · Free) | `dealer.izmir@motorbay.com.tr` | `Dealer123!` | Aegean Premium Auto (İzmir) — includes expired listing renewal example |
| `DEALER` (Pending) | `dealer.bursa@motorbay.com.tr` | `Dealer123!` | Marmara Oto Galeri (Bursa) — awaiting admin verification |
| `DEALER` (Rejected) | `dealer.antalya@motorbay.com.tr` | `Dealer123!` | Riviera Auto Trade (Antalya) — rejected verification feedback flow |
| `INDIVIDUAL` (Pro) | `mert.aydin@example.com` | `User123!` | Individual Pro active — fee-free slots & higher AI rate limits |
| `INDIVIDUAL` (Free) | `ahmet.yilmaz@example.com` | `User123!` | Standard private seller account (published, pending & draft adverts) |
| `INDIVIDUAL` (Free) | `zeynep.kaya@example.com` | `User123!` | Standard private seller account (AI Concierge & refund history example) |

---

## Local Development Setup

**Prerequisites:** Node.js `>= 20`, npm `>= 10`, Docker Desktop (for Postgres & Redis).

```bash
# 1. Install workspace dependencies
npm install

# 2. Start PostgreSQL (pgvector) and Redis
npm run up:infra

# 3. Configure isolated environment variables
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env

# 4. Build shared contracts, generate Prisma client, apply migrations, and seed demo data
npm run build:shared
npm run db:generate --workspace=@repo/api
npm run db:migrate:deploy --workspace=@repo/api
npm run db:seed --workspace=@repo/api

# 5. Run API and Web in separate terminals
npm run dev:api
npm run dev:web
```

### Verification Commands

```bash
npm run typecheck                  # Typecheck @repo/shared, @repo/api, and @repo/web
npm run build                      # Build all workspaces
npm run build:seed --workspace=@repo/api   # Compile production seed script
npm run test:e2e                   # Run Playwright E2E suite
docker compose config --quiet      # Validate Compose configuration
```

---

## API Documentation & Testing

- Interactive **Swagger UI** is available at `GET /api/docs` (raw OpenAPI 3.0.3 schema at `GET /api/docs.json`).
- **Playwright E2E tests** live under `e2e/` (`smoke`, `admin-and-notifications`, `damage-and-boost`, `language-preference`, `pre-ai-hardening`, `ai-chatbot`).

### `k6` Load Testing Benchmarks

All benchmarks were executed with **Grafana `k6 v2.3.0`** against the **production Docker Compose stack** (`docker compose up -d --build`, `target: runner`, `14` published listings — 10 from `seed.ts` plus 4 local test records — PostgreSQL 16 + `pgvector`, Redis 7) on a single laptop host:

- **Host Machine:** Intel Core i5-9300H (4C/8T @ 2.40 GHz), 15.8 GB RAM
- **Docker Engine VM:** v29.9.2, 8 vCPUs, 7.68 GiB RAM
- **Total Volume:** **46,782 HTTP requests** and **48,554 checks** across 6 scenarios — **0 unexpected errors**, **100.00% check pass rate**

#### Summary Results

| Scenario | Script | VUs | Duration | Requests | RPS | `p50` | `p90` | `p95` | `max` | Error Rate | Result |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **API Smoke Test** | `k6/01-smoke.js` | 5 | 20s | 1,122 | 55.21 | 18.30 ms | 67.99 ms | 90.61 ms | 132.80 ms | 0.00% | PASS |
| **Marketplace Load (100 VUs)** | `k6/02-marketplace-load.js` | 100 | 75s | 14,646 | 194.89 | 35.97 ms | 89.82 ms | 110.90 ms | 250.46 ms | 0.00% | PASS |
| **Auth & Session Load (100 VUs)** | `k6/03-auth-and-session-load.js` | 80 + 20 | 60s | 19,474 | 317.04 | 45.95 ms | 100.13 ms | 124.36 ms | 282.09 ms | 0.00% | PASS |
| **Sudden Traffic Spike (150 VUs)** | `k6/04-spike-test.js` | 10 → 150 → 10 | 55s | 8,806 | 158.99 | 132.97 ms | 215.21 ms | 241.72 ms | 420.43 ms | 0.00% | PASS |
| **Rate-Limit Resilience (2 Test IPs)** | `k6/05-rate-limit-resilience.js` | 20 | 15s | 1,605 | 105.06 | 5.60 ms | 33.68 ms | 64.22 ms | 154.61 ms | 0.00%* | PASS |
| **Full-Stack Next.js 15 SSR** | `k6/06-ssr-web-load.js` | 50 | 50s | 1,129 | 22.48 | 1,218.94 ms | 1,529.70 ms | 1,576.94 ms | 1,770.76 ms | 0.00% | `p95` > 1.5s** |

*\*In `05-rate-limit-resilience.js`, `200`, `401`, and `429` are expected status codes (`http.expectedStatuses(200, 401, 429)`): the run recorded **1,076 global `429` blocks** (100% carrying `Retry-After` and `RateLimit-*` headers) and **60/60 exempt `/api/health` `200 OK` probes** from `198.51.100.77`, plus **154 brute-force login `429` blocks** (after 15 `401`s) from `198.51.100.88`.*
*\*\*`06-ssr-web-load.js` passed **100% of real-HTML content checks** (`1,129/1,129`) with **0% errors**, and narrowly crossed the strict `p(95)<1500ms` threshold by `76.94 ms` (`1,576.94 ms`) — expected for a single uncached `cache: "no-store"` Next.js SSR container at 50 concurrent users on a laptop.*

#### Per-Endpoint Breakdown (`100` Concurrent Users)

| Endpoint / Workload | Scenario | `p50` | `p90` | `p95` | `max` | What It Proves |
| --- | --- | --- | --- | --- | --- | --- |
| `GET /api/catalog/brands` & `/:brandId/models` | Marketplace Load | 19.48 ms | 65.00 ms | 85.27 ms | 183.98 ms | Redis catalog caching keeps filter dropdowns fast |
| `GET /api/dealers` | Marketplace Load | 23.63 ms | 69.89 ms | 94.81 ms | 182.23 ms | 45s Redis micro-cache avoids repeated live `_count` queries |
| `GET /api/listings?sort=price_asc&brandId=...` | Marketplace Load | 32.38 ms | 80.82 ms | 98.93 ms | 197.79 ms | Strict sorting + filter-aware Sponsored Spotlight stays under 100 ms |
| `GET /api/listings/:slug` | Marketplace Load | 35.70 ms | 87.90 ms | 110.60 ms | 225.37 ms | Detail reads + Redis view-counter deduplication |
| `GET /api/listings/:slug/similar?limit=4` | Marketplace Load | 40.98 ms | 95.14 ms | 120.54 ms | 221.27 ms | Cross-promotion scoring stays lightweight under load |
| `GET /api/listings?sort=featured` | Marketplace Load | 50.63 ms | 106.34 ms | 131.46 ms | 250.46 ms | MotorBay Boost Engine 15-min deterministic rotation scales cleanly |
| `GET /api/notifications/unread-count` | Auth & Session | 34.09 ms | 58.60 ms | 65.87 ms | 97.10 ms | Authenticated bell polling stays sub-70 ms under contention |
| `GET /api/auth/me` | Auth & Session | 42.63 ms | 77.28 ms | 89.49 ms | 170.12 ms | 45s Redis `auth:user:<id>` cache cuts per-request DB load |
| `GET /api/listings/my/all` | Auth & Session | 65.99 ms | 110.21 ms | 124.89 ms | 212.35 ms | Authenticated seller dashboard query stays fast |
| `POST /api/auth/login` (20 VUs) | Auth & Session | 134.28 ms | 185.89 ms | 202.34 ms | 282.09 ms | Async `crypto.scrypt` runs on libuv threads without stalling reads |

#### How to Read These Results
- **RPS (Requests Per Second):** Total throughput sustained by the single-container API (or Next.js SSR container).
- **`p50` / `p90` / `p95`:** Half of all requests finish faster than `p50`; 95% finish faster than `p95` (meaning even under **100 concurrent active buyers**, 95% of API requests completed in **110.90 ms** or less).
- **Why Async `scrypt` Matters:** In `03-auth-and-session-load.js`, 20 virtual users repeatedly submitted password logins simultaneously while 80 other users fetched authenticated dashboard routes. Because password verification uses Node's native threadpool (`promisify(crypto.scrypt)`) instead of synchronous/pure-JS hashing, the Express event loop stayed unblocked — achieving **317.04 RPS** with `auth/me` `p95` at **89.49 ms**.
- **Sudden Spike & Abuse Protection:** In `04-spike-test.js`, jumping from 10 to **150 concurrent users** in 5 seconds still produced **0% errors** and **`p95 = 241.72 ms`**. In `05-rate-limit-resilience.js`, dedicated RFC 5737 test IPs (`198.51.100.77` and `198.51.100.88`) verified Redis Lua `429` throttling (`1,076` global + `154` login blocks) while `/api/health` stayed **100% reachable (`60/60`)**.
- **Real Bug Caught by Load Testing (SSR `X-Forwarded-For`):** During the initial SSR benchmark audit, we discovered that `HomePage` (`/`), `DealershipsPage` (`/dealerships`), and the `/similar` call on `/listings/[slug]` weren't forwarding the client's `X-Forwarded-For` header to `motorbay-api` — causing internal SSR calls to share `motorbay-web`'s single Docker IP and self-throttle at `300 req/min` behind `200 OK` fallback HTML. Forwarding `x-forwarded-for` / `x-real-ip` in all three pages and tightening `06-ssr-web-load.js` to assert real rendered vehicle/dealer content fixed the production bug and gave us accurate full-stack SSR numbers (`22.48 RPS`, `p50 = 1.22 s`, `p95 = 1.58 s`). Next production scaling step for SSR: short ISR/CDN caching on public browse pages or multiple Next.js replicas.
- **Methodology Note:** Throughput scenarios (`01`–`04`, `06`) send synthetic `X-Forwarded-For` client IPs (`10.x.x.x`, rotated per VU/iteration) so virtual users represent distinct client IPs rather than tripping the single-IP rate limiter (`300 req/min`). Scenario `05` intentionally pins two dedicated test IPs to verify both global and failed-login rate limits independently. Because the test database has `14` published listings, results primarily validate concurrency, caching, event-loop responsiveness, and connection stability — larger datasets (`100k+` rows) should be paired with `EXPLAIN ANALYZE` query profiling.

#### Reproducing the Benchmarks

```bash
# 1. Start the production stack (not dev mode)
docker compose up -d --build

# 2. Run any k6 scenario (requires k6 CLI installed)
npm run test:k6:smoke       # 5 VUs  — endpoint & header sanity check
npm run test:k6:load        # 100 VUs — weighted marketplace browse mix
npm run test:k6:auth        # 100 VUs — 80 session reads + 20 async scrypt logins
npm run test:k6:spike       # 150 VUs — sudden viral traffic burst
npm run test:k6:ratelimit   # 20 VUs  — 2-IP global & login 429 enforcement
npm run test:k6:web         # 50 VUs  — end-to-end Next.js 15 SSR load
```

*(Raw JSON summaries can be exported with `k6 run --summary-export=k6-results/<name>.json k6/<script>.js`; `k6-results/` is gitignored.)*

---

## License

This project is licensed under the [MIT License](LICENSE).
