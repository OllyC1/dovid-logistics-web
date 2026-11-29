import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { requireServerEnv } from "@/lib/env";

export const RECOVERY_GRANT_COOKIE = "dovid-password-recovery";
export const RECOVERY_GRANT_TTL_SECONDS = 15 * 60;

function sessionFingerprint(accessToken: string) {
  return createHash("sha256").update(accessToken).digest("base64url");
}

function signingKey() {
  return createHmac("sha256", requireServerEnv("SUPABASE_SERVICE_ROLE_KEY"))
    .update("dovid-password-recovery-v1")
    .digest();
}

function signature(payload: string) {
  return createHmac("sha256", signingKey()).update(payload).digest("base64url");
}

export function createRecoveryGrant(userId: string, accessToken: string, now = Date.now()) {
  const expiresAt = Math.floor(now / 1000) + RECOVERY_GRANT_TTL_SECONDS;
  const payload = `${userId}.${expiresAt}.${sessionFingerprint(accessToken)}`;
  return `${payload}.${signature(payload)}`;
}

export function verifyRecoveryGrant(value: string | undefined, userId: string, accessToken: string, now = Date.now()) {
  if (!value) return false;
  const parts = value.split(".");
  if (parts.length !== 4) return false;
  const [grantUserId, rawExpiry, grantFingerprint, suppliedSignature] = parts;
  const expiresAt = Number(rawExpiry);
  if (grantUserId !== userId || !Number.isSafeInteger(expiresAt) || expiresAt <= Math.floor(now / 1000)) return false;
  if (grantFingerprint !== sessionFingerprint(accessToken)) return false;
  const payload = `${grantUserId}.${rawExpiry}.${grantFingerprint}`;
  const expected = Buffer.from(signature(payload));
  const supplied = Buffer.from(suppliedSignature);
  return expected.length === supplied.length && timingSafeEqual(expected, supplied);
}

export function recoveryGrantCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: RECOVERY_GRANT_TTL_SECONDS,
  };
}
