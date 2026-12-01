# SEO and digital discoverability operations

This runbook is the post-launch operating guide for Dovid Logistics. The website code is authoritative for the public business identity, canonical URLs, structured data, sitemap, consent-gated measurement and optional review prompts. External search and advertising accounts remain management-controlled.

## Current implementation status

| Area | Status | Operational note |
| --- | --- | --- |
| Canonical domain, sitemap, robots, private-route noindex | Completed and verified in code | Production canonical is `https://dovidlogistics.com`; previews are noindex. |
| Organization, LocalBusiness, WebSite, AboutPage, ContactPage, Breadcrumb and Service schema | Completed and verified in code | Do not add ratings, hours, coordinates or IDs until verified. |
| Instagram, TikTok, X and Google Maps | Completed and verified in code | Facebook remains `null`. |
| GA4 and Google Ads measurement | Implemented, awaiting external configuration | Scripts do not load without IDs and visitor consent. |
| Google review prompts | Implemented, awaiting a dedicated review URL | The Maps share URL is deliberately rejected as a review URL. |
| Google Search Console | Blocked by external account/DNS access | Code supports optional HTML verification; DNS domain verification is preferred. |
| Bing Webmaster Tools | Blocked by external account/DNS access | Code supports an optional verification token. |
| Production deployment and live verification | Not performed | Requires deployment authorization. |
| IndexNow | Implemented | The persistent root key and production-only post-deploy notifier use the sitemap allowlist and Git changes. |

## Configuration

All values below are optional. Missing values leave the associated integration inactive and do not affect booking, payment or tracking.

```dotenv
GOOGLE_SITE_VERIFICATION=
BING_SITE_VERIFICATION=
NEXT_PUBLIC_GA_MEASUREMENT_ID=
NEXT_PUBLIC_GOOGLE_ADS_ID=
NEXT_PUBLIC_GOOGLE_ADS_BOOKING_LABEL=
NEXT_PUBLIC_GOOGLE_ADS_PAYMENT_LABEL=
NEXT_PUBLIC_GOOGLE_ADS_PHONE_LABEL=
NEXT_PUBLIC_GOOGLE_ADS_WHATSAPP_LABEL=
NEXT_PUBLIC_GOOGLE_ADS_BUSINESS_ENQUIRY_LABEL=
NEXT_PUBLIC_GOOGLE_REVIEW_URL=
```

Use Netlify environment variables scoped to production builds. These identifiers are public browser configuration, not credentials, but access to change production values should still be limited. Never place API secrets in a `NEXT_PUBLIC_` variable. A configuration change requires a new build and deploy.

The review URL validator accepts HTTPS URLs on `g.page` or Google-owned `google.com` hosts. It intentionally rejects the ordinary Google Maps share URL because that is not a dedicated review request link.

## Google Search Console

1. Sign in to Search Console using the company-controlled Google account.
2. Add a **Domain** property for `dovidlogistics.com`.
3. Copy the supplied TXT record into the authoritative DNS provider, wait for propagation, then select **Verify**. This covers HTTP/HTTPS and www/non-www variants.
4. If DNS access is temporarily unavailable, add a URL-prefix property for `https://dovidlogistics.com`, set `GOOGLE_SITE_VERIFICATION` to the supplied HTML-tag token only, rebuild and deploy, and verify. Return to a Domain property when DNS access is available.
5. Submit `https://dovidlogistics.com/sitemap.xml` under **Sitemaps**.
6. Inspect and request indexing for `/`, `/about`, `/contact`, `/services`, `/pricing`, `/business`, and `/locations/ibadan` after deployment.
7. In **Pages**, investigate unexpected exclusions, soft 404s and alternate-canonical selections. Do not request indexing for booking, tracking, payment, account, admin, rider or tokenized URLs.
8. Review **Performance** monthly for branded queries, Ibadan service queries, landing pages, click-through rate and unexpected country targeting. Search Console data must not be interpreted as a ranking guarantee.

## Bing Webmaster Tools

1. Sign in with a company-controlled Microsoft account.
2. Import the verified Search Console property, or add `dovidlogistics.com` manually and use the supplied verification method.
3. For HTML meta verification, set `BING_SITE_VERIFICATION`, rebuild and deploy.
4. Submit `https://dovidlogistics.com/sitemap.xml` and review crawl/index reports monthly.
5. IndexNow is enabled for meaningful public-page changes through the production deployment workflow described below.

## IndexNow

