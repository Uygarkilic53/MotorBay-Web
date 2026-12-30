import { expect, test } from "@playwright/test";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

function syntheticIp(): string {
  const oct3 = Math.floor(Math.random() * 200) + 1;
  const oct4 = Math.floor(Math.random() * 250) + 1;
  return `198.51.${oct3}.${oct4}`;
}

test.describe("MotorBay AI Copilot — End-to-End Flows & Mascot States", () => {
  test.describe.configure({ mode: "serial" });

  test("Guest teaser redirects via ?next= back to advert page and shows route-aware prompts", async ({
    page,
    request,
  }) => {
    // Grab a real published listing slug from the live API
    const listRes = await request.get(`${API_URL}/api/listings?limit=1`);
    expect(listRes.ok()).toBeTruthy();
    const listBody = (await listRes.json()) as {
      data: { items: Array<{ slug: string; title: string }> };
    };
    const firstListing = listBody.data.items[0];
    expect(firstListing).toBeTruthy();

    // Register a fresh test user
    const email = `ai-e2e-redirect-${Date.now()}@example.com`;
    const password = "User123!";
    const regRes = await request.post(`${API_URL}/api/auth/register`, {
      headers: { "X-Forwarded-For": syntheticIp() },
      data: {
        email,
        password,
        fullName: "AI Redirect Tester",
        role: "INDIVIDUAL",
      },
    });
    expect(regRes.status()).toBe(201);

    // Visit listing detail as guest -> open AI drawer -> verify locked mascot & teaser
    await page.goto(`/listings/${firstListing!.slug}`);
    await page.getByTestId("ai-chat-trigger").click();
    const drawer = page.getByRole("complementary", {
      name: /motorbay assistant/i,
    });
    await expect(drawer).toBeVisible();
    await expect(drawer.getByTestId("ai-guest-teaser")).toBeVisible();
    await expect(
      drawer.locator('[data-testid="ai-mascot"][data-mood="locked"]').first(),
    ).toBeVisible();

    // Click Sign In CTA -> login -> lands back on the exact listing page
    await drawer.getByTestId("ai-guest-signin").click();
    await expect(page).toHaveURL(/\/login\?next=/);
    await page.getByLabel(/email/i).fill(email);
    await page.getByRole("textbox", { name: /^password$/i }).fill(password);
    await page.getByRole("button", { name: /sign in/i }).click();
    await page.waitForURL(new RegExp(`/listings/${firstListing!.slug}`));

    // Re-open AI drawer as signed-in user -> verify idle mascot, quota pill, and listing-aware starter prompt
    await page.getByTestId("ai-chat-trigger").click();
    await expect(
      drawer.locator('[data-testid="ai-mascot"][data-mood="idle"]').first(),
    ).toBeVisible();
    await expect(drawer.getByTestId("ai-quota-badge")).toContainText("20/20");
    await expect(
      drawer.getByRole("button", { name: /summarize this car's tramer/i }),
    ).toBeVisible();
  });

  test("Situational mascot animations, rich vehicle cards, filter chip sync, sessionStorage, and 429 cooldown", async ({
    page,
    request,
  }) => {
    const listRes = await request.get(`${API_URL}/api/listings?limit=1`);
    expect(listRes.ok()).toBeTruthy();
    const listBody = (await listRes.json()) as {
      data: {
        items: Array<{
          id: string;
          slug: string;
          title: string;
          price: number;
          currency: string;
          year: number;
          mileage: number;
          fuelType: string;
          transmission: string;
          bodyType: string;
          city: string;
          district: string;
          brand: { name: string };
          model: { name: string };
        }>;
      };
    };
    const sample = listBody.data.items[0]!;

    // Register & log in fresh user via UI
    const email = `ai-e2e-ui-${Date.now()}@example.com`;
    const password = "User123!";
    const regRes = await request.post(`${API_URL}/api/auth/register`, {
      headers: { "X-Forwarded-For": syntheticIp() },
      data: {
        email,
        password,
        fullName: "AI UI Tester",
        role: "INDIVIDUAL",
      },
    });
    expect(regRes.status()).toBe(201);

    await page.goto("/login");
    await page.getByLabel(/email/i).fill(email);
    await page.getByRole("textbox", { name: /^password$/i }).fill(password);
    await page.getByRole("button", { name: /sign in/i }).click();
    await page.waitForURL((url) => !url.pathname.includes("/login"));

    await page.goto("/");

    // Intercept POST /api/ai/chat with a controlled 450ms delay so we can assert
    // thinking -> answering mascot transitions and rich card/chip rendering with ZERO Gemini quota burn.
    let callCount = 0;
    await page.route("**/api/ai/chat", async (route) => {
      callCount += 1;
      await new Promise((resolve) => setTimeout(resolve, 450));

      if (callCount === 1) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            data: {
              reply:
                "Here is a great **accident-free** match from live MotorBay inventory:\n- Transparent 0 TRY Tramer record\n- Ready for inspection on [Browse Hybrid Cars](/?fuelType=HYBRID&maxPrice=2500000)",
              provider: "gemini",
              ready: true,
              listings: [
                {
                  id: sample.id,
                  slug: sample.slug,
                  title: sample.title,
                  price: sample.price,
                  currency: sample.currency,
                  year: sample.year,
                  mileage: sample.mileage,
                  fuelType: sample.fuelType,
                  transmission: sample.transmission,
                  bodyType: sample.bodyType,
                  city: sample.city,
                  district: sample.district,
                  coverImageUrl: null,
                  brandName: sample.brand.name,
                  modelName: sample.model.name,
                  isFeatured: false,
                  isVerifiedDealer: true,
                  dealerName: "MotorBay Verified Gallery",
                  tramerRecordTry: 0,
                  isAccidentFree: true,
                },
              ],
              actions: [
                {
                  label: "Browse Hybrid < 2.5M TRY",
                  href: "/?fuelType=HYBRID&maxPrice=2500000",
                  kind: "filter",
                },
              ],
              quota: {
                tier: "FREE",
                minuteLimit: 4,
                minuteRemaining: 3,
                minuteResetSeconds: 59,
                dailyLimit: 20,
                dailyRemaining: 19,
                dailyResetSeconds: 86399,
              },
            },
          }),
        });
        return;
      }

      // 2nd call simulates 429 rate limit with Retry-After header
      await route.fulfill({
        status: 429,
        headers: {
          "Content-Type": "application/json",
          "Retry-After": "12",
          "Access-Control-Expose-Headers": "Retry-After",
        },
        body: JSON.stringify({
          success: false,
          error: {
            code: "RATE_LIMIT_EXCEEDED",
            message: "Too many AI messages right now (4/min). Please wait 12s.",
            details: [{ path: "quota", message: "minute" }],
          },
        }),
      });
    });

    await page.getByTestId("ai-chat-trigger").click();
    const drawer = page.getByRole("complementary", {
      name: /motorbay assistant/i,
    });
    const input = drawer.getByPlaceholder(/ask about cars/i);

    // 1. Typing triggers "typing" mascot mood
    await input.fill("Find an accident-free hybrid car under 2.5M TRY");
    await expect(
      drawer.locator('[data-testid="ai-mascot"][data-mood="typing"]').first(),
    ).toBeVisible();

    // 2. Submitting triggers "thinking" mascot mood -> then "answering" mood + rich card + action chip
    await input.press("Enter");
    await expect(
      drawer.locator('[data-testid="ai-mascot"][data-mood="thinking"]').first(),
    ).toBeVisible();

    await expect(drawer.getByTestId("ai-vehicle-card")).toBeVisible();
    await expect(drawer.getByTestId("ai-vehicle-card")).toContainText(
      sample.title,
    );
    await expect(
      drawer.locator('[data-testid="ai-mascot"][data-mood="answering"]').first(),
    ).toBeVisible();
    await expect(drawer.getByTestId("ai-quota-badge")).toContainText("19/20");

    // 3. Clicking the pre-filled filter chip updates `/` URL & MarketplaceHome filters immediately
    const filterChip = drawer.getByTestId("ai-action-chip", {
      exact: false,
    }).first();
    await filterChip.click();
    await expect(page).toHaveURL(/fuelType=HYBRID/);
    await expect(page).toHaveURL(/maxPrice=2500000/);

    // 4. Reload verifies sessionStorage persists conversation in the active tab
    await page.reload();
    await page.getByTestId("ai-chat-trigger").click();
    await expect(drawer.getByTestId("ai-vehicle-card")).toBeVisible();

    // 5. Simulated 429 triggers "cooldown" mascot mood, banner, and restores failed input text
    await input.fill("Second message triggering cooldown");
    await input.press("Enter");
    await expect(drawer.getByTestId("ai-cooldown-banner")).toBeVisible();
    await expect(
      drawer.locator('[data-testid="ai-mascot"][data-mood="cooldown"]').first(),
    ).toBeVisible();
    await expect(input).toHaveValue("Second message triggering cooldown");

    // 6. Clear chat removes history
    await drawer.getByRole("button", { name: /clear chat/i }).click();
    await expect(drawer.getByTestId("ai-vehicle-card")).toHaveCount(0);
  });

  test("Ask MotorBay Assistant launcher runs to hide in bottom-right corner (hands on edge, head to eye level) and runs back on Show", async ({
    page,
  }) => {
    await page.goto("/");
    await page.evaluate(() =>
      window.localStorage.removeItem("motorbay_ai_launcher_hidden_v1"),
    );
    await page.reload();

    const trigger = page.getByTestId("ai-chat-trigger");
    await expect(trigger).toBeVisible();
    await expect(trigger).toContainText("Ask MotorBay Assistant");

    // Click Hide -> full-body runner sprints rightward toward corner
    await page.getByTestId("ai-chat-hide").click();
    await expect(
      page.locator('[data-testid="ai-runner-mascot"][data-direction="right"]'),
    ).toBeVisible();

    // Settles into flush bottom-right corner peek with both hands on bottom edge
    const showBtn = page.getByTestId("ai-chat-show");
    await expect(showBtn).toBeVisible();
    await expect(
      showBtn.locator('[data-testid="ai-mascot"][data-mood="peeking"]'),
    ).toBeVisible();

    const bottomDelta = await showBtn.evaluate((el) => {
      const rect = el.getBoundingClientRect();
      return Math.abs(rect.bottom - window.innerHeight);
    });
    expect(bottomDelta).toBeLessThanOrEqual(1.5);

    // Reload keeps it tucked in the corner
    await page.reload();
    await expect(page.getByTestId("ai-chat-show")).toBeVisible();

    // Click peeking mascot / Show -> runs leftward from corner and fades smoothly back to normal
    await page.getByTestId("ai-chat-show").click();
    await expect(
      page.locator('[data-testid="ai-runner-mascot"][data-direction="left"]'),
    ).toBeVisible();

    await expect(
      page.locator('[data-testid="ai-chat-launcher"][data-phase="visible"]'),
    ).toBeVisible();
    await expect(page.getByTestId("ai-chat-trigger")).toContainText(
      "Ask MotorBay Assistant",
    );
  });
});
