// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { trackAnalyticsEvent, trackAnalyticsEventOnce } from "@/lib/analytics";

describe("consented analytics events", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    window.gtag = vi.fn();
    window.__dovidAnalytics = { adsId: "AW-123456", conversionLabels: { payment_completed: "paid_label" } };
  });

  it("sends no event when measurement has not been consented and initialized", () => {
    window.gtag = undefined;
    expect(trackAnalyticsEvent("booking_started")).toBe(false);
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
});
