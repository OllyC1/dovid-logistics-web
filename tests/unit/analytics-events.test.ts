// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { trackAnalyticsEvent, trackAnalyticsEventOnce } from "@/lib/analytics";
import { ensureGoogleTagQueue, getSafeAnalyticsPagePath, initialiseAnalytics, isAnalyticsExcludedPath, updateGoogleConsent } from "@/components/analytics/analytics-provider";

describe("consented analytics events", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    window.history.replaceState(null, "", "/");
    window.gtag = vi.fn();
    window.__dovidAnalyticsConsent = "granted";
    window.__dovidAnalytics = { adsId: "AW-123456", conversionLabels: { payment_completed: "paid_label" }, initialized: true };
  });

  it("sends no event when measurement has not been consented and initialized", () => {
    window.__dovidAnalyticsConsent = "denied";
    expect(trackAnalyticsEvent("booking_started")).toBe(false);
  });

  it("sets a synchronous denied default before any measurement code", () => {
    const layout = readFileSync("src/app/layout.tsx", "utf8");
    expect(layout).toContain('strategy="beforeInteractive"');
    expect(layout).toContain('window.gtag("consent","default"');
    expect(layout).toContain('analytics_storage:"denied",ad_storage:"denied",ad_user_data:"denied",ad_personalization:"denied"');
  });

  it("queues standard gtag arguments, grants analytics only and configures GA once", () => {
    window.dataLayer = [];
    window.gtag = undefined;
    window.__dovidAnalytics = undefined;
    ensureGoogleTagQueue();
    updateGoogleConsent("granted");
    initialiseAnalytics({ gaMeasurementId: "G-3W49WMVR02", conversionLabels: {} });
    initialiseAnalytics({ gaMeasurementId: "G-3W49WMVR02", conversionLabels: {} });
    const commands = (window.dataLayer ?? []).map((entry) => Array.from(entry as ArrayLike<unknown>));
    expect(Array.isArray(window.dataLayer?.[0])).toBe(false);
    expect(commands[0]).toEqual(["consent", "update", { analytics_storage: "granted", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" }]);
    expect(commands.filter(([command]) => command === "js")).toHaveLength(1);
    expect(commands.filter(([command]) => command === "config")).toEqual([["config", "G-3W49WMVR02", { anonymize_ip: true, allow_google_signals: false, page_location: `${window.location.origin}/`, page_path: "/", send_page_view: false }]]);
  });

  it("blocks subsequent business events immediately after consent withdrawal", () => {
    updateGoogleConsent("denied");
    expect(trackAnalyticsEvent("quote_requested", { source: "booking" })).toBe(false);
    expect(window.gtag).toHaveBeenCalledWith("consent", "update", { analytics_storage: "denied", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });
    expect(window.gtag).toHaveBeenCalledTimes(1);
  });

  it("sanitizes private references before configuring the automatic initial page view", () => {
    window.history.replaceState(null, "", "/track/TRK-PRIVATE-123?payment=secret");
    window.dataLayer = [];
    window.gtag = undefined;
    window.__dovidAnalytics = undefined;
    initialiseAnalytics({ gaMeasurementId: "G-3W49WMVR02", conversionLabels: {} });
    const config = Array.from(window.dataLayer?.[1] as ArrayLike<unknown>);
    expect(config).toEqual(["config", "G-3W49WMVR02", {
      anonymize_ip: true,
      allow_google_signals: false,
      page_location: `${window.location.origin}/track/[reference]`,
      page_path: "/track/[reference]",
      send_page_view: false,
    }]);
    expect(JSON.stringify(config)).not.toContain("TRK-PRIVATE-123");
    expect(JSON.stringify(config)).not.toContain("payment=secret");
  });

  it("emits GA events and configured Ads conversions without personal fields", () => {
    expect(trackAnalyticsEvent("payment_completed", { transaction_id: "intent-id", value: 2500, currency: "NGN" })).toBe(true);
    expect(window.gtag).toHaveBeenNthCalledWith(1, "event", "payment_completed", { transaction_id: "intent-id", value: 2500, currency: "NGN" });
    expect(window.gtag).toHaveBeenNthCalledWith(2, "event", "conversion", { transaction_id: "intent-id", value: 2500, currency: "NGN", send_to: "AW-123456/paid_label" });
  });

  it("deduplicates verified conversion identifiers", () => {
    expect(trackAnalyticsEventOnce("payment_completed", "intent-id", { transaction_id: "intent-id" })).toBe(true);
    expect(trackAnalyticsEventOnce("payment_completed", "intent-id", { transaction_id: "intent-id" })).toBe(false);
    expect(window.gtag).toHaveBeenCalledTimes(2);
  });

  it("drops personal fields and redacts private route identifiers", () => {
    expect(trackAnalyticsEvent("quote_requested", {
      source: "booking",
      email: "customer@example.com",
      phone: "+2348000000000",
      tracking_reference: "PRIVATE-REFERENCE",
    })).toBe(true);
    expect(window.gtag).toHaveBeenCalledWith("event", "quote_requested", { source: "booking" });
    expect(getSafeAnalyticsPagePath("/account/orders/9d30a46d-secret")).toBe("/account/orders/[id]");
    expect(getSafeAnalyticsPagePath("/guest/orders/private-token")).toBe("/guest/orders/[token]");
    expect(getSafeAnalyticsPagePath("/track/DOV-PRIVATE-1")).toBe("/track/[reference]");
  });

  it("excludes private staff workspaces from measurement", () => {
    expect(isAnalyticsExcludedPath("/admin/operations")).toBe(true);
    expect(isAnalyticsExcludedPath("/rider/orders/test")).toBe(true);
    expect(isAnalyticsExcludedPath("/staff/mfa")).toBe(true);
    expect(isAnalyticsExcludedPath("/account/orders")).toBe(false);
    expect(isAnalyticsExcludedPath("/book")).toBe(false);
  });
});
