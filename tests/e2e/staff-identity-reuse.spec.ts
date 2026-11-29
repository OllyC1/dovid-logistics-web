import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

test("revoked administrator identity can remain a customer and accept a fresh rider invitation", async ({ page }, testInfo) => {
  test.skip(process.env.DOVID_LOCAL_E2E !== "true", "Runs only against the isolated local Supabase stack");
  test.skip(!testInfo.project.name.startsWith("mobile"), "Staff onboarding acceptance is mobile-first");
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) throw new Error("Local Supabase credentials are unavailable");

  const suffix = randomUUID().slice(0, 8);
  const inviterEmail = `reuse-inviter-${suffix}@example.com`;
  const targetEmail = `reuse-target-${suffix}@example.com`;
  const inviterPassword = `Inviter-${suffix}!Aa9`;
  const targetPassword = `Target-${suffix}!Bb9`;
  const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const [inviter, target] = await Promise.all([
    admin.auth.admin.createUser({ email: inviterEmail, password: inviterPassword, email_confirm: true }),
    admin.auth.admin.createUser({ email: targetEmail, password: targetPassword, email_confirm: true }),
  ]);
  if (inviter.error) throw inviter.error;
  if (target.error) throw target.error;
  const historicalInvitationId = randomUUID();

  try {
    await admin.from("profiles").update({ full_name: "Controlled Inviter", role: "admin" }).eq("id", inviter.data.user.id);
    await admin.from("profiles").update({ full_name: "Revoked Administrator", role: "customer" }).eq("id", target.data.user.id);
    const historicalInvitation = await admin.from("staff_invitations").insert({
      id: historicalInvitationId,
      email: targetEmail,
      intended_role: "admin",
      status: "revoked",
      auth_user_id: target.data.user.id,
      invited_by: inviter.data.user.id,
      requested_permissions: [],
      sent_at: new Date(Date.now() - 86_400_000).toISOString(),
      expires_at: new Date(Date.now() + 86_400_000).toISOString(),
      revoked_at: new Date().toISOString(),
    });
    if (historicalInvitation.error) throw historicalInvitation.error;
    const verifiedAt = new Date().toISOString();
    const memberships = await admin.from("staff_memberships").insert([
      { user_id: inviter.data.user.id, staff_role: "admin", status: "active", identity_verified_at: verifiedAt, identity_verified_by: inviter.data.user.id, identity_verification_method: "controlled local test", identity_verification_reference: `E2E-${suffix}` },
      { user_id: target.data.user.id, staff_role: "admin", status: "revoked", invitation_id: historicalInvitationId },
    ]);
    if (memberships.error) throw memberships.error;
    const permission = await admin.from("staff_permission_grants").insert({ user_id: inviter.data.user.id, permission_key: "riders.invite", granted_by: inviter.data.user.id });
    if (permission.error) throw permission.error;

    await page.goto("/login");
    await page.getByLabel("Email address").fill(inviterEmail);
    await page.getByLabel("Password", { exact: true }).fill(inviterPassword);
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/admin(?:\?|$)/);
    const invitationResponse = await page.evaluate(async (email) => {
      const response = await fetch("/api/admin/team/invitations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, role: "rider", permissions: [] }),
      });
      return { status: response.status, body: await response.json() };
    }, targetEmail);
    expect(invitationResponse.status, JSON.stringify(invitationResponse.body)).toBe(201);
    expect(invitationResponse.body.reusedExistingIdentity).toBe(true);

    const { data: freshInvitation } = await admin.from("staff_invitations")
      .select("id,intended_role,status,existing_identity")
      .eq("auth_user_id", target.data.user.id)
      .eq("status", "sent")
      .order("created_at", { ascending: false })
      .limit(1)
      .single();
    expect(freshInvitation).toMatchObject({ intended_role: "rider", status: "sent", existing_identity: true });

    await page.context().clearCookies();
    await page.goto("/login");
    await page.getByLabel("Email address").fill(targetEmail);
    await page.getByLabel("Password", { exact: true }).fill(targetPassword);
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/staff\/setup$/);
    await expect(page.getByRole("heading", { name: "Confirm your staff details" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Choose your private password" })).toHaveCount(0);
    await page.getByLabel("First name").fill("Rider");
    await page.getByLabel("Last name").fill("Reuse");
    await page.getByLabel("Mobile phone").fill("07000000001");
    await page.getByRole("button", { name: "Save details and confirm invitation" }).click();
    await expect(page.getByText("waiting for the Super Admin to verify your identity")).toBeVisible();

    const [{ data: membership }, { data: profile }] = await Promise.all([
      admin.from("staff_memberships").select("staff_role,status,identity_verified_at").eq("user_id", target.data.user.id).single(),
      admin.from("profiles").select("role").eq("id", target.data.user.id).single(),
    ]);
    expect(membership).toMatchObject({ staff_role: "rider", status: "pending", identity_verified_at: null });
    expect(profile?.role).toBe("customer");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(await page.evaluate(() => window.innerWidth));
  } finally {
    await admin.from("staff_permission_grants").delete().in("user_id", [inviter.data.user.id, target.data.user.id]);
    await admin.from("staff_audit_events").delete().or(`actor_id.in.(${inviter.data.user.id},${target.data.user.id}),target_user_id.in.(${inviter.data.user.id},${target.data.user.id})`);
    await admin.from("staff_memberships").delete().in("user_id", [inviter.data.user.id, target.data.user.id]);
    await admin.from("staff_invitations").delete().in("auth_user_id", [inviter.data.user.id, target.data.user.id]);
    await admin.auth.admin.deleteUser(target.data.user.id);
    await admin.auth.admin.deleteUser(inviter.data.user.id);
  }
});
