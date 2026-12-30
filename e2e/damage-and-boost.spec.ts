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

test.describe("Interactive Body Damage Inspection & Boost Payment Flow", () => {
  test.describe.configure({ mode: "serial" });

  test("OpenAPI documents publish-checkout, cancel-submission, verify-session, cancel-boost, and damage parts schema", async ({
    request,
  }) => {
    const res = await request.get(`${API_URL}/api/docs.json`);
    expect(res.ok()).toBeTruthy();
    const spec = (await res.json()) as {
      paths: Record<string, unknown>;
      components: {
        schemas: { DamageReport?: { properties?: Record<string, unknown> } };
      };
    };
    expect(spec.paths).toHaveProperty("/api/payments/publish-checkout");
    expect(spec.paths).toHaveProperty("/api/listings/{id}/cancel-submission");
    expect(spec.paths).toHaveProperty("/api/payments/verify-session");
    expect(spec.paths).toHaveProperty("/api/payments/cancel-boost");
    expect(spec.components.schemas.DamageReport?.properties).toHaveProperty(
      "parts",
    );
  });

  test("Body-type-aware damage modal marks panels with comments and displays on listing detail", async ({
    page,
    request,
  }) => {
    const pageErrors: Error[] = [];
    page.on("pageerror", (err) => pageErrors.push(err));

    const adminToken = await loginApi(request, ADMIN_CREDS);
    const stamp = Date.now();
    const title = `E2E Damage Map ${stamp}`;
    let createdListingId: string | null = null;

    try {
      await page.goto("/login");
      await page.getByLabel(/email/i).fill(SELLER_CREDS.email);
      await page
        .getByRole("textbox", { name: /^password$/i })
        .fill(SELLER_CREDS.password);
      await page.getByRole("button", { name: /sign in/i }).click();
      await page.waitForURL((url) => !url.pathname.includes("/login"));

      await page.goto("/listings/new");

      // Step 1: Vehicle info via VehicleCatalogPicker
      const firstBrandBtn = page
        .locator('button[data-testid^="vehicle-brand-"]')
        .first();
      await expect(firstBrandBtn).toBeVisible({ timeout: 10_000 });
      await firstBrandBtn.click();
      const firstModelBtn = page
        .locator('button[data-testid^="vehicle-model-"]')
        .first();
      await expect(firstModelBtn).toBeVisible({ timeout: 10_000 });
      await firstModelBtn.click();

      await page
        .getByPlaceholder(/2023 BMW 320i M Sport/i)
        .fill(title);
      await page.getByPlaceholder("Brooklyn Grey").fill("Glacier White");
      await page.getByPlaceholder("İstanbul").fill("İstanbul");
      await page.getByPlaceholder("Beşiktaş").fill("Kadıköy");
      await page.getByRole("button", { name: /^continue$/i }).click();

      // Step 2: Check COUPE first (11 parts, no rear doors)
      const step2Selects = page.locator("select");
      await step2Selects.nth(2).selectOption("COUPE");
      await page
        .getByPlaceholder(/describe service history/i)
        .fill(
          "Full service history vehicle used to verify the interactive body damage inspection modal.",
        );
      await page.getByRole("button", { name: /^continue$/i }).click();

      // Step 3: Open modal for COUPE and verify rear doors absent
      await page
        .getByRole("button", { name: /select body parts & damage/i })
        .click();
      const modal = page.getByRole("dialog", {
        name: /car body & paint inspection/i,
      });
      await expect(modal).toBeVisible();
      await expect(modal.locator('[data-part-id="rear_left_door"]')).toHaveCount(0);
      await expect(modal.locator('[data-part-id="hood"]')).toHaveCount(1);
      await modal.getByRole("button", { name: /^cancel$/i }).click();

      // Switch to PICKUP and verify Cargo Bed & Tailgate appear
      await page.getByRole("button", { name: /^back$/i }).click();
      await page.locator("select").nth(2).selectOption("PICKUP");
      await page.getByRole("button", { name: /^continue$/i }).click();
      await page
        .getByRole("button", { name: /select body parts & damage/i })
        .click();
      await expect(modal.locator('[data-part-id="cargo_bed"]')).toHaveCount(1);
      await expect(modal.locator('[data-part-id="tailgate"]')).toHaveCount(1);
      await modal.getByRole("button", { name: /^cancel$/i }).click();

      // Switch to SEDAN and mark panels with colors & comments
      await page.getByRole("button", { name: /^back$/i }).click();
      await page.locator("select").nth(2).selectOption("SEDAN");
      await page.getByRole("button", { name: /^continue$/i }).click();

      await page
        .getByRole("button", { name: /select body parts & damage/i })
        .click();
      await expect(modal.locator('[data-part-id="rear_left_door"]')).toHaveCount(1);

      // Hood -> Painted (blue)
      await modal.locator('[data-part-id="hood"]').click();
      await modal.getByRole("button", { name: /^Painted\b/i }).click();
      await modal
        .getByLabel(/note for hood/i)
        .fill("Stone chip full repaint at dealer.");

      // Front Left Door -> Replaced (green)
      await modal.locator('[data-part-id="front_left_door"]').click();
      await modal.getByRole("button", { name: /^Replaced\b/i }).click();
      await modal
        .getByLabel(/note for front left door/i)
        .fill("OEM door replaced in 2023.");

      // Rear Left Fender -> Fixed (gray)
      await modal.locator('[data-part-id="rear_left_fender"]').click();
      await modal.getByRole("button", { name: /^Fixed\b/i }).click();
      await modal
        .getByLabel(/note for rear left fender/i)
        .fill("Paintless dent repair.");

      // Rear Bumper -> Damaged (red)
      await modal.locator('[data-part-id="rear_bumper"]').click();
      await modal.getByRole("button", { name: /^Damaged\b/i }).click();
      await modal
        .getByLabel(/note for rear bumper/i)
        .fill("Light parking scratch on lower corner.");

      await modal.getByRole("button", { name: /save inspection/i }).click();
      await expect(modal).toBeHidden();

      // Step 3 shows 4 marked parts
      await expect(
        page.getByRole("button", { name: /edit body inspection \(4 marked\)/i }),
      ).toBeVisible();
      await expect(
        page.getByText("Stone chip full repaint at dealer.", { exact: true }),
      ).toBeVisible();

      // Attach required vehicle photo before advancing to Step 4
      await page.getByTestId("listing-photo-input").setInputFiles({
        name: "vehicle.png",
        mimeType: "image/png",
        buffer: TINY_PNG_BUFFER,
      });

      // Go to Step 4 & verify checkout summary (₺200 TRY base), mock publish-checkout redirect to dashboard
      await page.getByRole("button", { name: /^continue$/i }).click();
      await expect(page.getByText(/4 part\(s\) marked/i)).toBeVisible();
      await expect(page.getByText(/₺200 TRY/).first()).toBeVisible();

      await page.route("**/api/payments/publish-checkout", async (route) => {
        await route.fulfill({
          status: 201,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            data: {
              freeSubmission: false,
              sessionId: "cs_test_damage_publish",
              url: "http://localhost:3000/dashboard?tab=listings",
              listingStatus: "DRAFT",
              totalAmountTry: 200,
            },
          }),
        });
      });

      const createResponsePromise = page.waitForResponse(
        (res) =>
          res.url().includes("/api/listings") &&
          res.request().method() === "POST",
      );
      await page
        .getByRole("button", {
          name: /(pay ₺200 & publish|submit for review \(free\))/i,
        })
        .click();
      const createRes = await createResponsePromise;
      expect(createRes.status()).toBe(201);
      const createdBody = (await createRes.json()) as {
        data: { listing: { id: string; slug: string } };
      };
      createdListingId = createdBody.data.listing.id;
      const slug = createdBody.data.listing.slug;

      await page.waitForURL(/\/dashboard\?tab=listings/);

      // Approve listing as admin so it is publicly visible on SSR detail page
      const approveRes = await request.patch(
        `${API_URL}/api/admin/listings/${createdListingId}/status`,
        {
          headers: { Authorization: `Bearer ${adminToken}` },
          data: { status: "PUBLISHED" },
        },
      );
      expect(approveRes.ok()).toBeTruthy();

      // View listing detail page and confirm diagram + comments render
      await page.goto(`/listings/${slug}`);
      const main = page.locator("main");
      await expect(
        main.getByRole("heading", { name: /paint & damage report/i }),
      ).toBeVisible();
      await expect(
        main.locator('[data-part-id="hood"][data-condition="PAINTED"]'),
      ).toBeVisible();
      await expect(
        main.locator('[data-part-id="front_left_door"][data-condition="REPLACED"]'),
      ).toBeVisible();
      await expect(
        main.locator('[data-part-id="rear_left_fender"][data-condition="FIXED"]'),
      ).toBeVisible();
      await expect(
        main.locator('[data-part-id="rear_bumper"][data-condition="DAMAGED"]'),
      ).toBeVisible();
      await expect(
        main.getByText("Stone chip full repaint at dealer.", { exact: true }),
      ).toBeVisible();
      await expect(
        main.getByText("OEM door replaced in 2023.", { exact: true }),
      ).toBeVisible();
      await expect(
        main.getByText("Paintless dent repair.", { exact: true }),
      ).toBeVisible();
      await expect(
        main.getByText("Light parking scratch on lower corner.", {
          exact: true,
        }),
      ).toBeVisible();
      expect(pageErrors).toEqual([]);
    } finally {
      if (createdListingId) {
        await request.delete(`${API_URL}/api/admin/listings/${createdListingId}`, {
          headers: { Authorization: `Bearer ${adminToken}` },
        });
      }
    }
  });

  test("Boost payment flow saves draft before checkout, returns to Step 4 on cancel, and verifies session on success", async ({
    page,
    request,
  }) => {
    const sellerToken = await loginApi(request, SELLER_CREDS);
    const adminToken = await loginApi(request, ADMIN_CREDS);
    let createdDraftId: string | null = null;

    try {
      await page.goto("/login");
      await page.getByLabel(/email/i).fill(SELLER_CREDS.email);
      await page
        .getByRole("textbox", { name: /^password$/i })
        .fill(SELLER_CREDS.password);
      await page.getByRole("button", { name: /sign in/i }).click();
      await page.waitForURL((url) => !url.pathname.includes("/login"));

      // Capture publish checkout payload and simulate Stripe cancelling back to Step 4
      let capturedPublishPayload: Record<string, unknown> | null = null;
      await page.route("**/api/payments/publish-checkout", async (route) => {
        capturedPublishPayload = route.request().postDataJSON() as Record<
          string,
          unknown
        >;
        const listingId = String(capturedPublishPayload.listingId);
        await route.fulfill({
          status: 201,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            data: {
              freeSubmission: false,
              sessionId: "cs_test_wizard_cancel",
              url: `http://localhost:3000/listings/new?step=4&listingId=${listingId}&payment=cancelled`,
              listingStatus: "DRAFT",
              totalAmountTry: 699,
            },
          }),
        });
      });

      await page.goto("/listings/new");
      const firstBrandBtn = page
        .locator('button[data-testid^="vehicle-brand-"]')
        .first();
      await expect(firstBrandBtn).toBeVisible({ timeout: 10_000 });
      await firstBrandBtn.click();
      const firstModelBtn = page
        .locator('button[data-testid^="vehicle-model-"]')
        .first();
      await expect(firstModelBtn).toBeVisible({ timeout: 10_000 });
      await firstModelBtn.click();
      await page
        .getByPlaceholder(/2023 BMW 320i M Sport/i)
        .fill(`E2E Boost Draft ${Date.now()}`);
      await page.getByPlaceholder("Brooklyn Grey").fill("Obsidian Black");
      await page.getByPlaceholder("İstanbul").fill("İstanbul");
      await page.getByPlaceholder("Beşiktaş").fill("Beşiktaş");
      await page.getByRole("button", { name: /^continue$/i }).click();

      await page
        .getByPlaceholder(/describe service history/i)
        .fill(
          "Automated E2E verification vehicle for Stripe boost checkout recovery flow.",
        );
      await page.getByRole("button", { name: /^continue$/i }).click();
      await page.getByTestId("listing-photo-input").setInputFiles({
        name: "vehicle.png",
        mimeType: "image/png",
        buffer: TINY_PNG_BUFFER,
      });
      await page.getByRole("button", { name: /^continue$/i }).click();

      // Enable 7-Day Boost (total becomes ₺699 TRY) and click Pay ₺699 & Publish
      await page
        .getByRole("checkbox", { name: /7-day featured listing boost/i })
        .check();

      const createPromise = page.waitForResponse(
        (res) =>
          res.url().includes("/api/listings") &&
          res.request().method() === "POST",
      );
      await page
        .getByRole("button", { name: /pay ₺(499|699) & publish/i })
        .click();

      const createRes = await createPromise;
      expect(createRes.status()).toBe(201);
      const createdPayload = createRes.request().postDataJSON() as {
        status: string;
      };
      // Must be saved as DRAFT during Stripe checkout
      expect(createdPayload.status).toBe("DRAFT");
      const createdBody = (await createRes.json()) as {
        data: { listing: { id: string } };
      };
      createdDraftId = createdBody.data.listing.id;

      // Redirected back to Step 4 with failure banner
      await page.waitForURL(new RegExp(`step=4&listingId=${createdDraftId}`));
      expect(capturedPublishPayload).toMatchObject({
        listingId: createdDraftId,
        includeBoost: true,
        source: "wizard",
        mode: "publish",
      });
      await expect(
        page.getByRole("alert").getByText(/payment not completed/i),
      ).toBeVisible({ timeout: 10_000 });

      // Test verify-session call when redirected to dashboard on success
      let verifyCalledWith: string | null = null;
      await page.route("**/api/payments/verify-session", async (route) => {
        const body = route.request().postDataJSON() as { sessionId: string };
        verifyCalledWith = body.sessionId;
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            data: {
              status: "succeeded",
              type: "LISTING_PUBLISH_AND_BOOST",
              listingId: createdDraftId,
              isFeatured: false,
              featuredUntil: null,
              expiresAt: null,
              pendingFeaturedBoost: true,
              listingStatus: "PENDING",
              source: "wizard",
              mode: "publish",
            },
          }),
        });
      });

      await page.goto(
        "/dashboard?tab=listings&payment=publish_success&session_id=cs_test_ok_123",
      );
      await expect
        .poll(() => verifyCalledWith, { timeout: 10_000 })
        .toBe("cs_test_ok_123");
      await expect(
        page.getByText(/7-day featured boost queued/i),
      ).toBeVisible({ timeout: 10_000 });
    } finally {
      if (createdDraftId) {
        await request.delete(`${API_URL}/api/admin/listings/${createdDraftId}`, {
          headers: { Authorization: `Bearer ${adminToken}` },
        });
      }
      void sellerToken;
    }
  });

  test("Requires at least one vehicle photo in wizard Step 3 and blocks 0-photo publish-checkout on API", async ({
    page,
    request,
  }) => {
    const sellerToken = await loginApi(request, SELLER_CREDS);
    const adminToken = await loginApi(request, ADMIN_CREDS);
    let draftId: string | null = null;

    try {
      // 1) Backend API rejects publish-checkout on a 0-photo draft
      const brandsRes = await request.get(`${API_URL}/api/catalog/brands`);
      const brandsBody = (await brandsRes.json()) as {
        data: { brands: Array<{ id: string }> };
      };
      const brandId = brandsBody.data.brands[0]!.id;
      const modelsRes = await request.get(
        `${API_URL}/api/catalog/brands/${brandId}/models`,
      );
      const modelsBody = (await modelsRes.json()) as {
        data: { models: Array<{ id: string }> };
      };
      const modelId = modelsBody.data.models[0]!.id;

      const createRes = await request.post(`${API_URL}/api/listings`, {
        headers: { Authorization: `Bearer ${sellerToken}` },
        data: {
          brandId,
          modelId,
          title: `E2E No Photo Validation ${Date.now()}`,
          description:
            "Draft listing created without photos to verify server-side photo-required validation.",
          price: 1200000,
          currency: "TRY",
          year: 2022,
          mileage: 15000,
          fuelType: "GASOLINE",
          transmission: "AUTOMATIC",
          bodyType: "SEDAN",
          color: "White",
          city: "İstanbul",
          district: "Kadıköy",
          features: {},
          damageReport: {
            tramerRecordTry: 0,
            paintedParts: [],
            replacedParts: [],
            summary: "",
          },
          status: "DRAFT",
        },
      });
      expect(createRes.status()).toBe(201);
      draftId = ((await createRes.json()) as { data: { listing: { id: string } } })
        .data.listing.id;

      const publishRes = await request.post(
        `${API_URL}/api/payments/publish-checkout`,
        {
          headers: { Authorization: `Bearer ${sellerToken}` },
          data: {
            listingId: draftId,
            includeBoost: false,
            source: "dashboard",
            mode: "publish",
          },
        },
      );
      expect(publishRes.status()).toBe(400);
      const publishBody = (await publishRes.json()) as {
        success: false;
        error: { code: string };
      };
      expect(publishBody.error.code).toBe("LISTING_IMAGES_REQUIRED");

      // 2) UI blocks advancing past Step 3 without a photo, then allows after uploading one
      await page.goto("/login");
      await page.getByLabel(/email/i).fill(SELLER_CREDS.email);
      await page
        .getByRole("textbox", { name: /^password$/i })
        .fill(SELLER_CREDS.password);
      await page.getByRole("button", { name: /sign in/i }).click();
      await page.waitForURL((url) => !url.pathname.includes("/login"));

      await page.goto("/listings/new");
      const firstBrandBtn = page
        .locator('button[data-testid^="vehicle-brand-"]')
        .first();
      await expect(firstBrandBtn).toBeVisible({ timeout: 10_000 });
      await firstBrandBtn.click();
      const firstModelBtn = page
        .locator('button[data-testid^="vehicle-model-"]')
        .first();
      await expect(firstModelBtn).toBeVisible({ timeout: 10_000 });
      await firstModelBtn.click();

      await page
        .getByPlaceholder(/2023 BMW 320i M Sport/i)
        .fill(`E2E Wizard Photo Gate ${Date.now()}`);
      await page.getByPlaceholder("Brooklyn Grey").fill("Silver");
      await page.getByPlaceholder("İstanbul").fill("İstanbul");
      await page.getByPlaceholder("Beşiktaş").fill("Şişli");
      await page.getByRole("button", { name: /^continue$/i }).click();

      await page
        .getByPlaceholder(/describe service history/i)
        .fill(
          "Testing that Step 3 requires at least one uploaded vehicle photo before continuing.",
        );
      await page.getByRole("button", { name: /^continue$/i }).click();

      // Try advancing with 0 photos
      await page.getByRole("button", { name: /^continue$/i }).click();
      await expect(
        page.getByText(/Please upload at least one vehicle photo/i),
      ).toBeVisible({ timeout: 5_000 });
      await expect(
        page.getByRole("heading", { name: /3\. Photos & Damage/i }),
      ).toBeVisible();

      // Attach a photo and advance to Step 4
      await page.getByTestId("listing-photo-input").setInputFiles({
        name: "vehicle.png",
        mimeType: "image/png",
        buffer: TINY_PNG_BUFFER,
      });
      await page.getByRole("button", { name: /^continue$/i }).click();
      await expect(
        page.getByRole("heading", { name: /4\. Review, Boost & Publish/i }),
      ).toBeVisible();
    } finally {
      if (draftId) {
        await request.delete(`${API_URL}/api/admin/listings/${draftId}`, {
          headers: { Authorization: `Bearer ${adminToken}` },
        });
      }
    }
  });
});
