# Mobile field acceptance

Use this checklist for the final physical-device gate. It is intentionally written for observation on a real mobile network, not browser emulation. Do not enable live Paystack, assisted-booking confirmation, or create a real delivery obligation for this exercise.

## Required devices and evidence

Run the complete customer journey on both:

- a lower-memory Android handset using a currently supported Chrome release (Chrome 111 or newer), ideally Android 9–11 with 2–3 GB RAM;
- an iPhone using Safari 16.4 or newer.

Run the staff journeys on at least the Android handset because administrators and riders are expected to work primarily from mobile.

For each journey record:

- device model, operating-system version and browser version;
- mobile network and approximate signal quality;
- start and finish time;
- the test order or request reference, never a payment secret or private access token;
- screenshots of any unclear, clipped, overlapping or unresponsive screen;
- the participant's own words when they hesitate or cannot identify the next action.

Use only controlled test identities, Paystack TEST mode and parcels that cannot create a real delivery obligation. Remove disposable test records through the approved cleanup workflow; do not delete financial or audit history directly.

## Participant rule

At least one participant should be unfamiliar with the application and not confident with online forms. Give only this opening instruction:

> Please use this website to arrange a delivery in Ibadan. Say what you expect each screen to do before you tap it.

Do not coach the participant unless they are stuck for 30 seconds. Record the exact label or instruction that failed to help them. A journey does not pass merely because an experienced team member can complete it.

## Customer and guest journey

1. Open the homepage from a new browser tab on the mobile network.
2. Open and close the menu immediately, before waiting for the page to finish loading.
3. Open **Log in**, return to the homepage, then start **Book a delivery** without signing in.
4. Search for a real pickup and destination in different Ibadan areas. Confirm that suggestions are understandable and the user never sees latitude or longitude fields.
5. Confirm that the address control explains when search is still getting ready and that typing is never silently ignored.
6. Add parcel details, sender and receiver phone numbers, with booking email left blank. Repeat once with an authorized test email.
7. Review the road route, pickup, destination, distance, price and payer before confirmation. Internal service-zone labels must not be shown.
8. Confirm a standard eligible TEST request only when verified capacity is available. If capacity is unavailable, confirm the page gives an honest next step and creates no delivery obligation.
9. Complete one Paystack TEST sender checkout and verify the return page, receipt destination, tracking link and exactly-once paid status.
10. Complete one receiver-pay TEST journey from the secure receiver link without creating a receiver account.
11. Track the test delivery from the private guest link and from the public tracking form.
12. Register a customer, verify the email, sign in, sign out, sign back in and complete password recovery. The public menu must not replace the customer workspace menu while signed in.

Pass only if every next action is visible without horizontal scrolling, every tap gives immediate feedback, browser back/forward navigation remains understandable, and no participant needs a hidden gesture or desktop view.

## Administrator and Super Admin journey

Use an authorized active Admin identity for routine work and the founder-controlled Super Admin identity for restricted actions. MFA is required only for Super Admin.

1. Sign in and confirm role-based routing and the mobile workspace menu.
2. Review Team and Access, expand one administrator and one rider, and verify names, roles and permissions are understandable.
3. Send a controlled invitation, observe the success confirmation, accept it through the email link, complete the staged profile and verify that approval/activation produces the intended role rather than a customer-only account.
4. Create an assisted-booking draft with a phone number and no email, then repeat with an authorized email. Neither flow should require customer sign-in.
5. Search coverage, preview a route and inspect an existing reviewed zone. Do not alter or activate geometry during the field test.
6. Review both motorcycles, assigned rider, capacity and workload. Search/filter the fleet and confirm each motorcycle remains individually understandable when collapsed.
7. Review automatic-dispatch readiness, assign a controlled order, attempt a capacity conflict and confirm the second operation fails safely without partial assignment.
8. Create and complete a multi-parcel run using controlled orders, then verify the run releases rider and motorcycle capacity exactly once.
9. Approve a rider-reported waiting charge, verify customer approval/payment status and confirm handover remains blocked until mandatory settlement.
10. Resolve a missed delivery through redelivery and return-to-sender workflows, preserving custody and audit history.
11. As Super Admin, inspect promotions, rate cards, cost configuration, pricing history and team permissions. Confirm ordinary Admin cannot perform Super-Admin-only actions.

