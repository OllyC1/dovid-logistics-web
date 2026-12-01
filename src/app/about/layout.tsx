import { StructuredData } from "@/components/seo/structured-data";
import { createPageStructuredData } from "@/lib/seo";

const aboutData = createPageStructuredData({ type: "AboutPage", path: "/about", name: "About Dovid Logistics", description: "Dovid Logistics is a technology-enabled courier and last-mile delivery business operating in Ibadan, Oyo State." });

export default function AboutLayout({ children }: { children: React.ReactNode }) {
  return <><StructuredData data={aboutData} />{children}</>;
}
