# Launch commercial approval

This record turns the remaining pricing decision into an explicit founder review. It does not change live quotes. Prepare a draft in **Super Admin → Cost configuration**, review the difference in **Pricing history**, and activate it only after the values below are approved.

## Current hosted position — 30 November 2026

- The active standard rate card is non-provisional and starts at ₦1,800 for up to 3 km, rising through the recorded distance bands.
- The active cost configuration records a **0% target operating margin**.
- Online and bank-transfer payment costs are both recorded as **0% + ₦0**.
- Expected failed-delivery cost is ₦0 with a planning note that measured data is still pending.
- Return delivery is charged separately; route-specific launch expense is currently recorded as ₦0.
- Live Paystack remains disabled, so these gaps have not caused a real settlement loss. They must be resolved before live payments.

An active rate card is not, by itself, commercial approval. The Super Admin launch panel now reports these assumptions as actions required rather than describing pricing as ready.

## Provider-cost evidence

Paystack's current Nigeria pricing page records local transactions at **1.5% + ₦100**, with the ₦100 component waived for transactions below ₦2,500 and the total local transaction fee capped at ₦2,000:

- https://paystack.com/pricing
- https://support.paystack.com/en/articles/2130306

The pricing engine can represent the percentage, fixed fee, waiver threshold and fee cap independently for online and bank-transfer checkout. Provider pricing must be rechecked before activation and again before enabling live mode.

## Decisions required

| Decision | Current record | Founder approval required |
| --- | --- | --- |
| Target operating margin | 0 basis points | Approve a positive target, or record a time-limited and reasoned launch exception |
| Online payment fee | 0% + ₦0 | Confirm who bears the provider fee and record the reviewed percentage, fixed fee, waiver and cap |
| Bank-transfer checkout fee | 0% + ₦0 | Confirm the applicable Paystack channel pricing and record the same four fields |
| Failed-delivery allowance | ₦0 planning placeholder | Approve a measured allowance or an explicit temporary launch value and review date |
| Tax treatment | None / 0% | Confirm with the company's accountant; do not infer a tax position from software defaults |
| Rate-card bands | Active | Confirm the customer prices after the reviewed costs and margin are applied |
| Promotions below the floor | Inactive codes exist | Keep Super-Admin-only; approve each exception reason and exposure limit before activation |

## Mobile review workflow

1. Open **Super Admin → Cost configuration** on a 375px or 390px screen.
2. Expand **Prepare cost changes**, then expand **Payment-provider costs**.
3. Enter the reviewed margin and provider fee values. Values labelled basis points use `150 = 1.5%`.
4. Record a clear change reason and create a draft. Customer pricing does not change at this step.
5. Open **Pricing history**, compare every changed assumption, and confirm the new quote floor against representative short, medium, long and multi-stop Ibadan routes.
6. Activate only the approved version. Historic quotes and orders remain bound to their original versions.
7. Repeat Paystack TEST sender, receiver and supplemental payment journeys on the activated version.

Do not enable live Paystack until the Super Admin launch panel reports commercial pricing ready and the provider, field-device, coverage and recovery gates in [production-readiness.md](./production-readiness.md) are complete.

Live checkout also enforces this rule server-side. When `ENABLE_LIVE_PAYMENTS=true`, both main and supplemental payment-intent reservation query the effective active cost configuration before reading or writing any payment intent. Missing or incomplete assumptions pause checkout with a temporary-unavailability response. Paystack TEST checkout remains available while live mode is disabled so controlled acceptance can continue.
