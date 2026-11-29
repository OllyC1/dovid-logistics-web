import { expect, test } from "@playwright/test";

test("authorized user can request a scanner-safe recovery email on mobile", async ({ page }, testInfo) => {
  const email = process.env.RECOVERY_E2E_EMAIL;
  test.skip(!email, "Set RECOVERY_E2E_EMAIL to an authorized mailbox");
  test.skip(!testInfo.project.name.startsWith("mobile"), "Recovery acceptance is mobile-first");

  await page.goto("/forgot-password");
  await page.getByLabel("Email address").fill(email!);
  await page.getByRole("button", { name: "Send recovery link" }).click();
  await expect(page.getByRole("status")).toContainText("recovery instructions are on the way");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(await page.evaluate(() => window.innerWidth));
});
