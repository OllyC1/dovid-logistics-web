import Link from "next/link";
import { MapPin, Route, ShieldCheck } from "lucide-react";
import { PageHero } from "@/components/marketing/page-hero";
import { StructuredData } from "@/components/seo/structured-data";
import { createMetadata, createPageStructuredData } from "@/lib/seo";

export const metadata = createMetadata("Courier and Dispatch Delivery in Ibadan", "Book motorcycle dispatch, parcel and business delivery across active Dovid service areas in Ibadan, Oyo State.", "/locations/ibadan");

const locationData = createPageStructuredData({ type: "CollectionPage", path: "/locations/ibadan", name: "Courier and dispatch delivery in Ibadan", description: "Dovid Logistics delivery coverage and booking information for Ibadan, Oyo State." });
const reviewedAreas = ["Akobo", "Bodija", "University of Ibadan", "Dugbe", "Ring Road", "Oluyole Estate", "Eleyele", "Apata", "Ologuneru", "Moniya", "Alakia", "Egbeda"];

export default function IbadanPage() {
  return <>
    <StructuredData data={locationData} />
    <PageHero eyebrow="Where we deliver" title="Courier and dispatch delivery in Ibadan." copy="Enter your pickup and delivery addresses when booking and we will confirm the live route, price and capacity before you commit." />
    <section className="bg-white py-20"><div className="container grid gap-5 md:grid-cols-3">{[[MapPin, "Check both addresses", "We confirm the pickup and delivery locations before showing your price."], [Route, "Price for your journey", "Your price reflects the road route, parcel and delivery option you choose."], [ShieldCheck, "Easy to follow", "Track the parcel from collection until it reaches the receiver."]].map(([Icon, title, copy]) => { const ItemIcon = Icon as typeof MapPin; return <article key={String(title)} className="rounded-3xl border border-navy/10 p-7"><ItemIcon className="size-8 text-orange"/><h2 className="mt-5 text-xl font-extrabold text-navy">{String(title)}</h2><p className="mt-3 leading-7 text-slate">{String(copy)}</p></article>; })}</div></section>
    <section className="py-16 sm:py-20"><div className="container grid gap-8 lg:grid-cols-[1fr_.8fr]"><div><p className="eyebrow">Ibadan service area</p><h2 className="mt-3 text-3xl font-extrabold text-navy">Local delivery across reviewed Ibadan routes.</h2><p className="mt-4 leading-8 text-slate">Dovid supports motorcycle dispatch, parcel delivery and business deliveries across active Ibadan coverage. Reviewed provider routes include the areas below, but every request still passes live address, distance, operating-hour, rider-capacity and pricing checks.</p><ul className="mt-6 flex flex-wrap gap-2">{reviewedAreas.map((area) => <li className="rounded-full bg-white px-4 py-2 text-sm font-bold text-navy shadow-sm" key={area}>{area}</li>)}</ul></div><aside className="rounded-3xl bg-navy p-6 text-white sm:p-8"><h2 className="text-2xl font-extrabold">Check your exact route.</h2><p className="mt-3 leading-7 text-white/70">Coverage can change with operational capacity. Enter both addresses to receive the current decision and price.</p><div className="mt-6 grid gap-3"><Link className="inline-flex min-h-12 items-center justify-center rounded-full bg-orange px-5 font-extrabold" href="/book">Book a delivery</Link><Link className="inline-flex min-h-12 items-center justify-center rounded-full border border-white/25 px-5 font-extrabold" href="/pricing">Estimate a price</Link></div></aside></div></section>
  </>;
}
