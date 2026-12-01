import { InquiryForm } from "@/components/marketing/inquiry-form";
import { PageHero } from "@/components/marketing/page-hero";
import { SocialLinks } from "@/components/marketing/social-links";
import { integrationsConfig } from "@/config/integrations";
import { siteConfig } from "@/config/site";
import { createMetadata } from "@/lib/seo";

export const metadata = createMetadata(
  "Contact and delivery support",
  "Contact Dovid Logistics about a booking, delivery or business enquiry.",
  "/contact",
);

export default function ContactPage() {
  return <>
    <PageHero
      eyebrow="Help & contact"
      title="Tell us what you need help with."
      copy="Send a support request and the team can respond through the contact details you provide."
    />
    <section className="container grid gap-8 py-14 sm:py-20 lg:grid-cols-[.7fr_1.3fr] lg:gap-12">
      <div>
        <h2 className="text-3xl font-extrabold text-navy">Support that keeps things moving.</h2>
        <p className="mt-4 leading-8 text-slate">For an existing delivery, include the order reference but never include card details, passwords or one-time codes.</p>
        <div className="mt-6 grid gap-3">
          <a data-analytics-event="phone_clicked" className="flex min-h-14 items-center rounded-2xl bg-white px-5 font-extrabold text-navy shadow-sm" href={`tel:${siteConfig.support.phone}`}>Call {siteConfig.support.phoneDisplay}</a>
          <a data-analytics-event="whatsapp_clicked" className="flex min-h-14 items-center rounded-2xl bg-[#1c8b49] px-5 font-extrabold text-white shadow-sm" href={`https://wa.me/${siteConfig.support.whatsapp}`} target="_blank" rel="noopener noreferrer">Message us on WhatsApp<span className="sr-only"> (opens in a new tab)</span></a>
          <a className="flex min-h-14 items-center break-all rounded-2xl bg-white px-5 font-extrabold text-navy shadow-sm" href={`mailto:${siteConfig.support.email}`}>{siteConfig.support.email}</a>
        </div>
        <section className="mt-8 rounded-3xl bg-navy p-6 text-white">
          <p className="eyebrow !text-orange-light">Office location</p>
          <h2 className="mt-3 text-xl font-extrabold">{siteConfig.name}</h2>
          <address className="mt-3 not-italic leading-7 text-white/75">{siteConfig.address.full}</address>
          <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <a data-analytics-event="google_maps_directions_clicked" className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-orange px-5 text-center font-extrabold text-white transition hover:bg-orange-dark sm:w-auto" href={siteConfig.googleMapsUrl} target="_blank" rel="noopener noreferrer">Get directions on Google Maps<span className="sr-only"> (opens in a new tab)</span></a>
            {integrationsConfig.NEXT_PUBLIC_GOOGLE_REVIEW_URL ? <a data-analytics-event="google_review_clicked" className="inline-flex min-h-12 w-full items-center justify-center rounded-full border border-white/30 px-5 text-center font-extrabold text-white transition hover:border-orange-light hover:text-orange-light sm:w-auto" href={integrationsConfig.NEXT_PUBLIC_GOOGLE_REVIEW_URL} target="_blank" rel="noopener noreferrer">Leave a Google Review<span className="sr-only"> (opens in a new tab)</span></a> : null}
          </div>
        </section>
        <section className="mt-8">
          <h2 className="text-lg font-extrabold text-navy">Follow our official accounts</h2>
          <p className="mt-2 text-sm leading-6 text-slate">News and updates from Dovid Logistics.</p>
          <div className="mt-4"><SocialLinks showLabels /></div>
        </section>
      </div>
      <div className="rounded-[2rem] bg-white p-5 shadow-sm sm:p-7"><InquiryForm /></div>
    </section>
  </>;
}
