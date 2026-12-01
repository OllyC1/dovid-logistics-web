import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";

export const indexablePublicPaths = ["/", "/services", "/how-it-works", "/pricing", "/business", "/about", "/contact", "/faq", "/locations/ibadan", "/privacy", "/terms", "/cookies"] as const;

export default function sitemap(): MetadataRoute.Sitemap {
  return indexablePublicPaths.map((path) => ({
    url: new URL(path, siteConfig.url).toString(),
    changeFrequency: path === "/" ? "weekly" : "monthly",
    priority: path === "/" ? 1 : 0.7,
  }));
}
