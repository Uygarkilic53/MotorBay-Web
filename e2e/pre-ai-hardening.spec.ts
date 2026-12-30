import { expect, test } from "@playwright/test";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

const ADMIN_CREDS = {
  email: "admin@motorbay.com.tr",
  password: "Admin123!",
};

function syntheticIp(): string {
  const oct3 = Math.floor(Math.random() * 200) + 1;
  const oct4 = Math.floor(Math.random() * 250) + 1;
  return `198.51.${oct3}.${oct4}`;
}

async function loginApi(
  request: import("@playwright/test").APIRequestContext,
  creds: { email: string; password: string },
  ip = syntheticIp(),
): Promise<{ accessToken: string; userId: string }> {
  const res = await request.post(`${API_URL}/api/auth/login`, {
    headers: { "X-Forwarded-For": ip },
    data: creds,
  });
  expect(res.ok()).toBeTruthy();
  const body = (await res.json()) as {
    success: true;
    data: { tokens: { accessToken: string }; user: { id: string } };
  };
  return {
    accessToken: body.data.tokens.accessToken,
    userId: body.data.user.id,
  };
}

async function createListingForUser(
  request: import("@playwright/test").APIRequestContext,
  token: string,
  title: string,
): Promise<{ id: string; slug: string }> {
  const brandsRes = await request.get(`${API_URL}/api/catalog/brands`);
  expect(brandsRes.ok()).toBeTruthy();
  const brandsBody = (await brandsRes.json()) as {
    data: { brands: Array<{ id: string; name: string }> };
  };
  const brand = brandsBody.data.brands[0]!;

  const modelsRes = await request.get(
    `${API_URL}/api/catalog/brands/${brand.id}/models`,
  );
  expect(modelsRes.ok()).toBeTruthy();
  const modelsBody = (await modelsRes.json()) as {
    data: { models: Array<{ id: string; name: string }> };
  };
  const model = modelsBody.data.models[0]!;

  const createRes = await request.post(`${API_URL}/api/listings`, {
    headers: { Authorization: `Bearer ${token}` },
    data: {
      brandId: brand.id,
      modelId: model.id,
      title,
      description:
        "Automated pre-AI hardening verification listing with complete specification and damage details.",
      price: 1650000,
      currency: "TRY",
      year: 2023,
      mileage: 18000,
      fuelType: "HYBRID",
      transmission: "AUTOMATIC",
      bodyType: "SEDAN",
      color: "Pearl White",
      city: "İstanbul",
      district: "Beşiktaş",
      features: { sunroof: true, appleCarPlay: true },
      damageReport: {
        tramerRecordTry: 0,
        paintedParts: [],
        replacedParts: [],
        summary: "Accident-free test report",
      },
      status: "DRAFT",
    },
  });
  expect(createRes.status()).toBe(201);
  const body = (await createRes.json()) as {
    data: { listing: { id: string; slug: string } };
  };
  return body.data.listing;
}

