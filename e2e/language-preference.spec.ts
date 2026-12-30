import { expect, test } from "@playwright/test";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

test.describe("English ↔ Turkish Language Preference", () => {
  test.describe.configure({ mode: "serial" });

  test("OpenAPI documents LanguagePreference enum and languagePreference field", async ({
    request,
  }) => {
    const res = await request.get(`${API_URL}/api/docs.json`);
    expect(res.ok()).toBeTruthy();
    const spec = (await res.json()) as {
      components: {
        schemas: {
          LanguagePreference?: { enum?: string[] };
          UpdateProfileInput?: { properties?: Record<string, unknown> };
          AuthUserDto?: {
            required?: string[];
            properties?: Record<string, unknown>;
          };
        };
      };
    };

    expect(spec.components.schemas.LanguagePreference?.enum).toEqual([
      "EN",
      "TR",
    ]);
    expect(spec.components.schemas.UpdateProfileInput?.properties).toHaveProperty(
      "languagePreference",
    );
    expect(spec.components.schemas.AuthUserDto?.required).toContain(
      "languagePreference",
    );
    expect(spec.components.schemas.AuthUserDto?.properties).toHaveProperty(
      "languagePreference",
    );
  });

  test("unauthenticated homepage defaults to English", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(
      page.getByRole("link", { name: "Browse Cars" }).first(),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Dealerships" }).first(),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Sign In" })).toBeVisible();
  });

  test("user switches UI language between English and Turkish in Profile & Settings and preference persists", async ({
    page,
    request,
  }) => {
    const pageErrors: Error[] = [];
    page.on("pageerror", (error) => pageErrors.push(error));

    const uniqueEmail = `lang-e2e-${Date.now()}@example.com`;
    const password = "User123!";
    const regRes = await request.post(`${API_URL}/api/auth/register`, {
      data: {
        email: uniqueEmail,
        password,
        fullName: "Language Tester",
        role: "INDIVIDUAL",
      },
    });
    expect(regRes.status()).toBe(201);

    // Login as the isolated test user
    await page.goto("/login");
    await page.getByLabel(/email/i).fill(uniqueEmail);
    await page.getByRole("textbox", { name: /^password$/i }).fill(password);
    await page.getByRole("button", { name: /sign in/i }).click();
    await page.waitForURL((url) => !url.pathname.includes("/login"));

    // Open Profile & Settings tab
    await page.goto("/dashboard?tab=settings");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.getByTestId("flag-en")).toBeVisible();
    await expect(page.getByTestId("flag-tr")).toBeVisible();
    await expect(page.getByTestId("language-option-en")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(page.getByTestId("language-option-tr")).toHaveAttribute(
      "aria-pressed",
      "false",
    );

    // Switch to Turkish and verify PATCH /api/users/me
    const patchToTr = page.waitForResponse(
      (res) =>
        res.url().includes("/api/users/me") &&
        res.request().method() === "PATCH" &&
        res.status() === 200,
    );
    await page.getByTestId("language-option-tr").click();
    await patchToTr;

    // Verify Turkish UI immediately across dashboard, navbar, footer, html[lang]
    await expect(page.locator("html")).toHaveAttribute("lang", "tr");
    await expect(page.getByTestId("language-option-tr")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(
      page.getByRole("heading", { name: "Dil Tercihi" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Profil ve Ayarlar" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Araçları Keşfet" }).first(),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Galeriler" }).first(),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Aracını Sat" }).first(),
    ).toBeVisible();
    await expect(
      page.getByText("Dil tercihi Türkçe olarak kaydedildi."),
    ).toBeVisible();

    // Reload and confirm Turkish persists from backend + cache
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "tr");
    await expect(
      page.getByRole("heading", { name: "Dil Tercihi" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Araçları Keşfet" }).first(),
    ).toBeVisible();

    // Navigate to homepage & dealerships and confirm Turkish applies globally
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("lang", "tr");
    await expect(
      page.getByRole("link", { name: "Araçları Keşfet" }).first(),
    ).toBeVisible();
    await expect(
      page.getByText("Hayalinizdeki onaylı aracı tam şeffaflıkla bulun."),
    ).toBeVisible();

    await page.goto("/dealerships");
    await expect(page.locator("html")).toHaveAttribute("lang", "tr");
    await expect(
      page.getByRole("heading", { name: "MotorBay Galerileri" }),
    ).toBeVisible();

    // Return to Profile & Settings and switch back to English
    await page.goto("/dashboard?tab=settings");
    const patchToEn = page.waitForResponse(
      (res) =>
        res.url().includes("/api/users/me") &&
        res.request().method() === "PATCH" &&
        res.status() === 200,
    );
    await page.getByTestId("language-option-en").click();
    await patchToEn;

    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.getByTestId("language-option-en")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(
      page.getByRole("link", { name: "Browse Cars" }).first(),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Language Preference" }),
    ).toBeVisible();

    expect(pageErrors).toEqual([]);
  });
});
