import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { RecoveryPasswordForm } from "@/components/account/account-forms";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { RECOVERY_GRANT_COOKIE, verifyRecoveryGrant } from "@/lib/auth/recovery-grant";

export const dynamic = "force-dynamic";

export default async function ResetPasswordPage() {
  const supabase = await createSupabaseServerClient();
  const [{ data: { user } }, { data: { session } }, cookieStore] = await Promise.all([
    supabase.auth.getUser(),
    supabase.auth.getSession(),
    cookies(),
  ]);
  const recoveryGrant = cookieStore.get(RECOVERY_GRANT_COOKIE)?.value;
  if (!user || !session || !verifyRecoveryGrant(recoveryGrant, user.id, session.access_token)) {
    redirect("/forgot-password?reason=session-expired");
  }

  return <>
    <p className="eyebrow">Choose a password</p>
    <h1 className="mt-3 text-3xl font-extrabold text-navy">Complete password recovery</h1>
    <p className="mt-4 leading-7 text-slate">You opened a verified email recovery link. Choose a new password; your current password is not required here.</p>
    <div className="mt-7"><RecoveryPasswordForm /></div>
  </>;
}
