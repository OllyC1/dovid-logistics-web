import { randomBytes, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { publicEnv } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  cleanupControlledRiderFixture,
  createControlledRiderFixture,
  getControlledRiderFixtureStatus,
  type ControlledRiderFixture,
} from "@/features/testing/controlled-rider-fixtures";

export const dynamic = "force-dynamic";

type TestRole = "customer" | "admin" | "rider";

const adminPermissions = [
  "staff.view", "riders.invite", "riders.manage", "dispatch.manage", "bookings.manage",
  "pricing.view", "pricing.manage", "payments.view", "payments.reconcile", "reports.view",
  "zones.manage", "staff.suspend",
];

function disabled(request: Request) {
  if (process.env.ENABLE_E2E_ACCOUNT_PROVISIONING !== "true") return true;
  const authorizedCommit = process.env.E2E_ACCOUNT_PROVISIONING_COMMIT_REF?.trim();
  const currentCommit = process.env.DOVID_DEPLOY_COMMIT_REF?.trim();
  if (!authorizedCommit || !currentCommit || authorizedCommit !== currentCommit) return true;
  const expiresAt = Date.parse(process.env.E2E_ACCOUNT_PROVISIONING_EXPIRES_AT ?? "");
  const remainingMs = expiresAt - Date.now();
  if (!Number.isFinite(expiresAt) || remainingMs <= 0 || remainingMs > 60 * 60 * 1000) return true;
  try {
    const expectedHost = new URL(publicEnv.NEXT_PUBLIC_APP_URL).host.toLowerCase();
    const forwardedHosts = request.headers.get("x-forwarded-host")?.split(",").map((host) => host.trim().toLowerCase()) ?? [];
    const requestHosts = [request.headers.get("host")?.trim().toLowerCase(), ...forwardedHosts, new URL(request.url).host.toLowerCase()];
    return !requestHosts.includes(expectedHost);
  } catch {
    return true;
  }
}

function authorized(request: Request) {
  const expected = process.env.E2E_ACCOUNT_PROVISIONING_SECRET;
  const supplied = request.headers.get("x-e2e-secret");
  if (!expected || !supplied || Buffer.byteLength(expected) < 32) return false;
  const left = Buffer.from(expected);
  const right = Buffer.from(supplied);
  return left.length === right.length && timingSafeEqual(left, right);
}

function response(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store, private" } });
}

