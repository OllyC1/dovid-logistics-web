import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";
import { isIndexableProductionDeployment } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  if (!isIndexableProductionDeployment()) {
    return { rules: { userAgent: "*", disallow: "/" } };
  }
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/api/" },
    sitemap: new URL("/sitemap.xml", siteConfig.url).toString(),
    host: siteConfig.url,
  };
}
