import { expect, test } from "@playwright/test";

test("deployed booking renders the Google road-route map on mobile", async ({ page }, testInfo) => {
  test.skip(process.env.RUN_DEPLOYED_ROUTE_MAP_E2E !== "true", "Runs only against an explicitly selected deployed origin");
  test.skip(!testInfo.project.name.startsWith("mobile"), "The route-map release check is mobile-first");
  const providerErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" && /google|maps|referer|api key/i.test(message.text())) providerErrors.push(message.text());
  });
  await page.route("**/api/maps/places**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/maps/places") {
      const pickup = url.searchParams.get("input")?.toLowerCase().includes("bodija");
      return route.fulfill({ contentType: "application/json", body: JSON.stringify({ suggestions: [{ placeId: pickup ? "deployed-pickup" : "deployed-destination", description: pickup ? "Bodija Market, Ibadan" : "Ring Road, Ibadan", mainText: pickup ? "Bodija Market" : "Ring Road", secondaryText: "Ibadan, Oyo, Nigeria" }] }) });
    }
    const pickup = url.pathname.endsWith("deployed-pickup");
    return route.fulfill({ contentType: "application/json", body: JSON.stringify({ address: pickup ? "Bodija Market, Ibadan, Oyo" : "Ring Road, Ibadan, Oyo", coordinates: pickup ? { latitude: 7.43506, longitude: 3.9143089 } : { latitude: 7.3490349, longitude: 3.8627528 } }) });
  });
  await page.route("**/api/delivery/quotes", (route) => route.fulfill({ contentType: "application/json", body: JSON.stringify({ quoteId: "deployed-route-map", distanceMeters: 9_200, routePolyline: "_gri@_jeWnrBvvH", customerTotalKobo: 250000, currency: "NGN", includedCharges: [{ label: "Standard delivery", amountKobo: 250000 }], expiresAt: new Date(Date.now() + 600_000).toISOString() }) }));

  await page.goto("/book");
  await page.getByLabel("Where should we collect the parcel?").fill("Bodija");
  await page.getByRole("button", { name: /Bodija Market/ }).click();
  await page.getByLabel("Where should we deliver it?").fill("Ring Road");
  await page.getByRole("button", { name: /Ring Road/ }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Your name").fill("Route Map Test");
  await page.getByLabel("Your phone number").fill("08000000000");
  await page.getByLabel("Receiver's name").fill("Route Receiver");
  await page.getByLabel("Receiver's phone number").fill("08000000001");
  await page.getByRole("button", { name: "See my price" }).click();

  await expect(page.getByRole("heading", { name: "Your road route" })).toBeVisible();
  await expect(page.locator(".gm-style")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("The in-page map is unavailable")).toHaveCount(0);
  expect(providerErrors).toEqual([]);
  const widths = await page.evaluate(() => ({ viewport: window.innerWidth, document: document.documentElement.scrollWidth }));
  expect(widths.document).toBeLessThanOrEqual(widths.viewport);
});
