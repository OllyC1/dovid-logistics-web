import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync("supabase/migrations/20261209090110_staff_web_push_and_fair_assignment.sql", "utf8");
const pushWorker = readFileSync("src/lib/notifications/push.ts", "utf8");
const serviceWorker = readFileSync("public/push-sw.js", "utf8");
const controls = readFileSync("src/components/notifications/staff-push-controls.tsx", "utf8");
const riderLayout = readFileSync("src/app/(rider)/rider/layout.tsx", "utf8");
const adminLayout = readFileSync("src/app/(admin)/admin/layout.tsx", "utf8");

describe("fair automatic rider assignment", () => {
  it("preserves eligibility gates before applying least-recently-assigned fairness", () => {
    expect(migration).toContain("order_has_verified_payment_clearance(selected_order.id)");
    expect(migration).toContain("rider_membership.status='active'");
    expect(migration).toContain("v.safety_status='cleared'");
    expect(migration).toContain("v.capacity_verified_at is not null");
    expect(migration).toContain("v.max_active_assignments");
    expect(migration).toContain("max_active_assignments_per_rider");

    const workloadOrder = migration.indexOf("greatest(coalesce(load.workload,0),coalesce(rider_load.workload,0)),", migration.indexOf("order by"));
    const rotationOrder = migration.indexOf("assignment_history.last_assigned_at asc nulls first", workloadOrder);
    expect(workloadOrder).toBeGreaterThan(-1);
    expect(rotationOrder).toBeGreaterThan(workloadOrder);
    expect(migration).toContain("'fairnessPolicy','active_workload_then_least_recently_assigned'");
  });

  it("keeps assignment authoritative without a rider decline state", () => {
    expect(migration).toContain("after insert on public.delivery_assignments");
    expect(migration).not.toMatch(/rider_decline|declined_by_rider|accept_assignment/i);
  });
});

describe("staff Web Push security and delivery", () => {
  it("keeps subscriptions server-managed and queue claims service-role only", () => {
    expect(migration).toContain("alter table public.push_subscriptions enable row level security");
    expect(migration).toContain("revoke all on public.push_subscriptions from public,anon,authenticated");
    expect(migration).toContain("coalesce(auth.jwt()->>'role','') <> 'service_role'");
    expect(migration).toContain("on conflict(deduplication_key) do nothing");
  });

  it("uses safe internal destinations and no assignment decision actions", () => {
    expect(pushWorker).toContain("/^\\/rider(?:\\/|$)/");
    expect(pushWorker).toContain("/^\\/admin(?:\\/|$)/");
    expect(serviceWorker).toContain('title: "View delivery"');
    expect(serviceWorker).not.toMatch(/decline|accept assignment/i);
  });

  it("mounts mobile-first opt-in controls in both staff workspaces", () => {
    expect(controls).toContain("min-h-11 touch-manipulation");
    expect(controls).toContain("navigator.serviceWorker.getRegistration");
    expect(riderLayout).toContain("<StaffPushControls />");
    expect(adminLayout).toContain("<StaffPushControls />");
  });
});

