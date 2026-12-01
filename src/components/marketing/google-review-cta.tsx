import { integrationsConfig } from "@/config/integrations";

export function GoogleReviewCta({ eligible }: { eligible: boolean }) {
  if (!eligible || !integrationsConfig.NEXT_PUBLIC_GOOGLE_REVIEW_URL) return null;
  return <aside className="mt-5 rounded-3xl border border-orange/20 bg-orange/10 p-5 sm:p-6">
    <h2 className="text-xl font-extrabold text-navy">How did your delivery go?</h2>
    <p className="mt-2 text-sm leading-6 text-slate">Thank you for choosing Dovid Logistics. We would appreciate your honest feedback about your delivery experience.</p>
    <a data-analytics-event="google_review_clicked" className="mt-4 inline-flex min-h-12 items-center justify-center rounded-full bg-orange px-5 text-center font-extrabold text-white hover:bg-orange-dark" href={integrationsConfig.NEXT_PUBLIC_GOOGLE_REVIEW_URL} target="_blank" rel="noopener noreferrer">Leave a Google Review<span className="sr-only"> (opens in a new tab)</span></a>
  </aside>;
}
