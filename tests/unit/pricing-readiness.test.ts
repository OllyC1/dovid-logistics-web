import { describe, expect, it } from "vitest";
import { DEFAULT_FINANCIAL_CONFIG } from "@/features/pricing/defaults";
import { assessCommercialReadiness } from "@/features/pricing/readiness";
import type { FinancialConfig } from "@/features/pricing/types";

const config = (): FinancialConfig => structuredClone(DEFAULT_FINANCIAL_CONFIG);

describe("commercial pricing readiness", () => {
  it("rejects an active configuration that has no margin or provider costs", () => {
    const assumptions = config();
    assumptions.targetOperatingMarginBps = 0;
    assumptions.paymentPercentageFeeBps = { online: 0, bank_transfer: 0 };
    assumptions.paymentFixedFeeKobo = { online: 0, bank_transfer: 0 };
    assumptions.paymentFixedFeeWaiverBelowKobo = undefined;
    assumptions.paymentFeeCapKobo = undefined;
    const result = assessCommercialReadiness(assumptions);
    expect(result.ready).toBe(false);
    expect(result.issues).toContain("Record a positive operating-margin target or a documented founder-approved exception.");
    expect(result.issues).toContain("Record the payment-provider fee for online checkout.");
  });

  it("accepts reviewed margin, provider fee, waiver and cap rules", () => {
    const assumptions = config();
    assumptions.expectedFailedDeliveryCost = { amountKobo: 5_000, justification: "Approved launch allowance." };
    expect(assessCommercialReadiness(assumptions)).toEqual({ ready: true, issues: [] });
  });

  it("keeps a planning placeholder visible even when it is justified", () => {
    const result = assessCommercialReadiness(config());
    expect(result.ready).toBe(false);
    expect(result.issues).toContain("Replace the planning placeholder for expected failed-delivery cost with an approved amount or explicit launch decision.");
  });
});
