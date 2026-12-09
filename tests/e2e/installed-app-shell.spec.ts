import { expect, test } from "@playwright/test";

test("installed Android app manifest points to a mobile-safe shared login shell", async ({ page, request }, testInfo) => {
  test.skip(!testInfo.project.name.startsWith("mobile"), "The installed app shell is validated at Android mobile widths.");

  const manifestResponse = await request.get("/manifest.webmanifest");
  expect(manifestResponse.ok()).toBe(true);
  expect(await manifestResponse.json()).toMatchObject({
    id: "/",
    start_url: "/login",
    scope: "/",
    display: "standalone",
  });

  const response = await page.goto("/login");
  expect(response?.status()).toBeLessThan(400);
  await expect(page.getByRole("heading", { level: 1, name: "Log in to your account" })).toBeVisible();
  await expect(page.locator("[data-auth-card]").getByRole("img", { name: "Dovid Logistics" })).toBeVisible();

  const dimensions = await page.evaluate(() => ({
    viewport: window.innerWidth,
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
  }));
  expect(dimensions.viewport).toBe(testInfo.project.name === "mobile-375" ? 375 : 390);
  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport);
  expect(dimensions.body).toBeLessThanOrEqual(dimensions.viewport);

  await page.goto("/login?signedOut=1");
  await expect(page.getByRole("status")).toContainText("securely logged out");
  await expect(page.getByRole("button", { name: "Log in" })).toBeVisible();
});
