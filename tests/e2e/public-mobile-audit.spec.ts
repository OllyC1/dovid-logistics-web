import { expect, test } from "@playwright/test";

const publicPages = [
  "/",
  "/about",
  "/services",
  "/how-it-works",
  "/pricing",
  "/locations/ibadan",
  "/business",
  "/contact",
  "/faq",
  "/track",
  "/book",
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/auth/complete",
  "/privacy",
  "/terms",
  "/cookies",
] as const;

for (const path of publicPages) {
  test(`${path} is usable on a priority mobile viewport`, async ({ page }, testInfo) => {
    test.skip(!testInfo.project.name.startsWith("mobile"), "This audit is intentionally mobile-first.");
    const runtimeErrors: string[] = [];
    const failedResources: string[] = [];
    page.on("pageerror", (error) => runtimeErrors.push(error.message));
    page.on("requestfailed", (request) => {
      const errorText = request.failure()?.errorText ?? "failed";
      // Next.js redirects and client navigations deliberately cancel the old
      // document or chunk. Chromium reports that cancellation as ERR_ABORTED;
      // it is not a failed resource on the page that ultimately rendered.
      if (errorText === "net::ERR_ABORTED") return;
      failedResources.push(`${request.method()} ${new URL(request.url()).pathname}: ${errorText}`);
    });

    const response = await page.goto(path, { waitUntil: "networkidle" });
    expect(response?.ok(), `${path} should return a successful document response`).toBe(true);
    expect(response?.headers()["content-security-policy"], `${path} should include the structural CSP`).toContain("frame-ancestors 'none'");
    await expect(page.locator("main")).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    const audit = await page.evaluate(() => {
      const ids = [...document.querySelectorAll<HTMLElement>("[id]")].map((element) => element.id).filter(Boolean);
      const duplicateIds = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
      const undersizedInteractiveControls = [...document.querySelectorAll<HTMLElement>("button, input, select, textarea, [role='button'], nav a[href], footer a[href]")]
        .filter((element) => {
          const target = element instanceof HTMLInputElement && ["checkbox", "radio"].includes(element.type)
            ? element.closest<HTMLElement>("label") ?? element.labels?.item(0) ?? element
            : element;
          const style = getComputedStyle(target);
          if (style.display === "none" || style.visibility === "hidden") return false;
          const box = target.getBoundingClientRect();
          if (!box.width || !box.height) return false;
          return box.width < 40 || box.height < 40;
        })
        .map((element) => {
          const target = element instanceof HTMLInputElement && ["checkbox", "radio"].includes(element.type)
            ? element.closest<HTMLElement>("label") ?? element.labels?.item(0) ?? element
            : element;
          const box = target.getBoundingClientRect();
          return { tag: element.tagName, text: element.getAttribute("aria-label") ?? target.textContent?.trim().slice(0, 50) ?? "", width: Math.round(box.width), height: Math.round(box.height) };
        });
      return {
        viewportWidth: window.innerWidth,
        documentWidth: document.documentElement.scrollWidth,
        bodyWidth: document.body.scrollWidth,
        duplicateIds,
        undersizedInteractiveControls,
      };
    });

    expect(audit.documentWidth, `${path} document should not overflow horizontally`).toBeLessThanOrEqual(audit.viewportWidth);
    expect(audit.bodyWidth, `${path} body should not overflow horizontally`).toBeLessThanOrEqual(audit.viewportWidth);
    expect(audit.duplicateIds, `${path} should not expose duplicate element IDs`).toEqual([]);
    expect(audit.undersizedInteractiveControls, `${path} interactive controls should provide at least a 40px mobile target`).toEqual([]);
    expect(runtimeErrors, `${path} should not raise browser runtime errors`).toEqual([]);
    expect(failedResources, `${path} should not fail resource requests`).toEqual([]);
  });
}

test("an unknown route provides useful mobile recovery options", async ({ page }, testInfo) => {
  test.skip(!testInfo.project.name.startsWith("mobile"), "This audit is intentionally mobile-first.");
  const response = await page.goto("/this-page-does-not-exist", { waitUntil: "networkidle" });
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "We cannot find that page" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Book a delivery" })).toHaveAttribute("href", "/book");
  await expect(page.getByRole("link", { name: "Track a delivery" })).toHaveAttribute("href", "/track");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
});
