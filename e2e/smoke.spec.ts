import { expect, test } from "@playwright/test";

test("homepage renders with MotorBay layout", async ({ page }) => {
  const pageErrors: Error[] = [];
  page.on("pageerror", (error) => pageErrors.push(error));

  const response = await page.goto("/");
  expect(response?.ok()).toBeTruthy();

  await expect(page).toHaveTitle(/MotorBay/i);
  await expect(page.locator("main")).toBeVisible();
  expect(pageErrors).toEqual([]);
});
