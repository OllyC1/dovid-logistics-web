import type { MetadataRoute } from "next";
import indexNowConfig from "@/config/indexnow.json";
import { siteConfig } from "@/config/site";

export const indexablePublicPaths = indexNowConfig.publicPaths;

export default function sitemap(): MetadataRoute.Sitemap {
  return indexablePublicPaths.map((path) => ({
    url: new URL(path, siteConfig.url).toString(),
    changeFrequency: path === "/" ? "weekly" : "monthly",
    priority: path === "/" ? 1 : 0.7,
  }));
}
