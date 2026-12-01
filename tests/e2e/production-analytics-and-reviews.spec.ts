import { expect, test } from "@playwright/test";

const measurementId = "G-3W49WMVR02";
const reviewUrl = "https://g.page/r/CdhsbZ4I1mdUECE/review";

test.beforeEach(() => {
  test.skip(!process.env.PLAYWRIGHT_BASE_URL, "Production integration checks require PLAYWRIGHT_BASE_URL");
});

test("GA4 waits for consent and records one page view per client navigation", async ({ page }) => {
  const measurementRequests: string[] = [];
  await page.route("https://www.googletagmanager.com/gtag/js**", async (route) => {
    measurementRequests.push(route.request().url());
    await route.fulfill({ contentType: "application/javascript", body: "" });
  });

  await page.goto("/");
  await expect(page.getByRole("button", { name: "Allow analytics" })).toBeVisible();
  expect(measurementRequests).toEqual([]);

  await page.getByRole("button", { name: "Allow analytics" }).click();
  await expect.poll(() => measurementRequests).toContainEqual(expect.stringContaining(`id=${measurementId}`));
  await expect.poll(async () => page.evaluate(() => {
    const entries = (window.dataLayer ?? []).map((entry) => Array.isArray(entry) ? entry : Array.from(entry as ArrayLike<unknown>));
    return entries.filter(([command, event]) => command === "event" && event === "page_view").length;
  })).toBe(0);

  await page.locator("footer").getByRole("link", { name: "Motorcycle dispatch", exact: true }).click();
  await expect(page).toHaveURL(/\/services#dispatch$/);
  await expect.poll(async () => page.evaluate(() => {
    const entries = (window.dataLayer ?? []).map((entry) => Array.isArray(entry) ? entry : Array.from(entry as ArrayLike<unknown>));
    return entries.filter(([command, event]) => command === "event" && event === "page_view").length;
  })).toBe(1);
});

test("Contact publishes the confirmed Google review destination securely", async ({ page }) => {
  await page.goto("/contact");
  const reviewLink = page.getByRole("link", { name: /Leave a Google Review/ });
  await expect(reviewLink).toHaveAttribute("href", reviewUrl);
  await expect(reviewLink).toHaveAttribute("target", "_blank");
  await expect(reviewLink).toHaveAttribute("rel", "noopener noreferrer");
});
