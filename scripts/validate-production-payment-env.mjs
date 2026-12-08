import { pathToFileURL } from "node:url";
import { configureProductionPaystackWebhook } from "./configure-paystack-production-webhook.mjs";

const PRODUCTION_ORIGIN = "https://dovidlogistics.com";

function normalizedOrigin(value) {
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

export function validateProductionPaymentEnvironment(environment = process.env) {
  if (environment.CONTEXT !== "production") {
    return { skipped: true, warnings: [], message: "Production payment validation skipped outside the Netlify production context." };
  }

  const errors = [];
  const warnings = [];

  if (environment.ENABLE_PUBLIC_BOOKINGS !== "true") errors.push("ENABLE_PUBLIC_BOOKINGS must be true for the production payment launch.");
  if (environment.ENABLE_LIVE_PAYMENTS !== "true") errors.push("ENABLE_LIVE_PAYMENTS must be true for the production payment launch.");
  if (!environment.PAYSTACK_SECRET_KEY?.startsWith("sk_live_")) errors.push("PAYSTACK_SECRET_KEY must contain a Paystack live secret key.");
  if (normalizedOrigin(environment.NEXT_PUBLIC_APP_URL) !== PRODUCTION_ORIGIN) errors.push(`NEXT_PUBLIC_APP_URL must use ${PRODUCTION_ORIGIN}.`);

  for (const name of ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY"]) {
    if (!environment[name]) errors.push(`${name} is required for production payment processing.`);
  }

  if (!environment.PAYSTACK_WEBHOOK_SECRET?.startsWith("whsec_")) {
    warnings.push("PAYSTACK_WEBHOOK_SECRET is not configured; the verified legacy Paystack signature remains active.");
  }

  if (errors.length) throw new Error(`Production payment environment is not ready:\n- ${errors.join("\n- ")}`);
  return { skipped: false, warnings, message: "Production Paystack environment validation passed." };
}

export async function verifyProductionPaystackCredential(environment = process.env, fetchImplementation = fetch) {
  const secretKey = environment.PAYSTACK_SECRET_KEY;
  if (environment.CONTEXT !== "production") return { skipped: true, status: null };
  if (!secretKey?.startsWith("sk_live_")) throw new Error("Paystack live credential verification requires a protected live secret key.");

  let response;
  try {
    response = await fetchImplementation("https://api.paystack.co/balance", {
      headers: { Authorization: `Bearer ${secretKey}` },
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new Error("Paystack live credential verification could not reach the provider.");
  }

  let body;
  try {
    body = await response.json();
  } catch {
    throw new Error("Paystack live credential verification returned an invalid response.");
  }
  if (!response.ok || body?.status !== true) {
    throw new Error(`Paystack rejected the production credential verification request (HTTP ${response.status}).`);
  }
  return { skipped: false, status: response.status };
}

function isDirectExecution() {
  return process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
}

if (isDirectExecution()) {
  try {
    const result = validateProductionPaymentEnvironment();
    console.log(result.message);
    for (const warning of result.warnings) console.warn(`Warning: ${warning}`);
    if (!result.skipped) {
      const provider = await verifyProductionPaystackCredential();
      console.log(`Paystack live credential verification passed (HTTP ${provider.status}).`);
      if (process.env.CONFIGURE_PAYSTACK_PRODUCTION_WEBHOOK === "true") {
        const webhook = await configureProductionPaystackWebhook();
        if (webhook.deliveryVerified) {
          const statusSuffix = webhook.pingStatus === null ? "" : ` (HTTP ${webhook.pingStatus})`;
          console.log(`Paystack production webhook ${webhook.action}; signed ping passed${statusSuffix}.`);
        } else {
          console.log(`Paystack production webhook ${webhook.action}; signed ping request accepted. Confirm delivery in the final-domain request and application logs.`);
        }
      }
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Production payment environment validation failed.");
    process.exitCode = 1;
  }
}
