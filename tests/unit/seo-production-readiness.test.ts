import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import sitemap, { indexablePublicPaths } from "@/app/sitemap";
import { isApprovedGoogleReviewUrl, parseIntegrationsConfig } from "@/config/integrations";
import { siteConfig } from "@/config/site";
import { createPageStructuredData, createRobotsMetadata, createSiteStructuredData, isIndexableProductionDeployment } from "@/lib/seo";

describe("production SEO and integration readiness", () => {
  it("uses the one production canonical origin independently of operational callback configuration", () => {
    expect(siteConfig.url).toBe("https://dovidlogistics.com");
    expect(sitemap().every((entry) => entry.url.startsWith(`${siteConfig.url}/`) || entry.url === `${siteConfig.url}/`)).toBe(true);
  });

  it("keeps previews non-indexable and enables indexing only for production", () => {
    expect(isIndexableProductionDeployment({ CONTEXT: "deploy-preview" })).toBe(false);
    expect(isIndexableProductionDeployment({ VERCEL_ENV: "preview" })).toBe(false);
    expect(isIndexableProductionDeployment({ CONTEXT: "production" })).toBe(true);
    expect(createRobotsMetadata({ CONTEXT: "deploy-preview" })).toMatchObject({ index: false, follow: false, nocache: true });
    expect(createRobotsMetadata({ CONTEXT: "production" })).toMatchObject({ index: true, follow: true });
  });

  it("publishes only stable public sitemap entries without request-time modification dates", () => {
    expect(indexablePublicPaths).not.toContain("/book");
    expect(indexablePublicPaths).not.toContain("/track");
    expect(indexablePublicPaths.some((path) => path.startsWith("/account") || path.startsWith("/admin") || path.startsWith("/rider") || path.startsWith("/pay"))).toBe(false);
    expect(sitemap().every((entry) => !("lastModified" in entry))).toBe(true);
    const indexNow = JSON.parse(readFileSync("src/config/indexnow.json", "utf8"));
    expect(indexNow.publicPaths).toEqual(indexablePublicPaths);
  });

  it("keeps one business entity and adds accurate page, breadcrumb and service schema", () => {
    const siteGraph = createSiteStructuredData()["@graph"];
    expect(siteGraph.filter((node) => Array.isArray(node["@type"]) && node["@type"].includes("Organization"))).toHaveLength(1);
    const page = createPageStructuredData({ type: "CollectionPage", path: "/services", name: "Services", description: "Delivery services", services: [{ name: "Parcel delivery", description: "Parcel delivery in Ibadan" }] });
    expect(page["@graph"].map((node) => node["@type"])).toEqual(["CollectionPage", "BreadcrumbList", "Service"]);
    expect(JSON.stringify(page)).toContain(`${siteConfig.url}#organization`);
  });

  it("accepts missing optional integrations and rejects malformed IDs or non-Google review URLs", () => {
    expect(parseIntegrationsConfig({})).toEqual({});
    expect(parseIntegrationsConfig({ NEXT_PUBLIC_GOOGLE_REVIEW_URL: "https://g.page/r/CdhsbZ4I1mdUECE/review" })).toEqual({
      NEXT_PUBLIC_GOOGLE_REVIEW_URL: "https://g.page/r/CdhsbZ4I1mdUECE/review",
    });
    expect(isApprovedGoogleReviewUrl("https://g.page/r/example/review")).toBe(true);
    expect(isApprovedGoogleReviewUrl("https://search.google.com/local/writereview?placeid=test")).toBe(true);
    expect(isApprovedGoogleReviewUrl(siteConfig.googleMapsUrl)).toBe(false);
    expect(() => parseIntegrationsConfig({ NEXT_PUBLIC_GA_MEASUREMENT_ID: "UA-legacy" })).toThrow();
    expect(() => parseIntegrationsConfig({ NEXT_PUBLIC_GOOGLE_REVIEW_URL: "https://example.com/review" })).toThrow();
  });

  it("keeps review prompts limited to completed deliveries and the deduplicated delivery email", () => {
    const cta = readFileSync("src/components/marketing/google-review-cta.tsx", "utf8");
    const accountOrder = readFileSync("src/app/(customer)/account/orders/[id]/page.tsx", "utf8");
    const guestOrder = readFileSync("src/app/guest/orders/[token]/page.tsx", "utf8");
    const email = readFileSync("src/lib/notifications/templates.ts", "utf8");
    const contact = readFileSync("src/app/contact/page.tsx", "utf8");
    expect(cta).toContain("if (!eligible || !integrationsConfig.NEXT_PUBLIC_GOOGLE_REVIEW_URL) return null");
    expect(accountOrder).toContain('eligible={order.delivery_status === "delivered"}');
    expect(guestOrder).toContain('eligible={order.delivery_status === "delivered"}');
    expect(email).toContain('input.eventType === "package_delivered"');
    expect(email).not.toContain('input.eventType === "delivery_failed" ? integrationsConfig.NEXT_PUBLIC_GOOGLE_REVIEW_URL');
    expect(contact).toContain("integrationsConfig.NEXT_PUBLIC_GOOGLE_REVIEW_URL");
    expect(contact).toContain('data-analytics-event="google_review_clicked"');
    expect(contact).toContain("Leave a Google Review");
  });

  it("renders page-specific schema for About, Contact, Services and Ibadan coverage", () => {
    expect(readFileSync("src/app/about/layout.tsx", "utf8")).toContain('type: "AboutPage"');
    expect(readFileSync("src/app/contact/layout.tsx", "utf8")).toContain('type: "ContactPage"');
    expect(readFileSync("src/app/services/page.tsx", "utf8")).toContain("services: items.map");
    expect(readFileSync("src/app/locations/ibadan/page.tsx", "utf8")).toContain('type: "CollectionPage"');
  });

  it("marks customer workspaces noindex and configures the canonical host redirect", () => {
    expect(readFileSync("src/app/(customer)/account/layout.tsx", "utf8")).toContain("robots: { index: false, follow: false, nocache: true }");
    const netlify = readFileSync("netlify.toml", "utf8");
    expect(netlify).toContain('from = "https://www.dovidlogistics.com/*"');
    expect(netlify).toContain('to = "https://dovidlogistics.com/:splat"');
  });
});
