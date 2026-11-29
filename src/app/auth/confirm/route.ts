import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { publicEnv } from "@/lib/env";
import { createRecoveryGrant, RECOVERY_GRANT_COOKIE, recoveryGrantCookieOptions } from "@/lib/auth/recovery-grant";

const recoverySchema = z.object({
  token_hash: z.string().min(20).max(512),
  type: z.literal("recovery"),
  next: z.literal("/reset-password").default("/reset-password"),
});

function appUrl(path: string, request: NextRequest) {
  return new URL(path, publicEnv.NEXT_PUBLIC_APP_URL || request.url);
}

function failedResponse(request: NextRequest) {
  const destination = appUrl("/auth/complete", request);
  destination.searchParams.set("next", "/reset-password");
  destination.searchParams.set("error", "invalid_link");
  return NextResponse.redirect(destination, 303);
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  const permittedOrigins = new Set([new URL(request.url).origin, new URL(publicEnv.NEXT_PUBLIC_APP_URL || request.url).origin]);
  if (origin && !permittedOrigins.has(origin)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });

  const parsed = recoverySchema.safeParse(Object.fromEntries(await request.formData().catch(() => new FormData())));
  if (!parsed.success || !publicEnv.NEXT_PUBLIC_SUPABASE_URL || !publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY) return failedResponse(request);

  const response = NextResponse.redirect(appUrl(parsed.data.next, request), 303);
  const supabase = createServerClient(publicEnv.NEXT_PUBLIC_SUPABASE_URL, publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (items) => items.forEach(({ name, value, options }) => response.cookies.set(name, value, options)),
    },
  });
  const verified = await supabase.auth.verifyOtp({ token_hash: parsed.data.token_hash, type: parsed.data.type });
  if (verified.error || !verified.data.user || !verified.data.session) return failedResponse(request);

  response.cookies.set(RECOVERY_GRANT_COOKIE, createRecoveryGrant(verified.data.user.id, verified.data.session.access_token), recoveryGrantCookieOptions());
  return response;
}
