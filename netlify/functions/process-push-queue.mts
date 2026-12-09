import type { Config } from "@netlify/functions";

export default async function processPushQueue() {
  // Match the production-proven email worker path. Netlify injects these values
  // into the scheduled function's Node runtime when the function is bundled.
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  const secret = process.env.PUSH_WORKER_SECRET;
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