export async function POST(request: Request) {
  if (disabled(request)) return response({ error: "Not found" }, 404);
  if (!authorized(request)) return response({ error: "Unauthorized" }, 401);
  const payload = await request.json().catch(() => null) as {
    action?: string;
    roles?: TestRole[];
    userIds?: string[];
    customerId?: string;
    administratorId?: string;
    riderId?: string;
    withRun?: boolean;
    fixture?: ControlledRiderFixture;
    orderId?: string;
  } | null;
  const admin = createSupabaseAdminClient();

  if (payload?.action === "create-rider-fixture") {
    const ids = [payload.customerId, payload.administratorId, payload.riderId];
    if (ids.some((id) => !id || !/^[0-9a-f-]{36}$/i.test(id))) return response({ error: "Invalid controlled identities" }, 400);
    try {
      const fixture = await createControlledRiderFixture(admin, {
        customerId: payload.customerId!,
        administratorId: payload.administratorId!,
        riderId: payload.riderId!,
      }, payload.withRun === true);
      return response({ fixture }, 201);
    } catch {
      return response({ error: "Controlled rider fixture creation failed" }, 500);
    }
  }

  if (payload?.action === "fixture-status") {
    if (!payload.orderId || !/^[0-9a-f-]{36}$/i.test(payload.orderId)) return response({ error: "Invalid fixture order" }, 400);
    try {
      return response({ status: await getControlledRiderFixtureStatus(admin, payload.orderId) });
    } catch {
      return response({ error: "Controlled rider fixture was not found" }, 404);
    }
  }

  if (payload?.action === "cleanup-fixture") {
    const fixture = payload.fixture;
    if (!fixture || ![fixture.orderId, fixture.quoteId, fixture.pricingRuleId, fixture.paymentIntentId, fixture.serviceAreaId]
      .every((id) => /^[0-9a-f-]{36}$/i.test(id))) return response({ error: "Invalid controlled fixture" }, 400);
    try {
      await cleanupControlledRiderFixture(admin, fixture);
      return response({ cleaned: true });
    } catch {
      return response({ error: "Controlled rider fixture cleanup failed" }, 500);
    }
  }

  if (payload?.action === "cleanup") {
    const userIds = [...new Set(payload.userIds ?? [])].filter((id) => /^[0-9a-f-]{36}$/i.test(id));
    if (userIds.length > 12) return response({ error: "Too many test identities" }, 400);
    let cleaned = 0;
    for (const userId of userIds) {
      const { data: controlledIdentity, error: controlledIdentityError } = await admin.auth.admin.getUserById(userId);
      if (controlledIdentityError || controlledIdentity.user?.app_metadata?.controlled_e2e !== true) {
        return response({ error: "Only controlled test identities can be removed", cleaned }, 403);
      }
      const [{ count: customerFixtures, error: customerFixtureError }, { count: riderFixtures, error: riderFixtureError }] = await Promise.all([
        admin.from("delivery_orders")
        .select("id", { count: "exact", head: true })
        .eq("customer_id", userId)
        .like("order_reference", "DOV-RIDER-%"),
        admin.from("delivery_orders")
          .select("id", { count: "exact", head: true })
          .eq("rider_id", userId)
          .like("order_reference", "DOV-RIDER-%"),
      ]);
      if (customerFixtureError || riderFixtureError || customerFixtures || riderFixtures) {
        return response({ error: "Clean controlled rider fixtures before identities", cleaned }, 409);
      }
      const { data: testVehicles, error: vehicleLookupError } = await admin.from("fleet_vehicles").select("id").eq("created_by", userId).like("code", "E2E-%");
      if (vehicleLookupError) return response({ error: "Controlled fleet fixture lookup failed", cleaned }, 500);
      for (const vehicle of testVehicles ?? []) {
        const resetVehicle = await admin.from("fleet_vehicles").update({ operational_status: "offline", assigned_rider_id: null, safety_status: "review_required", capacity_verified_at: null, capacity_verified_by: null }).eq("id", vehicle.id);
        const deletedVehicle = resetVehicle.error ? null : await admin.from("fleet_vehicles").delete().eq("id", vehicle.id).eq("created_by", userId).like("code", "E2E-%");
        if (resetVehicle.error || deletedVehicle?.error) return response({ error: "Controlled fleet fixture cleanup failed", cleaned }, 500);
      }
      const grants = await admin.from("staff_permission_grants").delete().eq("user_id", userId);
      const membership = await admin.from("staff_memberships").delete().eq("user_id", userId);
      const deleted = await admin.auth.admin.deleteUser(userId);
      if (grants.error || membership.error || deleted.error) {
        return response({ error: "Controlled test identity cleanup failed", cleaned }, 500);
      }
      cleaned += 1;
    }
    return response({ cleaned });
  }

  if (payload?.action !== "create") return response({ error: "Unsupported action" }, 400);
  const roles = payload.roles ?? [];
  if (!roles.length || roles.length > 3 || roles.some((role) => !["customer", "admin", "rider"].includes(role))) return response({ error: "Invalid test roles" }, 400);
  const suffix = `${Date.now()}-${randomBytes(5).toString("hex")}`;
  const accounts: Array<{ id: string; email: string; password: string; role: TestRole }> = [];

  try {
    for (const role of roles) {
      const email = `mobile-e2e-${role}-${suffix}@example.com`;
      const password = `E2e-${randomBytes(24).toString("base64url")}!`;
      const created = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        app_metadata: { controlled_e2e: true, e2e_role: role },
        user_metadata: { full_name: `Mobile ${role} check`, phone: "08000000000" },
      });
      if (created.error || !created.data.user) throw created.error ?? new Error("Test identity creation failed");
      const id = created.data.user.id;
      accounts.push({ id, email, password, role });
      const profile = await admin.from("profiles").upsert({ id, full_name: `Mobile ${role} check`, phone: "08000000000", role });
      if (profile.error) throw profile.error;
      if (role !== "customer") {
        const membership = await admin.from("staff_memberships").insert({ user_id: id, staff_role: role, status: "active", identity_verified_at: new Date().toISOString(), identity_verified_by: id, identity_verification_method: "controlled e2e account", identity_verification_reference: `mobile-${suffix}` });
        if (membership.error) throw membership.error;
      }
      if (role === "admin") {
        const grants = await admin.from("staff_permission_grants").insert(adminPermissions.map((permission_key) => ({ user_id: id, permission_key, granted_by: id })));
        if (grants.error) throw grants.error;
      }
    }
    return response({ accounts });
  } catch {
    for (const account of accounts) {
      await admin.from("staff_permission_grants").delete().eq("user_id", account.id);
      await admin.from("staff_memberships").delete().eq("user_id", account.id);
      await admin.auth.admin.deleteUser(account.id);
    }
    return response({ error: "Controlled test identity provisioning failed" }, 500);
  }
}
