"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { parseAuthCallbackUrl, type AuthCallback } from "@/lib/auth/callback";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

type OtpCallback = Extract<AuthCallback, { method: "otp" }>;

async function verify(callback: Exclude<AuthCallback, { method: "error" }>) {
  const supabase = createSupabaseBrowserClient();
  const result = callback.method === "otp"
    ? await supabase.auth.verifyOtp({ token_hash: callback.tokenHash, type: callback.type })
    : await supabase.auth.setSession({ access_token: callback.accessToken, refresh_token: callback.refreshToken });
  if (result.error) throw result.error;
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw error ?? new Error("Verified user unavailable");
  window.location.replace(callback.next);
}

export default function AuthCompletePage() {
  const [failed, setFailed] = useState(false);
  const [recovery, setRecovery] = useState<OtpCallback | null>(null);
  const [working, setWorking] = useState(false);

  useEffect(() => {
    let active = true;
    async function completeAuthentication() {
      const callback = parseAuthCallbackUrl(window.location.href);
      if (callback.method === "error") {
        window.history.replaceState(null, "", `/auth/complete?next=${encodeURIComponent(callback.next)}`);
        if (active) setFailed(true);
        return;
      }
      if (callback.method === "otp" && callback.type === "recovery") {
        window.history.replaceState(null, "", `/auth/complete?next=${encodeURIComponent(callback.next)}`);
        if (active) setRecovery(callback);
        return;
      }
      window.history.replaceState(null, "", `/auth/complete?next=${encodeURIComponent(callback.next)}`);
      try {
        await verify(callback);
      } catch {
        if (active) setFailed(true);
      }
    }
    void completeAuthentication();
    return () => { active = false; };
  }, []);

  return <section className="container max-w-xl py-20 text-center" aria-labelledby="auth-complete-title">
    <p className="eyebrow">Secure account verification</p>
    <h1 id="auth-complete-title" className="mt-3 text-3xl font-extrabold text-navy">{failed ? "This link cannot be used" : recovery ? "Continue password reset" : "Confirming your secure link…"}</h1>
    <p className="mt-4 leading-7 text-slate">{failed ? "The link may have expired or already been used. Request a fresh password-reset email and use its newest link." : recovery ? "Tap the button below to verify this single-use link and choose your new password." : "Please wait while we verify your account and protect your session."}</p>
    {recovery ? <form action="/auth/confirm" method="post" className="mt-7" onSubmit={() => setWorking(true)}>
      <input type="hidden" name="token_hash" value={recovery.tokenHash} />
      <input type="hidden" name="type" value="recovery" />
      <input type="hidden" name="next" value="/reset-password" />
      <Button type="submit" className="w-full sm:w-auto" disabled={working}>{working ? "Verifying secure link…" : "Continue to reset password"}</Button>
    </form> : null}
    {failed ? <div className="mt-7 grid gap-3 sm:flex sm:justify-center"><Link className="inline-flex min-h-11 items-center justify-center rounded-xl bg-orange px-5 font-bold text-white" href="/forgot-password">Request a new link</Link><Link className="inline-flex min-h-11 items-center justify-center rounded-xl px-5 font-bold text-orange" href="/login">Return to login</Link></div> : null}
  </section>;
}
