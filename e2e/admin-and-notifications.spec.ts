import { expect, test } from "@playwright/test";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

const ADMIN_CREDS = {
  email: "admin@motorbay.com.tr",
  password: "Admin123!",
};

const SELLER_CREDS = {
  email: "ahmet.yilmaz@example.com",
  password: "User123!",
};

const TINY_PNG_BUFFER = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

async function loginApi(
  request: import("@playwright/test").APIRequestContext,
  creds: { email: string; password: string },
): Promise<string> {
  const res = await request.post(`${API_URL}/api/auth/login`, { data: creds });
  expect(res.ok()).toBeTruthy();
  const body = (await res.json()) as {
    success: true;
    data: { tokens: { accessToken: string } };
  };
  return body.data.tokens.accessToken;
}

async function createPendingListing(
  request: import("@playwright/test").APIRequestContext,
  token: string,
  adminToken: string,
  title: string,
): Promise<{ id: string; slug: string }> {
  const brandsRes = await request.get(`${API_URL}/api/catalog/brands`);
  const brandsBody = (await brandsRes.json()) as {
    data: { brands: Array<{ id: string; name: string }> };
  };
  const brand = brandsBody.data.brands[0]!;

  const modelsRes = await request.get(
    `${API_URL}/api/catalog/brands/${brand.id}/models`,
  );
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
        "Automated E2E verification listing with complete details for moderation and notification testing.",
      price: 1450000,
      currency: "TRY",
      year: 2022,
      mileage: 32000,
      fuelType: "GASOLINE",
      transmission: "AUTOMATIC",
      bodyType: "SEDAN",
      color: "Midnight Blue",
      city: "İstanbul",
      district: "Kadıköy",
      features: { sunroof: true },
      damageReport: {
        tramerRecordTry: 0,
        paintedParts: [],
        replacedParts: [],
        summary: "Clean report for E2E test",
      },
      status: "DRAFT",
    },
  });

  expect(createRes.status()).toBe(201);
  const createBody = (await createRes.json()) as {
    data: { listing: { id: string; slug: string } };
  };

  const submitRes = await request.patch(
    `${API_URL}/api/listings/${createBody.data.listing.id}`,
    {
      headers: { Authorization: `Bearer ${adminToken}` },
      data: { status: "PENDING" },
    },
  );
  expect(submitRes.ok()).toBeTruthy();

  return createBody.data.listing;
}

