import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";

type MailpitMessage = { ID: string; Subject?: string; To?: Array<{ Address?: string }> };

async function waitForLocalRecoveryLink(email: string) {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const mailboxResponse = await fetch("http://127.0.0.1:54324/api/v1/messages");
    if (mailboxResponse.ok) {
      const mailbox = await mailboxResponse.json() as { messages?: MailpitMessage[] };
      const message = mailbox.messages?.find((item) => item.Subject?.includes("Reset your Dovid Logistics password") && item.To?.some((recipient) => recipient.Address?.toLowerCase() === email.toLowerCase()));
      if (message) {
        const detailResponse = await fetch(`http://127.0.0.1:54324/api/v1/message/${encodeURIComponent(message.ID)}`);
        const detail = await detailResponse.json() as { HTML?: string };
        const href = detail.HTML?.match(/href="([^"]*\/auth\/complete[^"]*)"/i)?.[1];
        if (href) return href.replaceAll("&amp;", "&");
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error("The controlled local recovery email was not received");
}

test("valid recovery email creates a usable one-time session on mobile", async ({ page }, testInfo) => {
  test.skip(process.env.DOVID_LOCAL_E2E !== "true", "Runs only against the isolated local Supabase stack");
  test.skip(!testInfo.project.name.startsWith("mobile"), "Recovery acceptance is mobile-first");
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) throw new Error("Local Supabase credentials are unavailable");
  const suffix = randomUUID().slice(0, 8);
  const email = `recovery-browser-${suffix}@example.com`;
  const currentPassword = `Current-${suffix}!Aa9`;
  const nextPassword = `Changed-${suffix}!Bb9`;
  const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const created = await admin.auth.admin.createUser({ email, password: currentPassword, email_confirm: true });
  if (created.error) throw created.error;
  try {
    await page.goto("/forgot-password");
    await page.getByLabel("Email address").fill(email);
    await page.getByRole("button", { name: "Send recovery link" }).click();
    await expect(page.getByRole("status")).toContainText("recovery instructions are on the way");
    const emailedUrl = new URL(await waitForLocalRecoveryLink(email));
    await page.goto(`${emailedUrl.pathname}${emailedUrl.search}`);
    await page.getByRole("button", { name: "Continue to reset password" }).click();
    await expect(page.getByRole("heading", { name: "Complete password recovery" })).toBeVisible();
    await page.getByLabel("New password", { exact: true }).fill(nextPassword);
    await page.getByLabel("Confirm new password").fill(nextPassword);
    await page.getByRole("button", { name: "Set new password" }).click();
    await expect(page).toHaveURL(/\/login\?passwordReset=1$/);
    await expect(page.getByRole("status")).toContainText("password has been updated securely");
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(nextPassword);
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/account(?:\?|$)/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(await page.evaluate(() => window.innerWidth));
  } finally {
    await admin.auth.admin.deleteUser(created.data.user.id);
  }
});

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

test("recovery token waits for a deliberate tap on mobile", async ({ page }, testInfo) => {
  test.skip(!testInfo.project.name.startsWith("mobile"), "Recovery acceptance is mobile-first");
  await page.goto("/auth/complete?token_hash=controlled-invalid-token&type=recovery&next=/reset-password");
  await expect(page.getByRole("heading", { name: "Continue password reset" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue to reset password" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(await page.evaluate(() => window.innerWidth));
  await page.getByRole("button", { name: "Continue to reset password" }).click();
  await expect(page.getByRole("heading", { name: "This link cannot be used" })).toBeVisible();
});

test("reset form is never shown without a verified recovery session", async ({ page }, testInfo) => {
  test.skip(!testInfo.project.name.startsWith("mobile"), "Recovery acceptance is mobile-first");
  await page.goto("/reset-password");
  await expect(page).toHaveURL(/\/forgot-password\?reason=session-expired$/);
  await expect(page.getByText("That recovery session is no longer available")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Complete password recovery" })).toHaveCount(0);
});
