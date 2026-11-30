import type { FinancialConfig, PaymentRail } from "./types";

export type CommercialReadiness = {
  ready: boolean;
  issues: string[];
};

const PAYMENT_RAILS: PaymentRail[] = ["online", "bank_transfer"];

export function assessCommercialReadiness(config: Partial<FinancialConfig> | null | undefined): CommercialReadiness {
  if (!config) return { ready: false, issues: ["Activate a reviewed cost configuration."] };

  const issues: string[] = [];
  if (!Number.isSafeInteger(config.targetOperatingMarginBps) || (config.targetOperatingMarginBps ?? 0) <= 0) {
    issues.push("Record a positive operating-margin target or a documented founder-approved exception.");
  }

  for (const rail of PAYMENT_RAILS) {
    const label = rail === "online" ? "online checkout" : "bank transfer checkout";
    const percentage = config.paymentPercentageFeeBps?.[rail] ?? 0;
    const fixed = config.paymentFixedFeeKobo?.[rail] ?? 0;
    const waiver = config.paymentFixedFeeWaiverBelowKobo?.[rail] ?? 0;
    const cap = config.paymentFeeCapKobo?.[rail] ?? 0;
    if (percentage <= 0 && fixed <= 0) issues.push(`Record the payment-provider fee for ${label}.`);
    if (waiver <= 0) issues.push(`Record the fixed-fee waiver threshold for ${label}.`);
    if (cap <= 0) issues.push(`Record the maximum provider fee for ${label}.`);
  }

  const failedDelivery = config.expectedFailedDeliveryCost;
  if ((failedDelivery?.amountKobo ?? 0) === 0 && /pending|planning default/i.test(failedDelivery?.justification ?? "")) {
    issues.push("Replace the planning placeholder for expected failed-delivery cost with an approved amount or explicit launch decision.");
  }

  return { ready: issues.length === 0, issues };
}
