"use client";

import { useEffect, useRef, useState } from "react";
import Script from "next/script";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { trackAnalyticsEvent, trackAnalyticsEventOnce, type AnalyticsEventName } from "@/lib/analytics";

type AnalyticsConfiguration = {
  gaMeasurementId?: string;
  adsId?: string;
  conversionLabels: Partial<Record<AnalyticsEventName, string>>;
};

const consentKey = "dovid-analytics-consent-v1";
const deniedAdvertisingConsent = { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" } as const;

export function isAnalyticsExcludedPath(pathname: string) {
  return ["/admin", "/rider", "/staff"].some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export function getSafeAnalyticsPagePath(pathname: string) {
  const privateRoutePatterns: Array<[RegExp, string]> = [
    [/^\/account\/orders\/[^/]+/, "/account/orders/[id]"],
    [/^\/guest\/orders\/[^/]+/, "/guest/orders/[token]"],
    [/^\/pay\/receiver\/[^/]+/, "/pay/receiver/[token]"],
    [/^\/track\/[^/]+/, "/track/[reference]"],
    [/^\/assisted\/quote\/[^/]+/, "/assisted/quote/[token]"],
  ];
  return privateRoutePatterns.reduce((safePath, [pattern, replacement]) => safePath.replace(pattern, replacement), pathname);
}

export function ensureGoogleTagQueue() {
  window.dataLayer = window.dataLayer ?? [];
  window.gtag ??= function gtag() {
    // Google gtag.js requires the function's Arguments object, not a rest-parameter array.
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer?.push(arguments);
  };
}

export function updateGoogleConsent(value: "granted" | "denied") {
  ensureGoogleTagQueue();
  window.__dovidAnalyticsConsent = value;
  window.gtag?.("consent", "update", { analytics_storage: value, ...deniedAdvertisingConsent });
}

export function initialiseAnalytics(config: AnalyticsConfiguration) {
  ensureGoogleTagQueue();
  const existing = window.__dovidAnalytics;
  const initialPagePath = existing?.initialPagePath ?? window.location.pathname;
  window.__dovidAnalytics = { adsId: config.adsId, conversionLabels: config.conversionLabels, initialized: existing?.initialized ?? false, initialPagePath };
  if (window.__dovidAnalytics.initialized) return;
  const gtag = window.gtag;
  if (!gtag) return;
  const safePath = getSafeAnalyticsPagePath(initialPagePath);
  gtag("js", new Date());
  if (config.gaMeasurementId) gtag("config", config.gaMeasurementId, { anonymize_ip: true, allow_google_signals: false, page_location: `${window.location.origin}${safePath}`, page_path: safePath, send_page_view: false });
  if (config.adsId) gtag("config", config.adsId, { allow_google_signals: false, send_page_view: false });
  window.__dovidAnalytics.initialized = true;
}

export function AnalyticsProvider({ config }: { config: AnalyticsConfiguration }) {
  const enabled = Boolean(config.gaMeasurementId || config.adsId);
  const pathname = usePathname();
  const excluded = isAnalyticsExcludedPath(pathname);
  const [consent, setConsent] = useState<"granted" | "denied" | null | undefined>(undefined);
  const [measurementReady, setMeasurementReady] = useState(false);
  const lastPageView = useRef<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const timer = window.setTimeout(() => {
      const saved = window.localStorage.getItem(consentKey);
      const savedConsent = saved === "granted" || saved === "denied" ? saved : null;
      if (savedConsent) {
        updateGoogleConsent(savedConsent);
        if (savedConsent === "granted") initialiseAnalytics(config);
      }
      setConsent(savedConsent);
    }, 0);
    const openPreferences = () => setConsent(null);
    window.addEventListener("dovid:open-cookie-preferences", openPreferences);
    return () => { window.clearTimeout(timer); window.removeEventListener("dovid:open-cookie-preferences", openPreferences); };
  }, [config, enabled]);

  useEffect(() => {
    if (!enabled || excluded || consent !== "granted" || !measurementReady) return;
    const click = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-analytics-event]") : null;
      const name = target?.dataset.analyticsEvent as AnalyticsEventName | undefined;
      if (name) trackAnalyticsEvent(name);
    };
    document.addEventListener("click", click);
    return () => document.removeEventListener("click", click);
  }, [consent, enabled, excluded, measurementReady]);

  useEffect(() => {
    if (!enabled || excluded || consent !== "granted" || !measurementReady || lastPageView.current === pathname) return;
    const timer = window.setTimeout(() => {
      if (lastPageView.current === pathname) return;
      lastPageView.current = pathname;
      const safePath = getSafeAnalyticsPagePath(pathname);
      trackAnalyticsEvent("page_view", { page_location: `${window.location.origin}${safePath}`, page_path: safePath });
      if (pathname === "/book") trackAnalyticsEventOnce("booking_started", "current", {}, "session");
    }, 0);
    return () => window.clearTimeout(timer);
  }, [consent, enabled, excluded, measurementReady, pathname]);

  function choose(value: "granted" | "denied") {
    const wasInitialized = window.__dovidAnalytics?.initialized === true;
    updateGoogleConsent(value);
    if (value === "granted") initialiseAnalytics(config);
    window.localStorage.setItem(consentKey, value);
    if (value === "denied" && wasInitialized) {
      window.location.reload();
      return;
    }
    setConsent(value);
    if (value === "denied") {
      lastPageView.current = null;
      setMeasurementReady(false);
    }
  }

  if (!enabled) return null;
  const loaderId = config.gaMeasurementId ?? config.adsId;

  return <>
    {consent === "granted" && !excluded && loaderId ? <Script id="dovid-google-measurement" src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(loaderId)}`} strategy="afterInteractive" onReady={() => { initialiseAnalytics(config); lastPageView.current = window.__dovidAnalytics?.initialPagePath ?? pathname; setMeasurementReady(true); }} /> : null}
    {consent === null ? <aside className="fixed inset-x-3 bottom-3 z-[120] mx-auto max-w-2xl rounded-3xl border border-navy/10 bg-white p-5 shadow-2xl sm:inset-x-6 sm:flex sm:items-center sm:gap-5" aria-label="Analytics preferences">
      <div className="min-w-0 flex-1"><p className="font-extrabold text-navy">Your privacy choices</p><p className="mt-2 text-sm leading-6 text-slate">With your permission, optional Google measurement helps us understand bookings and enquiries. We never send delivery addresses or contact details. <Link className="font-bold text-orange underline" href="/cookies">Cookie policy</Link></p></div>
      <div className="mt-4 grid grid-cols-2 gap-2 sm:mt-0 sm:flex sm:shrink-0"><button type="button" className="min-h-11 rounded-full border border-navy/15 px-4 text-sm font-bold text-navy" onClick={() => choose("denied")}>Decline</button><button type="button" className="min-h-11 rounded-full bg-orange px-4 text-sm font-bold text-white" onClick={() => choose("granted")}>Allow analytics</button></div>
    </aside> : null}
  </>;
}
