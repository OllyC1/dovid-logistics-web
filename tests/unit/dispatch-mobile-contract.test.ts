import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("dispatch mobile layout", () => {
  const source = readFileSync("src/components/admin/dispatch-console.tsx", "utf8");
  const approvalDialogSource = readFileSync("src/components/admin/availability-approval-dialog.tsx", "utf8");
  const runSource = readFileSync("src/components/admin/run-operations-console.tsx", "utf8");
  const rateCardsSource = readFileSync("src/app/(admin)/admin/rate-cards/page.tsx", "utf8");
  const riderOperationsSource = readFileSync("src/components/rider/delivery-operations-forms.tsx", "utf8");
  const provisionerSource = readFileSync("src/app/api/internal/e2e/accounts/route.ts", "utf8");
  const controlledFixturesSource = readFileSync("src/features/testing/controlled-rider-fixtures.ts", "utf8");

  it("stacks dense bike controls before the small-screen breakpoint", () => {
    expect(source).not.toContain('className="grid grid-cols-2 gap-3"');
    expect(source).not.toContain('className="grid grid-cols-3 gap-2"');
    expect(source).toContain('className="grid gap-3 sm:grid-cols-2"');
    expect(source).toContain('className="grid gap-3 sm:grid-cols-3"');
  });

  it("keeps cargo measurements labelled for touch and assistive technology", () => {
    expect(source).toContain("Measured cargo space in millimetres");
    expect(source).toContain(">Length<input");
    expect(source).toContain(">Width<input");
    expect(source).toContain(">Height<input");
  });

  it("keeps route controls below long stop addresses on narrow screens", () => {
    expect(runSource).toContain('grid-cols-[auto_minmax(0,1fr)]');
    expect(runSource).toContain('className="col-start-2 flex flex-wrap gap-2"');
    expect(runSource).toContain("Move up");
    expect(runSource).toContain("Move down");
  });

  it("labels dispatch and run assignment controls with mobile touch targets", () => {
    expect(source).toContain('>Bike<select required name="vehicleId"');
    expect(source).toContain('>Rider<select required name="riderId"');
    expect(source).toContain("Override reason (only if needed)");
    expect(runSource).toContain('>Order to add<select required name="orderId"');
    expect(runSource).toContain("Safety and compliance confirmation");
    expect(runSource).toContain('className="min-h-12 min-w-0 rounded-xl border p-3 font-normal"');
  });

  it("registers bikes by plate and never exposes a rider UUID as a display fallback", () => {
    expect(source).toContain("Plate / registration number");
    expect(source).toContain("Register motorcycle offline");
    expect(source).toContain("Rider:");
    expect(source).toContain("Review and edit");
    expect(source).not.toContain("rider.full_name || rider.id");
    expect(runSource).not.toContain("rider.full_name || rider.id");
  });

  it("renders saved rate bands as cards instead of a scrolling table on mobile", () => {
    expect(rateCardsSource).toContain('className="mt-5 grid gap-3 sm:hidden"');
    expect(rateCardsSource).toContain('className="mt-5 hidden overflow-x-auto sm:block"');
    expect(rateCardsSource).toContain("Beyond-band rate");
  });

  it("uses field-friendly money and server-recorded waiting time", () => {
    expect(riderOperationsSource).toContain('name="amountNaira"');
    expect(riderOperationsSource).toContain('Number(form.get("amountNaira")) * 100');
    expect(riderOperationsSource).toContain("waitingDurationSeconds: elapsedSeconds");
    expect(riderOperationsSource).toContain("freeSecondsRemaining");
    expect(riderOperationsSource).not.toContain('name="waitingMinutes"');
    expect(riderOperationsSource).not.toContain('placeholder="Amount in kobo"');
    expect(riderOperationsSource).not.toContain('placeholder="Waiting time in seconds"');
  });

  it("keeps authenticated test provisioning short-lived and origin-bound", () => {
    expect(provisionerSource).toContain("E2E_ACCOUNT_PROVISIONING_COMMIT_REF");
    expect(provisionerSource).toContain("process.env.DOVID_DEPLOY_COMMIT_REF");
    expect(provisionerSource).toContain("authorizedCommit !== currentCommit");
    expect(provisionerSource).toContain("E2E_ACCOUNT_PROVISIONING_EXPIRES_AT");
    expect(provisionerSource).toContain("remainingMs > 60 * 60 * 1000");
    expect(provisionerSource).toContain("publicEnv.NEXT_PUBLIC_APP_URL");
    expect(provisionerSource).toContain('request.headers.get("host")');
    expect(provisionerSource).toContain('request.headers.get("x-forwarded-host")');
    expect(provisionerSource).toContain("requestHosts.includes(expectedHost)");
    expect(provisionerSource).toContain("Buffer.byteLength(expected) < 32");
    expect(provisionerSource).toContain('.eq("created_by", userId).like("code", "E2E-%")');
    expect(provisionerSource).toContain('operational_status: "offline", assigned_rider_id: null');
    expect(provisionerSource).toContain('app_metadata: { controlled_e2e: true, e2e_role: role }');
    expect(provisionerSource).toContain('payload?.action === "create-rider-fixture"');
    expect(provisionerSource).toContain('payload?.action === "cleanup-fixture"');
    expect(provisionerSource).toContain('payload?.action === "fixture-status"');
    expect(controlledFixturesSource).toContain("user.app_metadata?.controlled_e2e !== true");
    expect(controlledFixturesSource).toContain('user.app_metadata?.e2e_role !== expectedRole');
    expect(controlledFixturesSource).toContain('controlledE2E: true');
    expect(controlledFixturesSource).toContain('(activeFixtureCount ?? 0) >= 4');
    expect(controlledFixturesSource).not.toContain('"super_admin"');
  });

  it("keeps large-parcel approval usable at 375px and 390px", () => {
    expect(approvalDialogSource).toContain("inset-x-3");
    expect(approvalDialogSource).toContain("max-h-[calc(100dvh-1.5rem)]");
    expect(approvalDialogSource).toContain("overflow-y-auto");
    expect(approvalDialogSource).toContain("min-h-14");
    expect(approvalDialogSource).toContain("min-h-12");
    expect(approvalDialogSource).toContain("inputMode=\"decimal\"");
    expect(approvalDialogSource).toContain("Approval creates no order, payment or rider assignment");
  });
});