- Configuration and the canonical public-path allowlist live in `src/config/indexnow.json`; the sitemap consumes the same list.
- The UTF-8 verification file is hosted at the production origin root using the configured key as its filename.
- A local Netlify build plugin runs `onSuccess`, after a production deploy succeeds. It exits without submitting on local, preview and branch deployments.
- The plugin compares `CACHED_COMMIT_REF` with `COMMIT_REF`, maps only changed public content to allowlisted canonical URLs, and deduplicates the batch. Shared public layout, brand or SEO changes notify the full public allowlist.
- Removed paths that were present in the previous allowlist remain eligible for the deletion notification. Private booking, tracking, payment, account, admin, rider and authentication paths are never inferred or submitted.
- HTTP 200 and 202 are accepted. Short 429 responses respect `Retry-After`; transient server/network failures use bounded retries. Long rate limits and permanent 400/403/422 responses are logged for investigation without failing or rolling back the deploy.
- The first deployment deliberately does not notify IndexNow. After verifying the new key file is live, run the one-time authorized command `npm run indexnow:submit -- --all --confirm-production`. Later meaningful public deployments submit automatically.

The official endpoint accepts a notification but does not guarantee crawling or indexing. Review Bing crawl reports and do not resubmit unchanged URLs manually.

## Google Analytics 4

1. Create or select the company GA4 property and a Web data stream for `https://dovidlogistics.com`.
2. Copy the `G-...` Measurement ID into `NEXT_PUBLIC_GA_MEASUREMENT_ID`.
3. Deploy, choose **Allow analytics** in a controlled browser, and use GA4 DebugView/Realtime to confirm the event names.
4. Verify that no event parameters contain names, email addresses, phone numbers, delivery addresses, parcel descriptions, payment references or tracking tokens.
5. Mark `booking_completed`, `payment_completed`, and `business_enquiry_submitted` as key events only after observed production events match verified business states.

Implemented event names are `booking_started`, `quote_requested`, `quote_received`, `booking_completed`, `payment_completed`, `business_enquiry_submitted`, `phone_clicked`, `whatsapp_clicked`, `google_maps_directions_clicked`, and `google_review_clicked`. Booking completion is emitted after order creation. Payment completion is emitted only after the server verifies Paystack state. Identifiers used for deduplication are internal order/payment-intent IDs, not customer data.

## Google Ads conversions

1. In Google Ads, open **Goals > Conversions > Summary** and create website conversion actions for completed booking, verified payment, phone enquiry, WhatsApp enquiry and business enquiry.
2. Copy the shared `AW-...` Google tag ID to `NEXT_PUBLIC_GOOGLE_ADS_ID`.
3. Copy each conversion action's label to the matching `NEXT_PUBLIC_GOOGLE_ADS_*_LABEL` variable.
4. Deploy and validate with Tag Assistant after granting analytics consent. Confirm a booking click alone is not counted as completion and an unverified payment is not counted.
5. Keep payment value in NGN and compare conversions with verified Dovid records before using automated bidding.

Do not add campaign budgets, targeting or creative through repository configuration.

## Google reviews

1. In the verified Google Business Profile, open **Ask for reviews** and copy the dedicated review URL.
2. Confirm it opens the review composer for Dovid Logistics, not only the Maps listing.
3. Set `NEXT_PUBLIC_GOOGLE_REVIEW_URL` and deploy.
4. Complete a controlled delivery and verify that the neutral review prompt appears on the completed-delivery page and in the already-deduplicated `package_delivered` email. Failed, cancelled and incomplete deliveries must not display it.
5. Remove the variable and redeploy to disable every review prompt immediately.

Never offer incentives, filter invitations by satisfaction, request only positive feedback or launch a retrospective bulk campaign without management approval.

## Routine maintenance

- Keep legal name, address, phone, Maps listing and social URLs aligned between `src/config/site.ts`, the Google Business Profile and external accounts.
- Keep Facebook disabled until the exact official company URL is confirmed.
- Review Search Console and Bing monthly, after migrations, and after domain or routing changes.
- Test the sitemap, robots file, canonical tag, JSON-LD, social preview and mobile public pages after every marketing release.
- Use Google's Rich Results Test and Schema.org validator after structured-data changes. Validation does not guarantee a search enhancement.
- Monitor Core Web Vitals with real Search Console field data; do not substitute invented Lighthouse scores.

## Deployment and rollback

Before deployment:

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
```

Deploy through the existing Git-to-Netlify workflow only after review and authorization. Confirm the production environment has `NEXT_PUBLIC_APP_URL=https://dovidlogistics.com`; this remains the operational origin used for callbacks and email links, while public SEO canonicals are fixed independently to the production domain.

After deployment, verify the homepage, About, Contact, Services, Ibadan location, booking start, `/robots.txt`, `/sitemap.xml`, canonical tags, JSON-LD, official social links and Maps links. Confirm the www host redirects once to the non-www HTTPS origin and deploy previews return noindex metadata.

Rollback by publishing the previous known-good Netlify deploy or reverting the reviewed commit and redeploying. Optional integrations can be disabled independently by removing their environment variables and rebuilding. No database migration is required for this SEO and measurement implementation.
