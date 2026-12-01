import { expect, test } from "@playwright/test";

const publicRoutes = [
  "/",
  "/services",
  "/how-it-works",
  "/pricing",
  "/business",
  "/about",
  "/contact",
  "/faq",
  "/locations/ibadan",
  "/privacy",
  "/terms",
  "/cookies",
  "/book",
  "/track",
  "/login",
  "/register",
  "/forgot-password",
] as const;

test("public server HTML has one primary H1 and a logical heading hierarchy", async ({ page, request }) => {
  test.setTimeout(240_000);
  for (const path of publicRoutes) {
    const response = await request.get(path);
    expect(response.status(), `${path} should load`).toBeLessThan(400);
    const html = await response.text();
    expect([...html.matchAll(/<h1\b/gi)], `${path} raw HTML H1 count`).toHaveLength(1);

    await page.goto(path);
    await expect(page.locator("main h1"), `${path} main H1 count`).toHaveCount(1);
    await expect(page.locator("h1"), `${path} rendered H1 count`).toHaveCount(1);
    const headingLevels = await page.locator("main h1, main h2, main h3").evaluateAll((headings) => (
      headings.map((heading) => Number(heading.tagName.slice(1)))
    ));
    expect(headingLevels[0], `${path} should begin its heading outline with H1`).toBe(1);
    headingLevels.slice(1).forEach((level, index) => {
      expect(level, `${path} heading level ${index + 2} should not skip a level`).toBeLessThanOrEqual(headingLevels[index] + 1);
    });
  }
});
