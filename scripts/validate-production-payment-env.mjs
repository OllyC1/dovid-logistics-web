import { pathToFileURL } from "node:url";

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

function isDirectExecution() {
  return process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
}

if (isDirectExecution()) {
  try {
    const result = validateProductionPaymentEnvironment();
    console.log(result.message);
    for (const warning of result.warnings) console.warn(`Warning: ${warning}`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Production payment environment validation failed.");
    process.exitCode = 1;
  }
}
