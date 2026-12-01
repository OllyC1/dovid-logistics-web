export type AnalyticsEventName =
  | "booking_started"
  | "quote_requested"
  | "quote_received"
  | "booking_completed"
  | "payment_completed"
  | "business_enquiry_submitted"
  | "phone_clicked"
  | "whatsapp_clicked"
  | "google_maps_directions_clicked"
  | "google_review_clicked";

export type AnalyticsEventParameters = Record<string, string | number | boolean | undefined>;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...arguments_: unknown[]) => void;
    __dovidAnalytics?: {
      adsId?: string;
      conversionLabels: Partial<Record<AnalyticsEventName, string>>;
    };
  }
}

export function trackAnalyticsEvent(name: AnalyticsEventName, parameters: AnalyticsEventParameters = {}) {
  if (typeof window === "undefined" || !window.gtag) return false;
  window.gtag("event", name, parameters);
  const ads = window.__dovidAnalytics;
  const label = ads?.conversionLabels[name];
  if (ads?.adsId && label) {
    window.gtag("event", "conversion", { ...parameters, send_to: `${ads.adsId}/${label}` });
  }
  return true;
}

export function trackAnalyticsEventOnce(
  name: AnalyticsEventName,
  deduplicationKey: string,
  parameters: AnalyticsEventParameters = {},
  storage: "local" | "session" = "local",
) {
  if (typeof window === "undefined") return false;
  const target = storage === "session" ? window.sessionStorage : window.localStorage;
  const key = `dovid-analytics:${name}:${deduplicationKey}`;
  if (target.getItem(key)) return false;
  if (!trackAnalyticsEvent(name, parameters)) return false;
  target.setItem(key, "1");
  return true;
}
