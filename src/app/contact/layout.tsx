import { StructuredData } from "@/components/seo/structured-data";
import { createPageStructuredData } from "@/lib/seo";

const contactData = createPageStructuredData({ type: "ContactPage", path: "/contact", name: "Contact Dovid Logistics", description: "Contact Dovid Logistics for delivery support, business enquiries and directions to the Ibadan office." });

export default function ContactLayout({ children }: { children: React.ReactNode }) {
  return <><StructuredData data={contactData} />{children}</>;
}
