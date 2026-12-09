import type { Config } from "@netlify/functions";

export default async function processPushQueue() {
  const appUrl = Netlify.env.get("NEXT_PUBLIC_APP_URL");
  const secret = Netlify.env.get("PUSH_WORKER_SECRET");
  if (!appUrl || !secret) return new Response("Push worker is not configured", { status: 503 });
  const response = await fetch(`${appUrl}/api/internal/push/process`, {
    method: "POST",
    headers: { Authorization: `Bearer ${secret}` }
  });
  return new Response(await response.text(), {
    status: response.status,
    headers: { "content-type": "application/json" }
  });
}

export const config: Config = { schedule: "* * * * *" };

