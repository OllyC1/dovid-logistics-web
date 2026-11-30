import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

const readiness = vi.hoisted(() => vi.fn());
vi.mock("@/features/payments/commercial-readiness", () => ({
  assertLivePaymentCommercialReadiness: readiness,
}));

import { getOrCreateMainPaymentIntent, getOrCreateSupplementalPaymentIntent } from "@/features/payments/intents";

beforeEach(() => {
  readiness.mockReset();
  readiness.mockRejectedValue(new Error("Live payment checkout is paused"));
});

describe("payment intent commercial guard", () => {
  it("runs before the main payment-intent lookup or mutation", async () => {
    const from = vi.fn();
    const admin = { from } as unknown as SupabaseClient;
    await expect(getOrCreateMainPaymentIntent(admin, {
      orderId: crypto.randomUUID(),
      orderReference: "DOV-COMMERCIAL-GATE",
      amountMinor: 250_000,
      currency: "NGN",
      receiver: false,
      receiptEmail: "payer@example.test",
    })).rejects.toThrow("Live payment checkout is paused");
    expect(readiness).toHaveBeenCalledWith(admin);
    expect(from).not.toHaveBeenCalled();
  });

  it("runs before the supplemental payment-intent lookup or mutation", async () => {
    const from = vi.fn();
    const admin = { from } as unknown as SupabaseClient;
    await expect(getOrCreateSupplementalPaymentIntent(admin, {
      orderId: crypto.randomUUID(),
      orderReference: "DOV-COMMERCIAL-GATE",
      surchargeId: crypto.randomUUID(),
      amountMinor: 50_000,
      currency: "NGN",
      receiptEmail: "payer@example.test",
    })).rejects.toThrow("Live payment checkout is paused");
    expect(readiness).toHaveBeenCalledWith(admin);
    expect(from).not.toHaveBeenCalled();
  });
});
