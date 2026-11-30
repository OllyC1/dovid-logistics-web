import { afterEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_FINANCIAL_CONFIG } from "@/features/pricing/defaults";
import { assertLivePaymentCommercialReadiness } from "@/features/payments/commercial-readiness";
import type { FinancialConfig } from "@/features/pricing/types";

function clientReturning(result: { data: { assumptions: FinancialConfig } | null; error: Error | null }) {
  const chain = {
    select: vi.fn(),
    eq: vi.fn(),
    lte: vi.fn(),
    order: vi.fn(),
    limit: vi.fn(),
    maybeSingle: vi.fn().mockResolvedValue(result),
  };
  chain.select.mockReturnValue(chain);
  chain.eq.mockReturnValue(chain);
  chain.lte.mockReturnValue(chain);
  chain.order.mockReturnValue(chain);
  chain.limit.mockReturnValue(chain);
  const from = vi.fn().mockReturnValue(chain);
  return { client: { from } as unknown as SupabaseClient, from };
}

afterEach(() => vi.unstubAllEnvs());

describe("live payment commercial gate", () => {
  it("does not query commercial configuration while Paystack remains in test mode", async () => {
    vi.stubEnv("ENABLE_LIVE_PAYMENTS", "false");
    const { client, from } = clientReturning({ data: null, error: null });
    await expect(assertLivePaymentCommercialReadiness(client)).resolves.toBeUndefined();
    expect(from).not.toHaveBeenCalled();
  });

  it("blocks live checkout when the active assumptions are incomplete", async () => {
    vi.stubEnv("ENABLE_LIVE_PAYMENTS", "true");
    const assumptions = structuredClone(DEFAULT_FINANCIAL_CONFIG);
    assumptions.targetOperatingMarginBps = 0;
    assumptions.paymentPercentageFeeBps = { online: 0, bank_transfer: 0 };
    assumptions.paymentFixedFeeKobo = { online: 0, bank_transfer: 0 };
    const { client, from } = clientReturning({ data: { assumptions }, error: null });
    await expect(assertLivePaymentCommercialReadiness(client)).rejects.toThrow("Live payment checkout is paused");
    expect(from).toHaveBeenCalledWith("pricing_configuration_versions");
  });

  it("allows live checkout only with a reviewed active configuration", async () => {
    vi.stubEnv("ENABLE_LIVE_PAYMENTS", "true");
    const assumptions = structuredClone(DEFAULT_FINANCIAL_CONFIG);
    assumptions.expectedFailedDeliveryCost = { amountKobo: 5_000, justification: "Approved launch allowance." };
    const { client } = clientReturning({ data: { assumptions }, error: null });
    await expect(assertLivePaymentCommercialReadiness(client, new Date("2026-11-30T12:00:00.000Z"))).resolves.toBeUndefined();
  });

  it("fails closed when readiness cannot be checked", async () => {
    vi.stubEnv("ENABLE_LIVE_PAYMENTS", "true");
    const { client } = clientReturning({ data: null, error: new Error("database unavailable") });
    await expect(assertLivePaymentCommercialReadiness(client)).rejects.toThrow("Live payment safety checks are temporarily unavailable");
  });
});
