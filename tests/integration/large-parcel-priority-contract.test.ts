import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync("supabase/migrations/20261210141431_large_parcel_pricing_and_dispatch_priority.sql", "utf8");
const approvalRoute = readFileSync("src/app/api/admin/dispatch/requests/[id]/route.ts", "utf8");
const quoteRoute = readFileSync("src/app/api/delivery/quotes/route.ts", "utf8");
const riderDashboard = readFileSync("src/app/(rider)/rider/page.tsx", "utf8");

describe("large parcel approval pricing", () => {
  it("stores an audited request-specific price without changing rate cards", () => {
    expect(migration).toContain("approval_price_mode");
    expect(migration).toContain("approved_amount_minor");
    expect(migration).toContain("approval_pricing_snapshot");
    expect(approvalRoute).toContain("Only a verified Super Admin can approve a price below the profitability floor");
    expect(approvalRoute).toContain("sourcePricingSnapshot");
    expect(approvalRoute).not.toContain("rate_cards");
    expect(approvalRoute).not.toContain("pricing_configuration_versions");
  });

  it("binds the approved amount to a one-order request and preserves customer acceptance", () => {
    expect(migration).toContain("delivery_orders_availability_request_once_idx");
    expect(quoteRoute).toContain("applyOperationallyApprovedPrice");
    expect(quoteRoute).toContain("availability_request_id: approvedRequest?.id");
    expect(approvalRoute).toContain("Your order has not been created and no rider has been assigned yet");
  });
});

describe("priority-aware fair dispatch", () => {
  it("prioritises due schedules, aged work, express, standard and future schedules in that order", () => {
    const due = migration.indexOf("then 0");
    const aged = migration.indexOf("then 1", due);
    const express = migration.indexOf("then 2", aged);
    const standard = migration.indexOf("then 3", express);
    const futureScheduled = migration.indexOf("then 4", standard);
    expect(due).toBeGreaterThan(-1);
    expect(aged).toBeGreaterThan(due);
    expect(express).toBeGreaterThan(aged);
    expect(standard).toBeGreaterThan(express);
    expect(futureScheduled).toBeGreaterThan(standard);
  });

  it("keeps payment gates and existing fair rider selection authoritative", () => {
    expect(migration).toContain("payer_requires_verified_payment_before_dispatch");
    expect(migration).toContain("order_has_verified_payment_clearance");
    expect(migration).toContain("public.auto_assign_delivery_order(candidate.id)");
    expect(migration).toContain("perform private.auto_assign_next_delivery()");
    expect(migration).not.toMatch(/rider_decline|accept_assignment/i);
  });

  it("sends service-aware rider alerts without customer contact or address data", () => {
    expect(migration).toContain("'serviceLevel',selected_order.service_level");
    expect(migration).toContain("'scheduledAt',selected_order.scheduled_at");
    expect(migration).toContain("'dispatchPriority',priority_label");
    expect(migration).not.toContain("selected_order.sender_phone");
    expect(migration).not.toContain("selected_order.recipient_phone");
    expect(riderDashboard).toContain("Do this next");
    expect(riderDashboard).toContain("getDispatchPriority");
  });

  it("keeps privileged queue helpers outside public execution", () => {
    expect(migration).toContain("revoke all on function private.auto_assign_next_delivery() from public,anon,authenticated");
    expect(migration).toContain("revoke all on function private.queue_assignment_staff_notifications() from public,anon,authenticated");
  });
});
