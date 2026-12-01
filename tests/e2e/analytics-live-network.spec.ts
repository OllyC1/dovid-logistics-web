import { expect, test, type Page } from "@playwright/test";

const googleRequestPattern = /google-analytics\.com|googletagmanager\.com|googleadservices\.com|doubleclick\.net/;
const collectionPattern = /google-analytics\.com\/g\/collect/;
const consentKey = "dovid-analytics-consent-v1";

type GoogleTraffic = {
  requests: string[];
  responses: Array<{ status: number; url: string }>;
};

test.beforeEach(() => {
  test.skip(!process.env.PLAYWRIGHT_BASE_URL, "Live analytics checks require PLAYWRIGHT_BASE_URL");
});

function captureGoogleTraffic(page: Page): GoogleTraffic {
  const traffic: GoogleTraffic = { requests: [], responses: [] };
  page.on("request", (request) => {
    if (googleRequestPattern.test(request.url())) traffic.requests.push(request.url());
  });
  page.on("response", (response) => {
    if (googleRequestPattern.test(response.url())) traffic.responses.push({ status: response.status(), url: response.url() });
  });
  return traffic;
}

function pageViewRequests(traffic: GoogleTraffic) {
  return traffic.requests.filter((url) => collectionPattern.test(url) && new URL(url).searchParams.get("en") === "page_view");
}

function reportPageViewTraffic(traffic: GoogleTraffic) {
  return pageViewRequests(traffic).map((url) => {
    const request = new URL(url);
    const response = traffic.responses.find((entry) => entry.url === url);
    return {
      endpoint: `${request.origin}${request.pathname}`,
      measurementId: request.searchParams.get("tid"),
      event: request.searchParams.get("en"),
      pageLocation: request.searchParams.get("dl"),
      status: response?.status ?? null,
    };
  });
}

async function dataLayerCommands(page: Page) {
  return page.evaluate(() => (window.dataLayer ?? []).flatMap((entry) => {
    if (Array.isArray(entry)) return [entry];
    if (entry && typeof entry === "object" && "length" in entry) return [Array.from(entry as ArrayLike<unknown>)];
    return [];
  }));
}

test("fresh acceptance configures consent before GA4 and transmits one page view per route", async ({ page }) => {
  const traffic = captureGoogleTraffic(page);
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Allow analytics" })).toBeVisible();
  expect(traffic.requests).toEqual([]);
  expect(await dataLayerCommands(page)).toContainEqual(["consent", "default", {
    analytics_storage: "denied",
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
  }]);

  await page.getByRole("button", { name: "Allow analytics" }).click();
  await expect.poll(() => pageViewRequests(traffic).length, { timeout: 20_000 }).toBe(1);
  const commands = await dataLayerCommands(page);
  const commandNames = commands.map(([command]) => command);
  expect(commandNames.indexOf("consent")).toBeLessThan(commandNames.indexOf("js"));
  expect(commandNames.indexOf("js")).toBeLessThan(commandNames.indexOf("config"));
  expect(commandNames.indexOf("event")).toBe(-1);
  expect(commands).toContainEqual(["consent", "update", {
    analytics_storage: "granted",
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
  }]);
  expect(commands).toContainEqual(["config", "G-3W49WMVR02", {
    anonymize_ip: true,
    allow_google_signals: false,
    page_location: "https://dovidlogistics.com/",
    page_path: "/",
    send_page_view: false,
  }]);
  await expect.poll(() => traffic.responses.filter(({ url }) => collectionPattern.test(url)).map(({ status }) => status), { timeout: 20_000 }).toContain(204);
  expect(traffic.requests.some((url) => /googleadservices\.com|doubleclick\.net/.test(url))).toBe(false);

  await page.locator("footer").getByRole("link", { name: "Motorcycle dispatch", exact: true }).click();
  await expect(page).toHaveURL(/\/services#dispatch$/);
  await expect.poll(() => pageViewRequests(traffic).length, { timeout: 20_000 }).toBe(2);
  await page.waitForTimeout(1_000);
  expect(pageViewRequests(traffic)).toHaveLength(2);
  const navigationCommands = await dataLayerCommands(page);
  expect(navigationCommands.findIndex(([command]) => command === "config")).toBeLessThan(
    navigationCommands.findIndex(([command]) => command === "event"),
  );
  const report = reportPageViewTraffic(traffic);
  expect(report.map(({ measurementId }) => measurementId)).toEqual(["G-3W49WMVR02", "G-3W49WMVR02"]);
  expect(report.map(({ status }) => status)).toEqual([204, 204]);
  console.log("GA4 live network evidence", JSON.stringify(report));
});

test("fresh rejection sends no Google script or analytics collection request", async ({ page }) => {
  const traffic = captureGoogleTraffic(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Decline" }).click();
  await page.waitForTimeout(3_000);
  expect(traffic.requests).toEqual([]);
  expect(await dataLayerCommands(page)).toContainEqual(["consent", "update", {
    analytics_storage: "denied",
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
  }]);
});

test("withdrawing consent blocks subsequent navigation measurement", async ({ page }) => {
  const traffic = captureGoogleTraffic(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Allow analytics" }).click();
  await expect.poll(() => pageViewRequests(traffic).length, { timeout: 20_000 }).toBe(1);
  await page.getByRole("button", { name: "Cookie settings" }).click();
  await Promise.all([
    page.waitForEvent("framenavigated"),
    page.getByRole("button", { name: "Decline" }).click(),
  ]);
  await page.waitForLoadState("load");
  const collectionCountAfterWithdrawal = traffic.requests.filter((url) => collectionPattern.test(url)).length;
  await page.locator("footer").getByRole("link", { name: "Motorcycle dispatch", exact: true }).click();
  await expect(page).toHaveURL(/\/services#dispatch$/);
  await page.waitForTimeout(3_000);
  expect(pageViewRequests(traffic)).toHaveLength(1);
  expect(traffic.requests.filter((url) => collectionPattern.test(url))).toHaveLength(collectionCountAfterWithdrawal);
});

test("returning consent preferences are applied before measurement", async ({ page }) => {
  const traffic = captureGoogleTraffic(page);
  await page.addInitScript(({ key }) => localStorage.setItem(key, "granted"), { key: consentKey });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Allow analytics" })).toHaveCount(0);
  await expect.poll(() => pageViewRequests(traffic).length, { timeout: 20_000 }).toBe(1);
  expect(await dataLayerCommands(page)).toContainEqual(["consent", "update", {
    analytics_storage: "granted",
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
  }]);
});

test("returning rejection keeps Google measurement unloaded", async ({ page }) => {
  const traffic = captureGoogleTraffic(page);
  await page.addInitScript(({ key }) => localStorage.setItem(key, "denied"), { key: consentKey });
  await page.goto("/");
  await page.waitForTimeout(3_000);
  await expect(page.getByRole("button", { name: "Allow analytics" })).toHaveCount(0);
  expect(traffic.requests).toEqual([]);
});
