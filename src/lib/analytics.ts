export type AnalyticsEventName =
  | "page_view"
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

const allowedAnalyticsParameters = new Set([
  "currency",
  "page_location",
  "page_path",
  "source",
  "transaction_id",
  "value",
]);

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...arguments_: unknown[]) => void;
    __dovidAnalytics?: {
      adsId?: string;
      conversionLabels: Partial<Record<AnalyticsEventName, string>>;
      initialized: boolean;
      initialPagePath?: string;
    };
    __dovidAnalyticsConsent?: "granted" | "denied";
  }
}

export function trackAnalyticsEvent(name: AnalyticsEventName, parameters: AnalyticsEventParameters = {}) {
  if (typeof window === "undefined" || !window.gtag || window.__dovidAnalyticsConsent !== "granted" || !window.__dovidAnalytics?.initialized) return false;
  const safeParameters = Object.fromEntries(Object.entries(parameters).filter(([key]) => allowedAnalyticsParameters.has(key)));
  window.gtag("event", name, safeParameters);
  const ads = window.__dovidAnalytics;
  const label = ads?.conversionLabels[name];
  if (ads?.adsId && label) {
    window.gtag("event", "conversion", { ...safeParameters, send_to: `${ads.adsId}/${label}` });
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
