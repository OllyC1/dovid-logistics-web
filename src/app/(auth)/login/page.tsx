import { redirect } from "next/navigation";
import { AuthForm } from "@/components/account/auth-form";
import { getAuthenticatedRole } from "@/lib/auth/roles";
import { postLoginDestination } from "@/lib/auth/role-resolution";

export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ passwordReset?: string }> }) {
  const [{ passwordReset }, auth] = await Promise.all([searchParams, getAuthenticatedRole().catch(() => null)]);
  if (auth) redirect(postLoginDestination(auth.staffRole, auth.staffStatus, auth.currentAal));

  return <>
    <p className="eyebrow">Welcome back</p>
    <h1 className="mt-3 text-3xl font-extrabold text-navy">Log in to your account</h1>
    <p className="mt-3 text-sm leading-6 text-slate">Customers, administrators and riders use one secure Dovid app.</p>
    {passwordReset === "1" ? <p role="status" className="mt-5 rounded-2xl bg-emerald-50 p-4 text-sm font-semibold leading-6 text-emerald-900">Your password has been updated securely. Log in with your new password.</p> : null}
    <div className="mt-8"><AuthForm mode="login" /></div>
  </>;
}
