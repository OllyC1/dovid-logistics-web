import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createRecoveryGrant, verifyRecoveryGrant } from "@/lib/auth/recovery-grant";

describe("password recovery grants", () => {
  const original = process.env.SUPABASE_SERVICE_ROLE_KEY;

  beforeEach(() => { process.env.SUPABASE_SERVICE_ROLE_KEY = "controlled-test-service-key-with-enough-entropy"; });
  afterEach(() => {
    if (original === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = original;
  });

  it("binds a short-lived grant to the verified user and exact recovery session", () => {
    const now = Date.UTC(2026, 10, 29, 4, 0, 0);
    const grant = createRecoveryGrant("11111111-1111-4111-8111-111111111111", "recovery-access-token", now);
    expect(verifyRecoveryGrant(grant, "11111111-1111-4111-8111-111111111111", "recovery-access-token", now + 60_000)).toBe(true);
    expect(verifyRecoveryGrant(grant, "22222222-2222-4222-8222-222222222222", "recovery-access-token", now + 60_000)).toBe(false);
    expect(verifyRecoveryGrant(grant, "11111111-1111-4111-8111-111111111111", "different-session", now + 60_000)).toBe(false);
  });

  it("rejects tampering and expiry", () => {
    const now = Date.UTC(2026, 10, 29, 4, 0, 0);
    const grant = createRecoveryGrant("11111111-1111-4111-8111-111111111111", "recovery-access-token", now);
    expect(verifyRecoveryGrant(`${grant}x`, "11111111-1111-4111-8111-111111111111", "recovery-access-token", now)).toBe(false);
    expect(verifyRecoveryGrant(grant, "11111111-1111-4111-8111-111111111111", "recovery-access-token", now + 16 * 60_000)).toBe(false);
  });
});
