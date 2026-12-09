import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getStaffAuthorization } from "@/lib/auth/staff";
import { publicEnv } from "@/lib/env";

export const runtime = "nodejs";

const subscriptionSchema = z.object({
  endpoint: z.string().url().max(2048).refine(value => value.startsWith("https://")),
  expirationTime: z.number().nullable().optional(),
  keys: z.object({
    p256dh: z.string().min(20).max(512),
    auth: z.string().min(8).max(512)
  })
});

function sameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  return Boolean(origin && origin === new URL(publicEnv.NEXT_PUBLIC_APP_URL).origin);
}

function noStore(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });
}

export async function GET() {
  const auth = await getStaffAuthorization();
  if (!auth) return noStore({ error: "Unauthorized" }, 401);
  const publicKey = process.env.WEB_PUSH_VAPID_PUBLIC_KEY;
  const { count, error } = await auth.admin.from("push_subscriptions")
    .select("id", { count: "exact", head: true })
    .eq("user_id", auth.user.id)
    .eq("status", "active");
  if (error) return noStore({ error: "Could not read alert settings" }, 503);
  return noStore({ configured: Boolean(publicKey), subscribed: (count ?? 0) > 0, publicKey: publicKey ?? null });
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return noStore({ error: "Invalid request origin" }, 403);
  const auth = await getStaffAuthorization();
  if (!auth) return noStore({ error: "Unauthorized" }, 401);
  const parsed = subscriptionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return noStore({ error: "Invalid push subscription" }, 400);
  const userAgent = request.headers.get("user-agent")?.slice(0, 500) ?? null;
  const { error } = await auth.admin.from("push_subscriptions").upsert({
    user_id: auth.user.id,
    endpoint: parsed.data.endpoint,
    p256dh: parsed.data.keys.p256dh,
    auth: parsed.data.keys.auth,
    user_agent: userAgent,
    status: "active",
    failure_count: 0,
    last_error_code: null,
    updated_at: new Date().toISOString()
  }, { onConflict: "endpoint" });
  if (error) return noStore({ error: "Could not enable device alerts" }, 503);
  return noStore({ subscribed: true });
}

export async function DELETE(request: NextRequest) {
  if (!sameOrigin(request)) return noStore({ error: "Invalid request origin" }, 403);
  const auth = await getStaffAuthorization();
  if (!auth) return noStore({ error: "Unauthorized" }, 401);
  const parsed = z.object({ endpoint: z.string().url().max(2048) }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return noStore({ error: "Invalid push subscription" }, 400);
  const { error } = await auth.admin.from("push_subscriptions").update({
    status: "revoked",
    updated_at: new Date().toISOString()
  }).eq("user_id", auth.user.id).eq("endpoint", parsed.data.endpoint);
  if (error) return noStore({ error: "Could not disable device alerts" }, 503);
  return noStore({ subscribed: false });
}

