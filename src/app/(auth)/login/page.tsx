import { redirect } from "next/navigation";
import { AuthForm } from "@/components/account/auth-form";
import { getAuthenticatedRole } from "@/lib/auth/roles";
import { postLoginDestination } from "@/lib/auth/role-resolution";

export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ passwordReset?: string; signedOut?: string; signOutError?: string }> }) {
  const [{ passwordReset, signedOut, signOutError }, auth] = await Promise.all([searchParams, getAuthenticatedRole().catch(() => null)]);
  if (auth && signedOut !== "1" && signOutError !== "1") redirect(postLoginDestination(auth.staffRole, auth.staffStatus, auth.currentAal));

  return <>
    <p className="eyebrow">Welcome back</p>
    <h1 className="mt-3 text-3xl font-extrabold text-navy">Log in to your account</h1>
    <p className="mt-3 text-sm leading-6 text-slate">Customers, administrators and riders use one secure Dovid app.</p>
    {signedOut === "1" ? <p role="status" className="mt-5 rounded-2xl bg-emerald-50 p-4 text-sm font-semibold leading-6 text-emerald-900">You are securely logged out. Log in again whenever you are ready.</p> : null}
    {signOutError === "1" ? <p role="alert" className="mt-5 rounded-2xl bg-red-50 p-4 text-sm font-semibold leading-6 text-red-800">We could not complete logout. Please try again or log in to continue securely.</p> : null}
    {passwordReset === "1" ? <p role="status" className="mt-5 rounded-2xl bg-emerald-50 p-4 text-sm font-semibold leading-6 text-emerald-900">Your password has been updated securely. Log in with your new password.</p> : null}
    <div className="mt-8"><AuthForm mode="login" /></div>
  </>;
}
