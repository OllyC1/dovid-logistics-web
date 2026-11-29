import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const completion = readFileSync("src/app/auth/complete/page.tsx", "utf8");
const confirmation = readFileSync("src/app/auth/confirm/route.ts", "utf8");
const resetPage = readFileSync("src/app/(auth)/reset-password/page.tsx", "utf8");
const resetAction = readFileSync("src/features/account/actions.ts", "utf8");

describe("password recovery session handoff", () => {
  it("keeps email scanners away from the single-use verification call", () => {
    expect(completion).toContain('action="/auth/confirm"');
    expect(completion).toContain('method="post"');
    expect(completion).toContain("window.history.replaceState");
    expect(confirmation).toContain("supabase.auth.verifyOtp");
  });

  it("sets a server cookie bound to the verified recovery session", () => {
    expect(confirmation).toContain("createRecoveryGrant");
    expect(confirmation).toContain("response.cookies.set");
    expect(resetPage).toContain("verifyRecoveryGrant");
    expect(resetPage).toContain('redirect("/forgot-password?reason=session-expired")');
  });

  it("requires and consumes the recovery grant when changing the password", () => {
    expect(resetAction).toContain("verifyRecoveryGrant");
    expect(resetAction).toContain("cookieStore.delete(RECOVERY_GRANT_COOKIE)");
    expect(resetAction).toContain('redirect("/login?passwordReset=1")');
  });
});
