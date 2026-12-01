# Launch commercial approval

This record captures the founder-authorized commercial configuration now used by quotes. Future changes must still be prepared in **Super Admin → Cost configuration**, reviewed in **Pricing history**, and explicitly activated.

## Current hosted position — 1 December 2026

- Commercial configuration version 3 is active and attributed to the verified founder Super Admin.
- The active standard rate card remains non-provisional and starts at ₦1,800 for up to 3 km, rising through the same seven recorded distance bands.
- The active cost configuration records a **20% target operating margin**.
- Online and bank-transfer checkout both record the current Paystack Nigeria local fee: **1.5% + ₦100**, with the fixed fee waived below ₦2,500 and the total provider fee capped at ₦2,000.
- Dovid absorbs that provider cost inside the profitability floor; the Paystack dashboard must not separately pass the same fee to the customer.
- Expected failed-delivery cost remains ₦0 under an explicit controlled-launch exception, not a planning placeholder. Review it after 20 failed attempts or by 1 January 2027, whichever occurs first.
- Return delivery is charged separately; route-specific launch expense is currently recorded as ₦0.
- Tax treatment remains `none` at 0%; software did not infer an accounting position. Live Paystack remains disabled pending the separate activation decision.

The commercial readiness check now has no software action outstanding. The change was dry-run in a rolled-back transaction, then applied atomically with one active configuration, one active standard card, seven copied bands and immutable creation, activation and commercial-approval audit events.

## Provider-cost evidence

Paystack's current Nigeria pricing page records local transactions at **1.5% + ₦100**, with the ₦100 component waived for transactions below ₦2,500 and the total local transaction fee capped at ₦2,000:

- https://paystack.com/pricing
- https://support.paystack.com/en/articles/2130306

The pricing engine can represent the percentage, fixed fee, waiver threshold and fee cap independently for online and bank-transfer checkout. Provider pricing must be rechecked before activation and again before enabling live mode.

## Recorded decisions

| Decision | Active record | Control |
| --- | --- | --- |
| Target operating margin | 2,000 basis points | Included in every profitability-floor calculation |
| Online payment fee | 1.5% + ₦100; waiver below ₦2,500; ₦2,000 cap | Dovid absorbs it in the floor; do not also enable dashboard fee pass-through |
| Bank-transfer checkout fee | 1.5% + ₦100; waiver below ₦2,500; ₦2,000 cap | Same Paystack local-channel rule and fee-bearer decision |
| Failed-delivery allowance | ₦0 explicit controlled-launch exception | Revisit after 20 failed attempts or by 1 January 2027 |
| Tax treatment | None / 0% | Preserved unchanged; external accounting confirmation is still required before treating it as tax advice |
| Rate-card bands | Active, non-provisional, seven bands | Customer bands unchanged; the profitability floor may raise an unsafe band price |
| Promotions below the floor | Inactive codes exist | Keep Super-Admin-only; approve each exception reason and exposure limit before activation |

## Mobile review workflow

1. Open **Super Admin → Cost configuration** on a 375px or 390px screen.
2. Expand **Prepare cost changes**, then expand **Payment-provider costs**.
3. Enter the reviewed margin and provider fee values. Values labelled basis points use `150 = 1.5%`.
4. Record a clear change reason and create a draft. Customer pricing does not change at this step.
5. Open **Pricing history**, compare every changed assumption, and confirm the new quote floor against representative short, medium, long and multi-stop Ibadan routes.
6. Activate only the approved version. Historic quotes and orders remain bound to their original versions.
7. Repeat Paystack TEST sender, receiver and supplemental payment journeys on the activated version.

Do not enable live Paystack until the separate provider activation, recovery-custody and accounting checks in [production-readiness.md](./production-readiness.md) are complete.

Live checkout also enforces this rule server-side. When `ENABLE_LIVE_PAYMENTS=true`, both main and supplemental payment-intent reservation query the effective active cost configuration before reading or writing any payment intent. Missing or incomplete assumptions pause checkout with a temporary-unavailability response. Paystack TEST checkout remains available while live mode is disabled so controlled acceptance can continue.
