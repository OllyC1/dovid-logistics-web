import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { Footer } from "@/components/layout/footer";
import { Header } from "@/components/layout/header";
import { RouteTransitionIndicator } from "@/components/layout/route-transition-indicator";
import { siteConfig } from "@/config/site";
import { integrationsConfig } from "@/config/integrations";
import { createRobotsMetadata, createSiteStructuredData, isIndexableProductionDeployment } from "@/lib/seo";
import { AnalyticsProvider } from "@/components/analytics/analytics-provider";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: { default: `${siteConfig.name} | ${siteConfig.tagline}`, template: `%s | ${siteConfig.name}` },
  description: siteConfig.description,
  applicationName: siteConfig.name,
  category: "logistics",
  keywords: ["delivery service Ibadan", "motorcycle dispatch Ibadan", "parcel delivery Ibadan", "last-mile delivery Nigeria"],
  alternates: { canonical: siteConfig.url },
  robots: createRobotsMetadata(),
  verification: {
    google: integrationsConfig.GOOGLE_SITE_VERIFICATION,
    other: integrationsConfig.BING_SITE_VERIFICATION ? { "msvalidate.01": integrationsConfig.BING_SITE_VERIFICATION } : undefined,
  },
  icons: { icon: "/brand/dovid-app-icon.svg", apple: "/brand/dovid-app-icon-512.png" }
};

export const viewport: Viewport = { colorScheme: "light", themeColor: "#0B1F44", width: "device-width", initialScale: 1, viewportFit: "cover" };

const structuredData = createSiteStructuredData();
const productionMeasurementEnabled = isIndexableProductionDeployment();
const analyticsConfig = {
  gaMeasurementId: productionMeasurementEnabled ? integrationsConfig.NEXT_PUBLIC_GA_MEASUREMENT_ID : undefined,
  adsId: productionMeasurementEnabled ? integrationsConfig.NEXT_PUBLIC_GOOGLE_ADS_ID : undefined,
  conversionLabels: {
    booking_completed: integrationsConfig.NEXT_PUBLIC_GOOGLE_ADS_BOOKING_LABEL,
    payment_completed: integrationsConfig.NEXT_PUBLIC_GOOGLE_ADS_PAYMENT_LABEL,
    phone_clicked: integrationsConfig.NEXT_PUBLIC_GOOGLE_ADS_PHONE_LABEL,
    whatsapp_clicked: integrationsConfig.NEXT_PUBLIC_GOOGLE_ADS_WHATSAPP_LABEL,
    business_enquiry_submitted: integrationsConfig.NEXT_PUBLIC_GOOGLE_ADS_BUSINESS_ENQUIRY_LABEL,
  },
};

const unsupportedBrowserCss = `
#unsupported-browser-notice { display: none; }
@supports not ((color: oklch(50% 0.1 30)) and (font-size: 1cap)) {
  #unsupported-browser-notice {
    position: fixed;
    top: 0;
    right: 0;
    bottom: 0;
    left: 0;
    z-index: 2147483647;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: auto;
    padding: 20px;
    background: #f5f7fa;
    color: #0b1f44;
    font-family: Arial, sans-serif;
  }
  #unsupported-browser-notice .browser-support-card {
    width: 100%;
    max-width: 520px;
    border: 1px solid #d8dee8;
    border-radius: 24px;
    padding: 24px;
    background: #ffffff;
    box-shadow: 0 18px 50px rgba(11, 31, 68, 0.14);
  }
  #unsupported-browser-notice .browser-support-title { margin: 0; font-size: 28px; font-weight: 700; line-height: 1.15; }
  #unsupported-browser-notice p { margin: 16px 0 0; font-size: 18px; line-height: 1.55; }
  #unsupported-browser-notice .browser-support-actions { display: grid; gap: 12px; margin-top: 24px; }
  #unsupported-browser-notice a {
    display: flex;
    min-height: 52px;
    align-items: center;
    justify-content: center;
    border: 2px solid #c44700;
    border-radius: 999px;
    padding: 12px 18px;
    color: #0b1f44;
    font-size: 17px;
    font-weight: 700;
    text-align: center;
    text-decoration: none;
  }
  #unsupported-browser-notice a:first-child { background: #c44700; color: #ffffff; }
}
`;

export function UnsupportedBrowserNotice() {
  return <>
    <style dangerouslySetInnerHTML={{ __html: unsupportedBrowserCss }} />
    <aside id="unsupported-browser-notice" role="alert" aria-label="Browser update required">
      <div className="browser-support-card">
        <p className="browser-support-title">Please update your browser</p>
        <p>This browser is too old to use booking and payment safely. Update it from your phone&apos;s app store, then return to Dovid Logistics.</p>
        <p>If you need help, call or WhatsApp us on {siteConfig.support.phone}.</p>
        <div className="browser-support-actions">
          <a href="https://play.google.com/store/apps/details?id=com.android.chrome">Update Chrome on Android</a>
          <a href={`https://wa.me/${siteConfig.support.whatsapp}`}>Get help on WhatsApp</a>
          <a href={`tel:${siteConfig.support.phone}`}>Call Dovid Logistics</a>
        </div>
      </div>
    </aside>
  </>;
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en-NG">
    <head>
      {analyticsConfig.gaMeasurementId ? <Script id="dovid-google-consent-default" strategy="beforeInteractive">{`window.dataLayer=window.dataLayer||[];window.gtag=window.gtag||function(){window.dataLayer.push(arguments)};window.__dovidAnalyticsConsent="denied";window.gtag("consent","default",{analytics_storage:"denied",ad_storage:"denied",ad_user_data:"denied",ad_personalization:"denied"});`}</Script> : null}
    </head>
    <body><UnsupportedBrowserNotice /><script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(structuredData).replaceAll("<","\\u003c")}}/><a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-white focus:px-4 focus:py-2">Skip to content</a><RouteTransitionIndicator /><Header /><main id="main">{children}</main><Footer /><AnalyticsProvider config={analyticsConfig} /></body>
  </html>;
}
