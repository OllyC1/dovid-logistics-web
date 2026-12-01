import { z } from "zod";

const optionalValue = (schema: z.ZodType<string>) => z.preprocess(
  (value) => typeof value === "string" && value.trim() ? value.trim() : undefined,
  schema.optional(),
);

const verificationToken = optionalValue(z.string().max(256).regex(/^[A-Za-z0-9._-]+$/));
const conversionLabel = optionalValue(z.string().max(128).regex(/^[A-Za-z0-9_-]+$/));

export function isApprovedGoogleReviewUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && (
      url.hostname === "g.page"
      || url.hostname === "google.com"
      || url.hostname.endsWith(".google.com")
    );
  } catch {
    return false;
  }
}

const integrationsSchema = z.object({
  GOOGLE_SITE_VERIFICATION: verificationToken,
  BING_SITE_VERIFICATION: verificationToken,
  NEXT_PUBLIC_GA_MEASUREMENT_ID: optionalValue(z.string().regex(/^G-[A-Z0-9]+$/)),
  NEXT_PUBLIC_GOOGLE_ADS_ID: optionalValue(z.string().regex(/^AW-[0-9]+$/)),
  NEXT_PUBLIC_GOOGLE_ADS_BOOKING_LABEL: conversionLabel,
  NEXT_PUBLIC_GOOGLE_ADS_PAYMENT_LABEL: conversionLabel,
  NEXT_PUBLIC_GOOGLE_ADS_PHONE_LABEL: conversionLabel,
  NEXT_PUBLIC_GOOGLE_ADS_WHATSAPP_LABEL: conversionLabel,
  NEXT_PUBLIC_GOOGLE_ADS_BUSINESS_ENQUIRY_LABEL: conversionLabel,
  NEXT_PUBLIC_GOOGLE_REVIEW_URL: optionalValue(z.string().url().refine(isApprovedGoogleReviewUrl, "Google review URL must use an approved Google host")),
});

export type IntegrationsConfig = z.infer<typeof integrationsSchema>;

export function parseIntegrationsConfig(input: Record<string, string | undefined>): IntegrationsConfig {
  return integrationsSchema.parse(input);
}

export const integrationsConfig = parseIntegrationsConfig({
  GOOGLE_SITE_VERIFICATION: process.env.GOOGLE_SITE_VERIFICATION,
  BING_SITE_VERIFICATION: process.env.BING_SITE_VERIFICATION,
  NEXT_PUBLIC_GA_MEASUREMENT_ID: process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID,
  NEXT_PUBLIC_GOOGLE_ADS_ID: process.env.NEXT_PUBLIC_GOOGLE_ADS_ID,
  NEXT_PUBLIC_GOOGLE_ADS_BOOKING_LABEL: process.env.NEXT_PUBLIC_GOOGLE_ADS_BOOKING_LABEL,
  NEXT_PUBLIC_GOOGLE_ADS_PAYMENT_LABEL: process.env.NEXT_PUBLIC_GOOGLE_ADS_PAYMENT_LABEL,
  NEXT_PUBLIC_GOOGLE_ADS_PHONE_LABEL: process.env.NEXT_PUBLIC_GOOGLE_ADS_PHONE_LABEL,
  NEXT_PUBLIC_GOOGLE_ADS_WHATSAPP_LABEL: process.env.NEXT_PUBLIC_GOOGLE_ADS_WHATSAPP_LABEL,
  NEXT_PUBLIC_GOOGLE_ADS_BUSINESS_ENQUIRY_LABEL: process.env.NEXT_PUBLIC_GOOGLE_ADS_BUSINESS_ENQUIRY_LABEL,
  NEXT_PUBLIC_GOOGLE_REVIEW_URL: process.env.NEXT_PUBLIC_GOOGLE_REVIEW_URL,
});