Pass only if all tables have usable mobile card or disclosure views, dialogs fit the viewport, save actions show pending and success states, destructive actions require clear confirmation, and the user can always identify the active page.

## Rider journey

Use an authorized controlled rider identity and a TEST order already cleared for assignment.

1. Sign in and identify the next assigned pickup without assistance.
2. Open a multi-parcel run and understand stop order, customer/receiver contact actions and navigation links.
3. Record pickup and custody, start delivery, and take a short break without being forced to mark the delivery failed.
4. Arrive at the destination and observe the waiting timer. Confirm charge eligibility does not start before the configured ten-minute threshold.
5. Report an approved waiting, toll or redelivery cost. The interface must describe it as a proposed additional cost, never a failed delivery.
6. Attempt handover while a mandatory payment is outstanding and confirm the app clearly instructs the rider to retain the parcel.
7. After TEST settlement, capture recipient confirmation/proof and complete handover exactly once.
8. Repeat with an unavailable receiver, record a missed attempt, and follow the authorized redelivery or return-to-sender instruction.
9. Complete the delivery run and confirm the rider and motorcycle become available only when every stop is terminal.

Pass only if each screen uses short plain-language instructions, primary actions are visually dominant, touch targets are at least 44 pixels, status changes are acknowledged immediately, and no financial or custody decision relies on the rider interpreting an internal code.

## Network and interruption checks

Repeat one guest booking and one rider status change while moving between good and weak mobile signal.

- Opening the menu must remain immediate while scripts are downloading.
- Address fields must show that search is getting ready before they become interactive.
- Submitting a form twice must not create duplicate quotes, orders, payments, charges, attempts or status events.
- A provider timeout must retain entered data and give a retry path without substituting straight-line route distance.
- Backgrounding the browser for two minutes and returning must preserve the current step or give a safe recovery path.
- Refreshing payment, tracking and rider pages must preserve server truth rather than replaying a completed action.

## Acceptance record

| Item | Required result |
| --- | --- |
| Android customer/guest | Complete without coaching or horizontal overflow |
| iPhone customer/guest | Complete without coaching or horizontal overflow |
| Android Admin | Complete every routine operational workflow |
| Android Super Admin | MFA and restricted actions behave correctly |
| Android Rider | Complete paid handover, added cost and failed-delivery paths |
| Real mobile network | Weak-signal retry and interruption checks pass without duplication |
| Accessibility | Text remains readable at 200% zoom and all controls have visible focus/labels |
| Cleanup | Disposable identities and operational records removed; immutable audit and financial history retained |

Record each row as **Pass**, **Fail** or **Not run** with evidence. A Fail remains a launch blocker. On 1 December 2026 the founder explicitly accepted the existing automated, emulated, constrained-Android and deployed throttled-network evidence in place of this physical participant exercise for the initial launch decision. That exception removes **Not run** here as a launch blocker; it does not convert an unexecuted row into a pass. A production launch decision still requires the separate coverage, commercial, backup and provider gates in [production-readiness.md](./production-readiness.md).

## Current execution status — 30 November 2026

The automated, emulated and constrained-browser evidence in [production-readiness.md](./production-readiness.md) is complete. A fresh Android Debug Bridge check found no attached physical device, and no iPhone/Safari participant device is connected to the development environment. Every row above therefore remains **Not run** as physical field evidence. The founder approved this as a documented initial-launch exception on 1 December 2026; do not convert the emulator or Playwright results into a physical field pass.
