import { pathToFileURL } from "node:url";

export const PAYSTACK_PRODUCTION_WEBHOOK_URL = "https://dovidlogistics.com/api/payments/webhook";
export const PAYSTACK_PAYMENT_EVENTS = [
  "charge.success",
  "charge.failed",
  "refund.pending",
  "refund.processing",
  "refund.needs-attention",
  "refund.failed",
  "refund.processed",
  "charge.dispute.create",
  "charge.dispute.remind",
  "charge.dispute.resolve",
];

const API_BASE = "https://api.paystack.co";

async function paystackRequest(path, options, secretKey, fetchImplementation) {
  let response;
  try {
    response = await fetchImplementation(`${API_BASE}${path}`, {
      method: options.method,
      headers: {
        Authorization: `Bearer ${secretKey}`,
        ...(options.body ? { "Content-Type": "application/json" } : {}),
      },
      ...(options.body ? { body: JSON.stringify(options.body) } : {}),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new Error("Paystack webhook configuration could not reach the provider.");
  }

  let body;
  try {
    body = await response.json();
  } catch {
    throw new Error("Paystack webhook configuration returned an invalid response.");
  }
  if (!response.ok || body?.status !== true) {
    throw new Error(`Paystack webhook configuration ${options.method} ${path.split("?")[0]} failed (HTTP ${response.status}).`);
  }
  return body;
}

async function findEndpoint(secretKey, fetchImplementation) {
  let cursor = null;
  do {
    const suffix = cursor ? `&next=${encodeURIComponent(cursor)}` : "";
    const result = await paystackRequest(`/integration/webhooks/endpoints?limit=50${suffix}`, { method: "GET" }, secretKey, fetchImplementation);
    const endpoint = result.data?.find(item => item.webhook_url === PAYSTACK_PRODUCTION_WEBHOOK_URL);
    if (endpoint) return endpoint;
    cursor = result.meta?.next ?? null;
  } while (cursor);
  return null;
}

export async function configureProductionPaystackWebhook(environment = process.env, fetchImplementation = fetch) {
  if (environment.CONTEXT !== "production" || environment.CONFIGURE_PAYSTACK_PRODUCTION_WEBHOOK !== "true") {
    return { skipped: true, action: "skipped", pingStatus: null };
  }
  const secretKey = environment.PAYSTACK_SECRET_KEY;
  if (!secretKey?.startsWith("sk_live_")) throw new Error("Paystack webhook configuration requires a protected live secret key.");

  const existing = await findEndpoint(secretKey, fetchImplementation);
  let endpoint;
  let action;
  if (existing) {
    if (!/^WHK_[A-Za-z0-9]+$/.test(existing.webhook_url_code ?? "")) throw new Error("Paystack returned an invalid webhook endpoint code.");
    const updated = await paystackRequest(`/integration/webhooks/endpoints/${encodeURIComponent(existing.webhook_url_code)}`, {
      method: "PATCH",
      body: {
        name: "Dovid Logistics production payments",
        url: PAYSTACK_PRODUCTION_WEBHOOK_URL,
        events: ["*"],
        enabled: true,
      },
    }, secretKey, fetchImplementation);
    endpoint = updated.data;
    action = "updated";
  } else {
    const created = await paystackRequest("/integration/webhooks/endpoints", {
      method: "POST",
      body: {
        name: "Dovid Logistics production payments",
        url: PAYSTACK_PRODUCTION_WEBHOOK_URL,
        events: ["*"],
      },
    }, secretKey, fetchImplementation);
    endpoint = created.data;
    action = "created";
  }

  if (!/^WHK_[A-Za-z0-9]+$/.test(endpoint?.webhook_url_code ?? "")) throw new Error("Paystack did not return a valid webhook endpoint code.");
  const ping = await paystackRequest(`/integration/webhooks/endpoints/${encodeURIComponent(endpoint.webhook_url_code)}/ping`, { method: "POST" }, secretKey, fetchImplementation);
  const rawPingStatus = ping.data?.http_status ?? ping.data?.status_code ?? ping.data?.statusCode ?? null;
  const pingStatus = rawPingStatus === null ? null : Number(rawPingStatus);
  const hasValidPingStatus = Number.isInteger(pingStatus) && pingStatus >= 200 && pingStatus < 300;
  const hasInvalidPingStatus = pingStatus !== null && !hasValidPingStatus;
  if (ping.data?.ok === false || hasInvalidPingStatus) {
    throw new Error("Paystack could not deliver a signed ping to the production webhook.");
  }
  return {
    skipped: false,
    action,
    pingAccepted: true,
    deliveryVerified: ping.data?.ok === true || hasValidPingStatus,
    pingStatus,
  };
}

function formatPingResult(result) {
  if (result.deliveryVerified) {
    const statusSuffix = result.pingStatus === null ? "" : ` (HTTP ${result.pingStatus})`;
    return `signed ping passed${statusSuffix}`;
  }
  return "signed ping request accepted; confirm delivery in the final-domain request and application logs";
}

function isDirectExecution() {
  return process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
}

if (isDirectExecution()) {
  try {
    const result = await configureProductionPaystackWebhook();
    if (result.skipped) console.log("Paystack production webhook configuration skipped.");
    else console.log(`Paystack production webhook ${result.action}; ${formatPingResult(result)}.`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Paystack webhook configuration failed.");
    process.exitCode = 1;
  }
}