test.describe("Pre-AI Hardening & Suspended Seller Status", () => {
  test.describe.configure({ mode: "serial" });

  test("OpenAPI spec is synced with dealer rejection, resubmission, 410, and 429 docs", async ({
    request,
  }) => {
    const res = await request.get(`${API_URL}/api/docs.json`);
    expect(res.ok()).toBeTruthy();
    const spec = (await res.json()) as {
      paths: Record<string, Record<string, { responses?: Record<string, unknown> }>>;
      components: {
        schemas: Record<string, { properties?: Record<string, unknown>; required?: string[] }>;
      };
    };

    expect(spec.paths["/api/dealers/application"]?.patch).toBeTruthy();
    expect(spec.paths["/api/admin/dealers/{id}/reject"]?.patch).toBeTruthy();
    expect(spec.paths["/api/listings/{slug}"]?.get?.responses).toHaveProperty("410");
    expect(spec.paths["/api/ai/chat"]?.post?.responses).toHaveProperty("429");
    expect(
      spec.components.schemas.DealerProfileDto?.properties,
    ).toHaveProperty("verificationStatus");
    expect(
      spec.components.schemas.DealerProfileDto?.properties,
    ).toHaveProperty("rejectionReason");
    expect(spec.components.schemas.AuthUserDto?.properties).toHaveProperty(
      "subscriptionStatus",
    );
    expect(spec.components.schemas.AuthUserDto?.properties).toHaveProperty(
      "subscriptionEndsAt",
    );
    expect(spec.components.schemas.AuthUserDto?.properties).toHaveProperty(
      "subscriptionCancelAtPeriodEnd",
    );
  });

  test("AI chat requires auth and enforces tiered Redis rate limit (4/min Free) with RateLimit-* and Retry-After headers", async ({
    request,
    playwright,
  }) => {
    // 1. Unauthenticated access must be rejected with 401
    const guestApi = await playwright.request.newContext();
    try {
      const unauthChat = await guestApi.post(`${API_URL}/api/ai/chat`, {
        data: { message: "Hello" },
      });
      expect(unauthChat.status()).toBe(401);

      const unauthQuota = await guestApi.get(`${API_URL}/api/ai/quota`);
      expect(unauthQuota.status()).toBe(401);
    } finally {
      await guestApi.dispose();
    }

    // 2. Register a fresh Free-tier individual user and verify 4/min rate limit
    // using empty-message 400 probes (rate limiter runs before Zod and rolls back daily/global quota,
    // burning ZERO real Gemini API tokens while exercising the exact Redis Lua per-minute limiter).
    const uniqueEmail = `ai-rl-${Date.now()}@example.com`;
    const regRes = await request.post(`${API_URL}/api/auth/register`, {
      headers: { "X-Forwarded-For": syntheticIp() },
      data: {
        email: uniqueEmail,
        password: "User123!",
        fullName: "AI Rate Limit Tester",
        role: "INDIVIDUAL",
      },
    });
    expect(regRes.status()).toBe(201);
    const regBody = (await regRes.json()) as {
      data: { tokens: { accessToken: string } };
    };
    const token = regBody.data.tokens.accessToken;

    const quotaRes = await request.get(`${API_URL}/api/ai/quota`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(quotaRes.status()).toBe(200);
    const quotaBody = (await quotaRes.json()) as {
      success: true;
      data: { quota: { tier: string; minuteLimit: number; dailyLimit: number } };
    };
    expect(quotaBody.data.quota.tier).toBe("FREE");
    expect(quotaBody.data.quota.minuteLimit).toBe(4);
    expect(quotaBody.data.quota.dailyLimit).toBe(20);

    for (let i = 1; i <= 4; i += 1) {
      const res = await request.post(`${API_URL}/api/ai/chat`, {
        headers: { Authorization: `Bearer ${token}` },
        data: { message: "" },
      });
      expect(res.status()).toBe(400);
      expect(res.headers()["ratelimit-limit"]).toBe("4");
      expect(res.headers()["ratelimit-remaining"]).toBe(String(4 - i));
      expect(res.headers()["ratelimit-reset"]).toBeTruthy();
    }

    const blocked = await request.post(`${API_URL}/api/ai/chat`, {
      headers: { Authorization: `Bearer ${token}` },
      data: { message: "Rate limit probe 5" },
    });
    expect(blocked.status()).toBe(429);
    expect(blocked.headers()["retry-after"]).toBeTruthy();
    const blockedBody = (await blocked.json()) as {
      success: false;
      error: { code: string };
    };
    expect(blockedBody.success).toBe(false);
    expect(blockedBody.error.code).toBe("RATE_LIMIT_EXCEEDED");
  });

  test("Suspended seller listings are hidden from search, return 410 SELLER_SUSPENDED, and show dedicated page", async ({
    page,
    request,
    playwright,
  }) => {
    const admin = await loginApi(request, ADMIN_CREDS);
    const uniqueEmail = `suspend-e2e-${Date.now()}@example.com`;
    const password = "User123!";
    const registerIp = syntheticIp();

    const regRes = await request.post(`${API_URL}/api/auth/register`, {
      headers: { "X-Forwarded-For": registerIp },
      data: {
        email: uniqueEmail,
        password,
        fullName: "Suspended Seller Tester",
        role: "INDIVIDUAL",
      },
    });
    expect(regRes.status()).toBe(201);
    const regBody = (await regRes.json()) as {
      data: { tokens: { accessToken: string }; user: { id: string } };
    };
    const sellerToken = regBody.data.tokens.accessToken;
    const sellerId = regBody.data.user.id;

    const listingTitle = `Pre-AI Hardening Car ${Date.now()}`;
    const listing = await createListingForUser(
      request,
      sellerToken,
      listingTitle,
    );

    try {
      // Admin approves listing to PUBLISHED
      const approveRes = await request.patch(
        `${API_URL}/api/admin/listings/${listing.id}/status`,
        {
          headers: { Authorization: `Bearer ${admin.accessToken}` },
          data: { status: "PUBLISHED" },
        },
      );
      expect(approveRes.ok()).toBeTruthy();

      // Verify visible in search before suspension
      const searchBefore = await request.get(
        `${API_URL}/api/listings?q=${encodeURIComponent(listingTitle)}`,
      );
      const beforeBody = (await searchBefore.json()) as {
        data: { items: Array<{ id: string }> };
      };
      expect(beforeBody.data.items.some((item) => item.id === listing.id)).toBe(
        true,
      );

      // Verify guest view deduplication (2 visits -> +1 view, seller visit -> +0)
      const beforeViewsRes = await request.get(
        `${API_URL}/api/listings/${encodeURIComponent(listing.slug)}`,
        { headers: { Authorization: `Bearer ${admin.accessToken}` } },
      );
      const initialViews = (
        (await beforeViewsRes.json()) as { data: { listing: { viewsCount: number } } }
      ).data.listing.viewsCount;

      const guestApi = await playwright.request.newContext();
      try {
        const viewerIp = syntheticIp();
        await guestApi.get(
          `${API_URL}/api/listings/${encodeURIComponent(listing.slug)}`,
          { headers: { "X-Forwarded-For": viewerIp } },
        );
        await guestApi.get(
          `${API_URL}/api/listings/${encodeURIComponent(listing.slug)}`,
          { headers: { "X-Forwarded-For": viewerIp } },
        );
      } finally {
        await guestApi.dispose();
      }
      // Seller views own listing (must not increment)
      await request.get(
        `${API_URL}/api/listings/${encodeURIComponent(listing.slug)}`,
        {
          headers: {
            Authorization: `Bearer ${sellerToken}`,
            "X-Forwarded-For": syntheticIp(),
          },
        },
      );
      // Brief pause for non-blocking Prisma increment
      await new Promise((resolve) => setTimeout(resolve, 250));

      const afterViewsRes = await request.get(
        `${API_URL}/api/listings/${encodeURIComponent(listing.slug)}`,
        { headers: { Authorization: `Bearer ${admin.accessToken}` } },
      );
      const afterViews = (
        (await afterViewsRes.json()) as { data: { listing: { viewsCount: number } } }
      ).data.listing.viewsCount;
      expect(afterViews).toBe(initialViews + 1);

      // Suspend the seller account
      const suspendRes = await request.patch(
        `${API_URL}/api/admin/users/${sellerId}/status`,
        {
          headers: { Authorization: `Bearer ${admin.accessToken}` },
          data: { isActive: false },
        },
      );
      expect(suspendRes.ok()).toBeTruthy();

      // Use a fresh unauthenticated context (without seller's cookies) for public checks
      const publicApi = await playwright.request.newContext();
      try {
        // Hidden from public search
        const searchAfter = await publicApi.get(
          `${API_URL}/api/listings?q=${encodeURIComponent(listingTitle)}`,
        );
        const afterBody = (await searchAfter.json()) as {
          data: { items: Array<{ id: string }> };
        };
        expect(afterBody.data.items.some((item) => item.id === listing.id)).toBe(
          false,
        );

        // Direct API GET returns 410 SELLER_SUSPENDED
        const detailSuspended = await publicApi.get(
          `${API_URL}/api/listings/${encodeURIComponent(listing.slug)}`,
        );
        expect(detailSuspended.status()).toBe(410);
        const suspendedJson = (await detailSuspended.json()) as {
          error: { code: string };
        };
        expect(suspendedJson.error.code).toBe("SELLER_SUSPENDED");
      } finally {
        await publicApi.dispose();
      }

      // Admin can still preview the suspended seller's listing
      const adminPreview = await request.get(
        `${API_URL}/api/listings/${encodeURIComponent(listing.slug)}`,
        { headers: { Authorization: `Bearer ${admin.accessToken}` } },
      );
      expect(adminPreview.status()).toBe(200);

      // Direct browser visit renders dedicated 410 Seller Suspended status page
      await page.goto(`/listings/${encodeURIComponent(listing.slug)}`);
      await expect(page).toHaveTitle(/Seller Suspended/i);
      await expect(page.getByText("HTTP 410 · Seller Suspended")).toBeVisible();
      await expect(
        page.getByText(/seller's account has been suspended/i),
      ).toBeVisible();

      // Reactivate seller -> listing becomes visible again
      const reactivateRes = await request.patch(
        `${API_URL}/api/admin/users/${sellerId}/status`,
        {
          headers: { Authorization: `Bearer ${admin.accessToken}` },
          data: { isActive: true },
        },
      );
      expect(reactivateRes.ok()).toBeTruthy();

      const detailRestored = await request.get(
        `${API_URL}/api/listings/${encodeURIComponent(listing.slug)}`,
        { headers: { "X-Forwarded-For": syntheticIp() } },
      );
      expect(detailRestored.status()).toBe(200);
    } finally {
      // Clean up test listing
      await request.delete(`${API_URL}/api/admin/listings/${listing.id}`, {
        headers: { Authorization: `Bearer ${admin.accessToken}` },
      });
    }
  });

  test("SSR forwards cookies so seller can preview own DRAFT listing", async ({
    page,
    request,
  }) => {
    const admin = await loginApi(request, ADMIN_CREDS);
    const uniqueEmail = `draft-ssr-${Date.now()}@example.com`;
    const password = "User123!";
    const ip = syntheticIp();

    const regRes = await request.post(`${API_URL}/api/auth/register`, {
      headers: { "X-Forwarded-For": ip },
      data: {
        email: uniqueEmail,
        password,
        fullName: "Draft Preview Tester",
        role: "INDIVIDUAL",
      },
    });
    expect(regRes.status()).toBe(201);
    const regBody = (await regRes.json()) as {
      data: { tokens: { accessToken: string } };
    };
    const draftTitle = `SSR Draft Preview ${Date.now()}`;
    const listing = await createListingForUser(
      request,
      regBody.data.tokens.accessToken,
      draftTitle,
    );

    try {
      // Unauthenticated visitor sees rendered 404 (Next.js 15 streams loading.tsx at 200 before calling notFound())
      await page.goto(`/listings/${encodeURIComponent(listing.slug)}`);
      await expect(page.getByText("HTTP 404 · Vehicle Not Found")).toBeVisible();

      // Login as seller and preview DRAFT via SSR
      await page.goto("/login");
      await page.getByLabel(/email/i).fill(uniqueEmail);
      await page.getByRole("textbox", { name: /^password$/i }).fill(password);
      await page.getByRole("button", { name: /sign in/i }).click();
      await page.waitForURL((url) => !url.pathname.includes("/login"));

      await page.goto(`/listings/${encodeURIComponent(listing.slug)}`);
      await expect(page.getByRole("heading", { name: draftTitle })).toBeVisible();
    } finally {
      await request.delete(`${API_URL}/api/admin/listings/${listing.id}`, {
        headers: { Authorization: `Bearer ${admin.accessToken}` },
      });
    }
  });

  test("Guest navbar language & theme toggles persist across reloads", async ({
    page,
  }) => {
    await page.goto("/");
    await page.evaluate(() => window.localStorage.clear());
    await page.reload();

    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await page.getByTestId("navbar-lang-toggle").click();
    await page.getByTestId("navbar-theme-toggle").click();

    await expect(page.locator("html")).toHaveAttribute("lang", "tr");
    await expect(page.locator("html")).toHaveClass(/dark/);
    await expect(
      page.getByRole("link", { name: "Araçları Keşfet" }).first(),
    ).toBeVisible();

    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "tr");
    await expect(page.locator("html")).toHaveClass(/dark/);
    await expect(
      page.getByRole("link", { name: "Araçları Keşfet" }).first(),
    ).toBeVisible();

    // Reset back to EN / Light
    await page.getByTestId("navbar-lang-toggle").click();
    await page.getByTestId("navbar-theme-toggle").click();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator("html")).not.toHaveClass(/dark/);
  });

  test("AiChatDrawer shows guest sign-in teaser, hides on auth/admin/maintenance routes, and supports Escape", async ({
    page,
  }) => {
    await page.goto("/");
    const trigger = page.getByTestId("ai-chat-trigger");
    await expect(trigger).toBeVisible();

    await trigger.click();
    const drawer = page.getByRole("complementary", {
      name: /motorbay assistant/i,
    });
    await expect(drawer).toBeVisible();
    await expect(drawer.getByTestId("ai-guest-teaser")).toBeVisible();
    await expect(drawer.getByTestId("ai-guest-signin")).toHaveAttribute(
      "href",
      /\/login\?next=/,
    );
    await expect(drawer.getByTestId("ai-guest-register")).toHaveAttribute(
      "href",
      /\/register\?next=/,
    );

    await page.keyboard.press("Escape");
    await expect(drawer).not.toBeVisible();

    for (const hiddenRoute of ["/login", "/register", "/maintenance", "/admin"]) {
      await page.goto(hiddenRoute);
      await expect(trigger).toHaveCount(0);
    }
  });
});
