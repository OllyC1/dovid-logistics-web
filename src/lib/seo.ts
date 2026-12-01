import type { Metadata } from "next";
import { getOfficialSocialProfileUrls, siteConfig } from "@/config/site";

export function createMetadata(title: string, description: string, path = "/"): Metadata {
  const canonical = new URL(path, siteConfig.url).toString();
  const brandedTitle = `${title} | ${siteConfig.name}`;
  return {
    // Page metadata is shared by public routes at the root of the app. Using an
    // absolute title keeps the brand present without the root template adding it
    // a second time.
    title: { absolute: brandedTitle },
    description,
    alternates: { canonical },
    openGraph: { title: brandedTitle, description, url: canonical, siteName: siteConfig.name, type: "website", locale: "en_NG", images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: siteConfig.name }] },
    twitter: { card: "summary_large_image", title: brandedTitle, description, images: ["/opengraph-image"] }
  };
}

export function isIndexableProductionDeployment(environment: Record<string, string | undefined> = process.env) {
  if (environment.CONTEXT) return environment.CONTEXT === "production";
  if (environment.VERCEL_ENV) return environment.VERCEL_ENV === "production";
  return environment.NODE_ENV === "production" && environment.NEXT_PUBLIC_APP_URL === siteConfig.url;
}

export function createRobotsMetadata(environment: Record<string, string | undefined> = process.env): Metadata["robots"] {
  const indexable = isIndexableProductionDeployment(environment);
  return {
    index: indexable,
    follow: indexable,
    nocache: !indexable,
    googleBot: indexable
      ? { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 }
      : { index: false, follow: false, noimageindex: true },
  };
}

export function createSiteStructuredData() {
  const organizationId = `${siteConfig.url}#organization`;

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": ["Organization", "LocalBusiness"],
        "@id": organizationId,
        name: siteConfig.name,
        legalName: siteConfig.registeredBusinessName,
        slogan: siteConfig.tagline,
        url: siteConfig.url,
        logo: new URL("/brand/dovid-primary.svg", siteConfig.url).toString(),
        image: new URL("/opengraph-image", siteConfig.url).toString(),
        description: siteConfig.description,
        email: siteConfig.support.email,
        telephone: siteConfig.support.phone,
        address: {
          "@type": "PostalAddress",
          streetAddress: siteConfig.address.street,
          addressLocality: siteConfig.address.locality,
          addressRegion: siteConfig.address.region,
          addressCountry: siteConfig.address.countryCode
        },
        contactPoint: {
          "@type": "ContactPoint",
          telephone: siteConfig.support.phone,
          email: siteConfig.support.email,
          contactType: "customer support",
          areaServed: siteConfig.address.countryCode,
          availableLanguage: "English"
        },
        areaServed: { "@type": "City", name: siteConfig.address.locality },
        hasMap: siteConfig.googleMapsUrl,
        sameAs: getOfficialSocialProfileUrls()
      },
      {
        "@type": "WebSite",
        "@id": `${siteConfig.url}#website`,
        name: siteConfig.name,
        url: siteConfig.url,
        publisher: { "@id": organizationId },
        inLanguage: "en-NG"
      }
    ]
  };
}

export function createPageStructuredData(input: {
  type: "AboutPage" | "ContactPage" | "CollectionPage";
  path: string;
  name: string;
  description: string;
  services?: readonly { name: string; description: string }[];
}) {
  const pageUrl = new URL(input.path, siteConfig.url).toString();
  const pageId = `${pageUrl}#webpage`;
  const breadcrumbId = `${pageUrl}#breadcrumb`;
  const graph: Record<string, unknown>[] = [
    { "@type": input.type, "@id": pageId, url: pageUrl, name: input.name, description: input.description, isPartOf: { "@id": `${siteConfig.url}#website` }, about: { "@id": `${siteConfig.url}#organization` }, breadcrumb: { "@id": breadcrumbId }, inLanguage: "en-NG" },
    { "@type": "BreadcrumbList", "@id": breadcrumbId, itemListElement: [{ "@type": "ListItem", position: 1, name: "Home", item: siteConfig.url }, { "@type": "ListItem", position: 2, name: input.name, item: pageUrl }] },
  ];
  if (input.services?.length) graph.push(...input.services.map((service, index) => ({ "@type": "Service", "@id": `${pageUrl}#service-${index + 1}`, name: service.name, description: service.description, provider: { "@id": `${siteConfig.url}#organization` }, areaServed: { "@type": "City", name: siteConfig.address.locality }, url: pageUrl })));
  return { "@context": "https://schema.org", "@graph": graph };
}
