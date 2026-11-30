import { expect, test } from "@playwright/test";

test("deployed public navigation and route review remain clear on a slow mobile connection", async ({ page }, testInfo) => {
  test.skip(process.env.RUN_DEPLOYED_SLOW_NETWORK_E2E !== "true", "Runs only against an explicitly selected deployed origin");
  test.skip(!testInfo.project.name.startsWith("mobile"), "The constrained-network release check is mobile-first");
  test.setTimeout(180_000);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 400,
    downloadThroughput: 750 * 1024 / 8,
    uploadThroughput: 250 * 1024 / 8,
    connectionType: "cellular3g",
  });
  const runtimeErrors: string[] = [];
  page.on("pageerror", (error) => runtimeErrors.push(error.message));

  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.locator('summary[aria-label="Site navigation"]').click();
  await expect(page.getByRole("dialog", { name: "Site menu" })).toBeVisible();
  await page.getByRole("link", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole("heading", { name: "Log in to your account" })).toBeVisible();

  await page.route("https://maps.googleapis.com/maps/api/js**", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1_000));
    await route.continue();
  });
  await page.route("**/api/maps/places**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/maps/places") {
      const pickup = url.searchParams.get("input")?.toLowerCase().includes("bodija");
      return route.fulfill({ contentType: "application/json", body: JSON.stringify({ suggestions: [{ placeId: pickup ? "slow-pickup" : "slow-destination", description: pickup ? "Bodija Market, Ibadan" : "Ring Road, Ibadan", mainText: pickup ? "Bodija Market" : "Ring Road", secondaryText: "Ibadan, Oyo, Nigeria" }] }) });
    }
    const pickup = url.pathname.endsWith("slow-pickup");
    return route.fulfill({ contentType: "application/json", body: JSON.stringify({ address: pickup ? "Bodija Market, Ibadan, Oyo" : "Ring Road, Ibadan, Oyo", coordinates: pickup ? { latitude: 7.43506, longitude: 3.9143089 } : { latitude: 7.3490349, longitude: 3.8627528 } }) });
  });
  await page.route("**/api/delivery/quotes", (route) => route.fulfill({ contentType: "application/json", body: JSON.stringify({ quoteId: "slow-route-map", distanceMeters: 9_200, routePolyline: "_gri@_jeWnrBvvH", customerTotalKobo: 250000, currency: "NGN", includedCharges: [{ label: "Standard delivery", amountKobo: 250000 }], expiresAt: new Date(Date.now() + 600_000).toISOString() }) }));

  await page.goto("/book", { waitUntil: "domcontentloaded" });
  const pickupAddress = page.getByLabel("Where should we collect the parcel?");
  await expect(pickupAddress).toBeEnabled({ timeout: 45_000 });
  await pickupAddress.fill("Bodija");
  await page.getByRole("button", { name: /Bodija Market/ }).click();
  await page.getByLabel("Where should we deliver it?").fill("Ring Road");
  await page.getByRole("button", { name: /Ring Road/ }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Your name").fill("Slow Network Test");
  await page.getByLabel("Your phone number").fill("08000000000");
  await page.getByLabel("Receiver's name").fill("Route Receiver");
  await page.getByLabel("Receiver's phone number").fill("08000000001");
  await page.getByRole("button", { name: "See my price" }).click();
  await expect(page.getByText("Loading your route map…")).toBeVisible();
  await expect(page.locator(".gm-style")).toBeVisible({ timeout: 45_000 });
  await expect(page.getByRole("link", { name: "Open full route in Google Maps" })).toBeVisible();
  await expect(page.getByText(/2,500/).first()).toBeVisible();
  const widths = await page.evaluate(() => ({ viewport: window.innerWidth, document: document.documentElement.scrollWidth }));
  expect(widths.document).toBeLessThanOrEqual(widths.viewport);
  expect(runtimeErrors).toEqual([]);
});