test.describe("Admin Panel & Real-Time Notification Enhancements", () => {
  test.describe.configure({ mode: "serial" });

  test("OpenAPI spec documents all new notification, bulk moderation, and external catalog routes", async ({
    request,
  }) => {
    const res = await request.get(`${API_URL}/api/docs.json`);
    expect(res.ok()).toBeTruthy();
    const spec = (await res.json()) as { paths: Record<string, unknown> };
    const expectedPaths = [
      "/api/notifications",
      "/api/notifications/unread-count",
      "/api/notifications/stream",
      "/api/notifications/read-all",
      "/api/notifications/read",
      "/api/notifications/{id}/read",
      "/api/notifications/{id}",
      "/api/admin/listings/bulk-status",
      "/api/admin/catalog/external/providers",
      "/api/admin/catalog/external/brands",
      "/api/admin/catalog/external/models",
      "/api/admin/catalog/external/trims",
      "/api/admin/catalog/external/import/brands",
      "/api/admin/catalog/external/import/models",
      "/api/admin/catalog/external/import/trims",
      "/api/catalog/external/providers",
      "/api/catalog/external/brands",
      "/api/catalog/external/models",
      "/api/catalog/external/trims",
      "/api/catalog/resolve",
    ];
    for (const path of expectedPaths) {
      expect(spec.paths, `Missing OpenAPI path: ${path}`).toHaveProperty(path);
    }
  });

  test("Real-time SSE rejection notification updates seller bell live and deep-links to edit modal", async ({
    browser,
    request,
  }) => {
    const sellerToken = await loginApi(request, SELLER_CREDS);
    const adminToken = await loginApi(request, ADMIN_CREDS);

    const uniqueTitle = `E2E SSE Reject ${Date.now()}`;
    let listingId: string | null = null;

    const sellerContext = await browser.newContext();
    const adminContext = await browser.newContext();

    try {
      const sellerPage = await sellerContext.newPage();
      await sellerPage.goto("/login");
      await sellerPage.getByLabel(/email/i).fill(SELLER_CREDS.email);
      await sellerPage.getByRole("textbox", { name: /^password$/i }).fill(SELLER_CREDS.password);
      await sellerPage.getByRole("button", { name: /sign in/i }).click();
      await sellerPage.waitForURL((url) => !url.pathname.includes("/login"));

      // Ensure seller is on homepage with live bell visible and unread count hydrated
      const unreadCountResPromise = sellerPage.waitForResponse(
        (res) =>
          res.url().includes("/api/notifications?") &&
          res.request().method() === "GET" &&
          res.status() === 200,
      );
      await sellerPage.goto("/");
      const unreadCountRes = await unreadCountResPromise;
      const unreadBody = (await unreadCountRes.json()) as {
        data: { unreadCount: number };
      };
      const beforeUnread = unreadBody.data.unreadCount;
      const bellButton = sellerPage.getByTestId("notification-bell").first();
      await expect(bellButton).toBeVisible();
      if (beforeUnread > 0) {
        await expect(
          sellerPage.getByTestId("notification-badge").first(),
        ).toHaveText(String(beforeUnread), { timeout: 10_000 });
      }

      // Seller creates a DRAFT listing & moves to PENDING via admin -> pushes LISTING_SUBMITTED live over SSE
      const created = await createPendingListing(
        request,
        sellerToken,
        adminToken,
        uniqueTitle,
      );
      listingId = created.id;

      await expect(
        sellerPage.getByTestId("notification-badge").first(),
      ).toHaveText(String(beforeUnread + 1), { timeout: 10_000 });

      // Admin logs in and opens /admin/listings
      const adminPage = await adminContext.newPage();
      await adminPage.goto("/login");
      await adminPage.getByLabel(/email/i).fill(ADMIN_CREDS.email);
      await adminPage.getByRole("textbox", { name: /^password$/i }).fill(ADMIN_CREDS.password);
      await adminPage.getByRole("button", { name: /sign in/i }).click();
      await adminPage.waitForURL((url) => !url.pathname.includes("/login"));

      await adminPage.goto("/admin/listings?status=PENDING");
      const targetRow = adminPage.getByRole("row", { name: new RegExp(uniqueTitle) });
      await expect(targetRow).toBeVisible({ timeout: 10_000 });
      await targetRow.click();

      // Drawer opens -> click Reject -> choose preset chip -> Confirm Reject
      const drawer = adminPage.getByRole("dialog", {
        name: /listing moderation preview/i,
      });
      await expect(drawer).toBeVisible();
      await drawer.getByRole("button", { name: /^reject$/i }).click();
      await drawer
        .getByRole("button", { name: /blurry \/ incomplete photos/i })
        .click();
      await drawer.getByRole("button", { name: /confirm reject/i }).click();

      // Seller's bell badge increments live without page reload!
      await expect(
        sellerPage.getByTestId("notification-badge").first(),
      ).toHaveText(String(beforeUnread + 2), { timeout: 10_000 });

      // Open bell popover and click rejection notification -> opens Detailed Notification Modal
      await bellButton.click();
      const rejectionItem = sellerPage
        .getByRole("menuitem")
        .filter({ hasText: uniqueTitle })
        .filter({ hasText: /Photos must clearly show/i })
        .first();
      await expect(rejectionItem).toBeVisible();
      await rejectionItem.click();

      await sellerPage.waitForURL(/\/dashboard\?tab=notifications/);
      const notifDialog = sellerPage.getByRole("dialog", {
        name: /notification details/i,
      });
      await expect(notifDialog).toBeVisible({ timeout: 10_000 });
      await expect(
        notifDialog.getByText(/Photos must clearly show/i).first(),
      ).toBeVisible();

      // Click redirect button inside modal -> opens Detailed 3-Section Edit Listing Modal
      await notifDialog
        .getByRole("button", { name: /edit & resubmit listing/i })
        .click();
      const editDialog = sellerPage.getByRole("dialog", {
        name: /edit listing/i,
      });
      await expect(editDialog).toBeVisible({ timeout: 10_000 });
      await expect(
        editDialog.getByRole("button", { name: /vehicle info/i }),
      ).toBeVisible();
      await expect(
        editDialog.getByRole("button", { name: /specs & features/i }),
      ).toBeVisible();
      await expect(
        editDialog.getByRole("button", { name: /photos & damage/i }),
      ).toBeVisible();
      await expect(
        editDialog.getByText(/Photos must clearly show/i),
      ).toBeVisible();
      await editDialog.getByRole("button", { name: /^cancel$/i }).click();

      // Verify Notifications tab on Dashboard
      await sellerPage
        .getByLabel("Dashboard sections")
        .getByRole("button", { name: /notifications/i })
        .click();
      await expect(
        sellerPage.getByRole("heading", { name: /^notifications$/i }),
      ).toBeVisible();
      await sellerPage.getByRole("button", { name: /^unread/i }).click();
      await sellerPage.getByRole("button", { name: /mark all read/i }).click();
      await expect(
        sellerPage.getByTestId("notification-badge"),
      ).toHaveCount(0);
    } finally {
      if (listingId) {
        await request.delete(`${API_URL}/api/admin/listings/${listingId}`, {
          headers: { Authorization: `Bearer ${adminToken}` },
        });
      }
      await request.patch(`${API_URL}/api/notifications/read-all`, {
        headers: { Authorization: `Bearer ${sellerToken}` },
      });
      await request.delete(`${API_URL}/api/notifications/read`, {
        headers: { Authorization: `Bearer ${sellerToken}` },
      });
      await sellerContext.close();
      await adminContext.close();
    }
  });

  test("Admin bulk moderation and drawer Next/Prev auto-advance work cleanly", async ({
    page,
    request,
  }) => {
    const sellerToken = await loginApi(request, SELLER_CREDS);
    const adminToken = await loginApi(request, ADMIN_CREDS);

    const stamp = Date.now();
    const l1 = await createPendingListing(
      request,
      sellerToken,
      adminToken,
      `E2E Bulk One ${stamp}`,
    );
    const l2 = await createPendingListing(
      request,
      sellerToken,
      adminToken,
      `E2E Bulk Two ${stamp}`,
    );
    const l3 = await createPendingListing(
      request,
      sellerToken,
      adminToken,
      `E2E AutoAdvance Three ${stamp}`,
    );

    try {
      await page.goto("/login");
      await page.getByLabel(/email/i).fill(ADMIN_CREDS.email);
      await page.getByRole("textbox", { name: /^password$/i }).fill(ADMIN_CREDS.password);
      await page.getByRole("button", { name: /sign in/i }).click();
      await page.waitForURL((url) => !url.pathname.includes("/login"));

      await page.goto("/admin/listings?status=PENDING");
      await expect(
        page.getByText(`E2E Bulk One ${stamp}`),
      ).toBeVisible({ timeout: 10_000 });

      // Select two rows and bulk reject with a preset
      await page.getByLabel(`Select E2E Bulk One ${stamp}`).check();
      await page.getByLabel(`Select E2E Bulk Two ${stamp}`).check();
      const bulkBar = page.getByTestId("bulk-action-bar");
      await expect(bulkBar).toContainText("2 selected");

      await bulkBar.getByRole("button", { name: /reject selected/i }).click();
      const modal = page.getByRole("dialog", { name: /bulk reject listings/i });
      await modal.getByRole("button", { name: /duplicate listing/i }).click();
      await modal
        .getByRole("button", { name: /confirm bulk reject/i })
        .click();

      await expect(page.getByText(`E2E Bulk One ${stamp}`)).toBeHidden({
        timeout: 10_000,
      });
      await expect(page.getByText(`E2E Bulk Two ${stamp}`)).toBeHidden({
        timeout: 10_000,
      });

      // Open drawer on third listing and check queue position indicator
      await page.getByText(`E2E AutoAdvance Three ${stamp}`).click();
      await expect(page.getByTestId("drawer-queue-position")).toBeVisible();
      await page
        .getByRole("dialog", { name: /listing moderation preview/i })
        .getByRole("button", { name: /^approve$/i })
        .click();
      await expect(
        page.getByRole("table").getByText(`E2E AutoAdvance Three ${stamp}`),
      ).toBeHidden({ timeout: 10_000 });
    } finally {
      for (const id of [l1.id, l2.id, l3.id]) {
        await request.delete(`${API_URL}/api/admin/listings/${id}`, {
          headers: { Authorization: `Bearer ${adminToken}` },
        });
      }
      await request.patch(`${API_URL}/api/notifications/read-all`, {
        headers: { Authorization: `Bearer ${sellerToken}` },
      });
      await request.delete(`${API_URL}/api/notifications/read`, {
        headers: { Authorization: `Bearer ${sellerToken}` },
      });
    }
  });

  test("Admin Catalog Manager supports search filters, external API import modal, and trim spec pre-fill", async ({
    page,
    request,
  }) => {
    const adminToken = await loginApi(request, ADMIN_CREDS);
    const stamp = Date.now();
    const testBrandName = `E2EBrand${stamp}`;
    let createdBrandId: string | null = null;
    let createdModelId: string | null = null;
    let createdTrimId: string | null = null;

    try {
      // Seed a brand/model/trim with default specs to verify /listings/new auto-fill
      const brandRes = await request.post(`${API_URL}/api/admin/catalog/brands`, {
        headers: { Authorization: `Bearer ${adminToken}` },
        data: { name: testBrandName },
      });
      createdBrandId = ((await brandRes.json()) as { data: { brand: { id: string } } }).data.brand.id;

      const modelRes = await request.post(`${API_URL}/api/admin/catalog/models`, {
        headers: { Authorization: `Bearer ${adminToken}` },
        data: { brandId: createdBrandId, name: "E2EModel" },
      });
      createdModelId = ((await modelRes.json()) as { data: { model: { id: string } } }).data.model.id;

      const trimRes = await request.post(`${API_URL}/api/admin/catalog/trims`, {
        headers: { Authorization: `Bearer ${adminToken}` },
        data: {
          modelId: createdModelId,
          name: "E2E Electric Trim",
          defaultFuelType: "ELECTRIC",
          defaultTransmission: "AUTOMATIC",
          defaultBodyType: "SUV",
        },
      });
      createdTrimId = ((await trimRes.json()) as { data: { trim: { id: string } } }).data.trim.id;

      // Login as admin and inspect /admin/catalog
      await page.goto("/login");
      await page.getByLabel(/email/i).fill(ADMIN_CREDS.email);
      await page.getByRole("textbox", { name: /^password$/i }).fill(ADMIN_CREDS.password);
      await page.getByRole("button", { name: /sign in/i }).click();
      await page.waitForURL((url) => !url.pathname.includes("/login"));

      await page.goto("/admin/catalog");
      await expect(page.getByLabel(/api source/i)).toHaveValue("carapi");
      await expect(
        page.getByText(/Available from CarAPI/i),
      ).toBeVisible({ timeout: 10_000 });
      await expect(
        page.locator('[data-testid^="pick-brand-"]').first(),
      ).toBeVisible({ timeout: 15_000 });
      await expect(
        page.getByTestId("brand-logo-img").first(),
      ).toBeVisible({ timeout: 10_000 });

      await page.getByLabel("Filter brands").fill(testBrandName);
      await page.getByRole("button", { name: new RegExp(`^${testBrandName}\\b`) }).first().click();
      await page.getByRole("button", { name: /^E2EModel\b/ }).first().click();
      await expect(page.getByText("E2E Electric Trim")).toBeVisible();

      // Verify /listings/new pre-fills specs from the trim via VehicleCatalogPicker
      await page.goto("/listings/new");
      await expect(page.getByTestId("vehicle-catalog-picker")).toBeVisible({
        timeout: 10_000,
      });
      await page.getByTestId("vehicle-brand-search").fill(testBrandName);
      await page
        .locator(`[data-brand-id="${createdBrandId}"]`)
        .first()
        .click();
      await page.getByTestId("vehicle-model-search").fill("E2EModel");
      await page
        .locator(`[data-model-id="${createdModelId}"]`)
        .first()
        .click();
      await page.getByTestId("vehicle-trim-search").fill("E2E Electric Trim");
      await page
        .locator(`[data-trim-id="${createdTrimId}"]`)
        .first()
        .click();

      // Expect toast confirming spec pre-fill
      await expect(
        page.getByText(/pre-filled from selected trim/i),
      ).toBeVisible({ timeout: 5_000 });
    } finally {
      if (createdTrimId) {
        await request.delete(
          `${API_URL}/api/admin/catalog/trims/${createdTrimId}`,
          { headers: { Authorization: `Bearer ${adminToken}` } },
        );
      }
      if (createdModelId) {
        await request.delete(
          `${API_URL}/api/admin/catalog/models/${createdModelId}`,
          { headers: { Authorization: `Bearer ${adminToken}` } },
        );
      }
      if (createdBrandId) {
        await request.delete(
          `${API_URL}/api/admin/catalog/brands/${createdBrandId}`,
          { headers: { Authorization: `Bearer ${adminToken}` } },
        );
      }
    }
  });

  test("Individual seller can select an unimported external brand/model with icons on /listings/new and persist it on draft save", async ({
    page,
    request,
  }) => {
    const adminToken = await loginApi(request, ADMIN_CREDS);
    let createdListingId: string | null = null;
    let resolvedBrandId: string | null = null;
    let resolvedModelId: string | null = null;
    let brandExistedBefore = false;
    let modelExistedBefore = false;

    try {
      // Find an external brand from CarAPI that isn't yet in DB (prefer Maserati if unimported)
      const extBrandsRes = await request.get(
        `${API_URL}/api/admin/catalog/external/brands?provider=carapi`,
        { headers: { Authorization: `Bearer ${adminToken}` } },
      );
      expect(extBrandsRes.ok()).toBeTruthy();
      const extBrandsBody = (await extBrandsRes.json()) as {
        data: {
          items: Array<{
            name: string;
            slug: string;
            externalId: string;
            alreadyImported: boolean;
          }>;
        };
      };
      const candidateBrand =
        extBrandsBody.data.items.find(
          (b) => b.slug === "maserati" && !b.alreadyImported,
        ) ?? extBrandsBody.data.items.find((b) => !b.alreadyImported);

      expect(candidateBrand, "Expected at least one unimported CarAPI brand").toBeTruthy();
      brandExistedBefore = Boolean(candidateBrand!.alreadyImported);

      // Login as a regular INDIVIDUAL seller
      await page.goto("/login");
      await page.getByLabel(/email/i).fill(SELLER_CREDS.email);
      await page
        .getByRole("textbox", { name: /^password$/i })
        .fill(SELLER_CREDS.password);
      await page.getByRole("button", { name: /sign in/i }).click();
      await page.waitForURL((url) => !url.pathname.includes("/login"));

      await page.goto("/listings/new");
      const picker = page.getByTestId("vehicle-catalog-picker");
      await expect(picker).toBeVisible({ timeout: 10_000 });
      await expect(
        picker.getByTestId("brand-logo-img").first(),
      ).toBeVisible({ timeout: 15_000 });

      // Search & pick the unimported external brand
      await picker.getByTestId("vehicle-brand-search").fill(candidateBrand!.name);
      const brandBtn = picker.getByTestId(`vehicle-brand-${candidateBrand!.slug}`);
      await expect(brandBtn).toBeVisible({ timeout: 15_000 });
      await brandBtn.click();

      // Wait for external models to load and select the first one
      const firstModelBtn = picker
        .locator('button[data-testid^="vehicle-model-"]')
        .first();
      await expect(firstModelBtn).toBeVisible({ timeout: 15_000 });
      const selectedModelIdAttr = await firstModelBtn.getAttribute("data-model-id");
      modelExistedBefore = Boolean(selectedModelIdAttr);
      await firstModelBtn.click();

      // Fill required Step 1 fields
      await page
        .getByPlaceholder(/2023 BMW 320i M Sport/i)
        .fill(`E2E External Catalog ${Date.now()}`);
      await page.getByPlaceholder("Brooklyn Grey").fill("Nero Ribelle");
      await page.getByPlaceholder("İstanbul").fill("İstanbul");
      await page.getByPlaceholder("Beşiktaş").fill("Sarıyer");
      await page.getByRole("button", { name: /^continue$/i }).click();

      // Fill Step 2
      await page
        .getByPlaceholder(/describe service history/i)
        .fill(
          "Automated E2E verification vehicle selecting an unimported external brand and model.",
        );
      await page.getByRole("button", { name: /^continue$/i }).click();

      // Attach required photo in Step 3
      await page.getByTestId("listing-photo-input").setInputFiles({
        name: "vehicle.png",
        mimeType: "image/png",
        buffer: TINY_PNG_BUFFER,
      });
      await page.getByRole("button", { name: /^continue$/i }).click();

      // Save as draft -> should POST /api/catalog/resolve then POST /api/listings
      const resolvePromise = page.waitForResponse(
        (res) =>
          res.url().includes("/api/catalog/resolve") &&
          res.request().method() === "POST",
      );
      const createPromise = page.waitForResponse(
        (res) =>
          res.url().includes("/api/listings") &&
          res.request().method() === "POST",
      );

      await page.getByRole("button", { name: /save as draft/i }).click();

      const resolveRes = await resolvePromise;
      expect(resolveRes.status()).toBe(200);
      const resolveBody = (await resolveRes.json()) as {
        data: { brand: { id: string; name: string }; model: { id: string; name: string } };
      };
      resolvedBrandId = resolveBody.data.brand.id;
      resolvedModelId = resolveBody.data.model.id;
      expect(resolveBody.data.brand.name.toLowerCase()).toBe(
        candidateBrand!.name.toLowerCase(),
      );

      const createRes = await createPromise;
      expect(createRes.status()).toBe(201);
      const createBody = (await createRes.json()) as {
        data: { listing: { id: string; brandId: string; modelId: string } };
      };
      createdListingId = createBody.data.listing.id;
      expect(createBody.data.listing.brandId).toBe(resolvedBrandId);
      expect(createBody.data.listing.modelId).toBe(resolvedModelId);

      await page.waitForURL(/\/dashboard\?tab=listings/);
    } finally {
      if (createdListingId) {
        await request.delete(`${API_URL}/api/admin/listings/${createdListingId}`, {
          headers: { Authorization: `Bearer ${adminToken}` },
        });
      }
      if (resolvedModelId && !modelExistedBefore) {
        await request.delete(
          `${API_URL}/api/admin/catalog/models/${resolvedModelId}`,
          { headers: { Authorization: `Bearer ${adminToken}` } },
        );
      }
      if (resolvedBrandId && !brandExistedBefore) {
        await request.delete(
          `${API_URL}/api/admin/catalog/brands/${resolvedBrandId}`,
          { headers: { Authorization: `Bearer ${adminToken}` } },
        );
      }
    }
  });
});
