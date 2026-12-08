import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { validateProductionPaymentEnvironment, verifyProductionPaystackCredential } from "../../scripts/validate-production-payment-env.mjs";

const readyEnvironment = {
  CONTEXT: "production",
  ENABLE_PUBLIC_BOOKINGS: "true",
  ENABLE_LIVE_PAYMENTS: "true",
  PAYSTACK_SECRET_KEY: "sk_live_redacted",
  PAYSTACK_WEBHOOK_SECRET: "whsec_redacted",
  NEXT_PUBLIC_APP_URL: "https://dovidlogistics.com/",
  NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "redacted",
  SUPABASE_SERVICE_ROLE_KEY: "redacted",
};

describe("production payment environment", () => {
  it("accepts the approved production shape without exposing secrets", () => {
    expect(validateProductionPaymentEnvironment(readyEnvironment)).toMatchObject({ skipped: false, warnings: [] });
  });

  it("fails closed when live payments use a test key", () => {
    expect(() => validateProductionPaymentEnvironment({ ...readyEnvironment, PAYSTACK_SECRET_KEY: "sk_test_redacted" })).toThrow("Paystack live secret key");
  });

  it("fails closed when callbacks would use a non-production origin", () => {
    expect(() => validateProductionPaymentEnvironment({ ...readyEnvironment, NEXT_PUBLIC_APP_URL: "https://dovid-logistics-prelaunch.netlify.app" })).toThrow("https://dovidlogistics.com");
  });

  it("allows non-production builds without live credentials", () => {
    expect(validateProductionPaymentEnvironment({ CONTEXT: "deploy-preview" })).toMatchObject({ skipped: true });
  });

  it("runs before the production Netlify build", () => {
    expect(readFileSync("netlify.toml", "utf8")).toContain('command = "npm run validate:payments:production && npm run build"');
  });

  it("verifies the protected live key against Paystack without consuming the returned balance", async () => {
    const providerResponse = { status: true, data: [{ currency: "NGN", balance: 123456 }] };
    const fetchImplementation = vi.fn().mockResolvedValue(new Response(JSON.stringify(providerResponse), { status: 200 }));
    await expect(verifyProductionPaystackCredential(readyEnvironment, fetchImplementation)).resolves.toEqual({ skipped: false, status: 200 });
    expect(fetchImplementation).toHaveBeenCalledWith("https://api.paystack.co/balance", expect.objectContaining({
      headers: { Authorization: "Bearer sk_live_redacted" },
    }));
  });

  it("fails closed when Paystack rejects the live credential", async () => {
    const fetchImplementation = vi.fn().mockResolvedValue(new Response(JSON.stringify({ status: false }), { status: 401 }));
    await expect(verifyProductionPaystackCredential(readyEnvironment, fetchImplementation)).rejects.toThrow("HTTP 401");
  });
});
