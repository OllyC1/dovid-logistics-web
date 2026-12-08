# Paystack live activation

The application uses Paystack hosted checkout and does not require a browser-exposed public key. Store every Paystack credential only in Netlify's server-side environment configuration.

## Production environment

Configure these values in the Netlify `production` context:

- `ENABLE_LIVE_PAYMENTS=true`
- `PAYSTACK_SECRET_KEY`: the Live Mode secret key beginning with `sk_live_`
- `NEXT_PUBLIC_APP_URL=https://dovidlogistics.com`
- `PAYSTACK_WEBHOOK_SECRET`: the Live Mode signing secret beginning with `whsec_`, when Paystack exposes signing-secret management for the account

Keep `ENABLE_LIVE_PAYMENTS=false` and Test Mode credentials in development, branch-deploy and deploy-preview contexts. Never paste a live secret into source control, a `NEXT_PUBLIC_` variable, a support message or build output.

The Netlify production build runs `npm run validate:payments:production` before compiling. It fails closed if live payments are disabled, the protected key is not a Live Mode key, the canonical callback origin is wrong, public booking is disabled, required Supabase server configuration is missing, or Paystack rejects the key. Credential verification follows Paystack's documented server check by making a read-only `GET /balance` request; the response body and balance are never logged or persisted. A failed build leaves the previous production deploy serving traffic.

## Paystack dashboard

Configure the Live Mode webhook endpoint as:

`https://dovidlogistics.com/api/payments/webhook`

The checkout callback is generated as:

`https://dovidlogistics.com/pay/callback`

Subscribe the webhook to `charge.success`, `charge.failed`, `refund.pending`, `refund.processing`, `refund.needs-attention`, `refund.failed`, `refund.processed`, `charge.dispute.create`, `charge.dispute.remind`, and `charge.dispute.resolve`.

For an authorized first-time activation, set the production-only `CONFIGURE_PAYSTACK_PRODUCTION_WEBHOOK=true` flag for one Git-connected deploy. The production validator idempotently creates or updates the endpoint through Paystack's official Webhook Endpoints API, subscribes it to every event currently available in Paystack's catalog (including the payment, refund and dispute events above), and asks Paystack to send a signed ping. When Paystack returns the delivery status, a non-`2xx` result fails the build. Some successful API responses omit that delivery detail; in that case, verify the actual request and stored event in the final-domain logs before declaring the webhook operational. Remove the flag after the one-time activation attempt; ordinary releases then perform only the read-only credential check.

The endpoint verifies the timestamped `Paystack-Signature` when a Live Mode signing secret is configured. It also verifies Paystack's legacy `x-paystack-signature` using the server-only API secret during the provider migration. A callback alone never settles an order: the server re-verifies the provider reference, successful state, exact NGN amount, currency and live provider domain.

## Release verification

After the production deploy succeeds:

1. Confirm an unsigned webhook request is rejected.
2. Create one founder-authorized low-value live order using non-customer test contact details.
3. Confirm Paystack hosted checkout uses Live Mode and returns to the final-domain callback.
4. Confirm one signed event, one transaction and one paid intent are recorded for the provider reference.
5. Replay the provider event and confirm it is acknowledged without a second transaction, receipt or conversion.
6. Confirm dispatch clearance becomes available only after verified settlement.
7. Confirm payment receipts and analytics contain no credentials, private tracking token or customer personal information.

Do not enter a real card or create a live charge without explicit authorization for the amount and payer.
