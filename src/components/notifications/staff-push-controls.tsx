"use client";

import { Bell, BellOff, LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";

type State = "loading" | "unsupported" | "unconfigured" | "denied" | "disabled" | "enabled" | "error";

function applicationServerKey(value: string) {
  const padding = "=".repeat((4 - value.length % 4) % 4);
  const base64 = (value + padding).replaceAll("-", "+").replaceAll("_", "/");
  return Uint8Array.from(atob(base64), character => character.charCodeAt(0));
}

async function registration() {
  return navigator.serviceWorker.register("/push-sw.js", { scope: "/" });
}

export function StaffPushControls() {
  const [state, setState] = useState<State>("loading");
  const [publicKey, setPublicKey] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function inspect() {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        if (active) setState("unsupported");
        return;
      }
      try {
        const response = await fetch("/api/staff/push-subscriptions", { cache: "no-store" });
        if (!response.ok) throw new Error("settings unavailable");
        const settings = await response.json() as { configured: boolean; subscribed: boolean; publicKey: string | null };
        if (!active) return;
        setPublicKey(settings.publicKey);
        if (!settings.configured) setState("unconfigured");
        else if (Notification.permission === "denied") setState("denied");
        else {
          const worker = await navigator.serviceWorker.getRegistration("/push-sw.js");
          const localSubscription = await worker?.pushManager.getSubscription();
          if (active) setState(settings.subscribed && Boolean(localSubscription) ? "enabled" : "disabled");
        }
      } catch {
        if (active) setState("error");
      }
    }
    void inspect();
    return () => { active = false; };
  }, []);

  async function enable() {
    if (!publicKey) return;
    setState("loading");
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "disabled");
        return;
      }
      const worker = await registration();
      const existing = await worker.pushManager.getSubscription();
      const subscription = existing ?? await worker.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: applicationServerKey(publicKey)
      });
      const response = await fetch("/api/staff/push-subscriptions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(subscription.toJSON())
      });
      if (!response.ok) throw new Error("subscription failed");
      setState("enabled");
    } catch {
      setState("error");
    }
  }

  async function disable() {
    setState("loading");
    try {
      const worker = await navigator.serviceWorker.ready;
      const subscription = await worker.pushManager.getSubscription();
      if (subscription) {
        const response = await fetch("/api/staff/push-subscriptions", {
          method: "DELETE",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ endpoint: subscription.endpoint })
        });
        if (!response.ok) throw new Error("revocation failed");
        await subscription.unsubscribe();
      }
      setState("disabled");
    } catch {
      setState("error");
    }
  }

  if (state === "unsupported") return null;
  const enabled = state === "enabled";
  return <aside className="mb-5 rounded-2xl border border-navy/10 bg-white p-4 shadow-sm sm:mb-6 sm:p-5" aria-live="polite">
    <div className="flex items-start gap-3">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-orange/10 text-orange-dark" aria-hidden="true">
        {enabled ? <Bell className="size-5" /> : <BellOff className="size-5" />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-extrabold text-navy">Android delivery alerts</p>
        <p className="mt-1 text-sm leading-6 text-slate">
          {enabled && "Alerts are enabled on this device. Assignments remain automatic."}
          {state === "disabled" && "Enable lock-screen alerts so new assignments are visible even when this workspace is closed."}
          {state === "denied" && "Notifications are blocked in Android browser settings. Allow them for Dovid Logistics, then reload this page."}
          {state === "unconfigured" && "Device alerts are temporarily unavailable. In-app notifications remain active."}
          {state === "error" && "Alert settings could not be updated. In-app notifications remain active; please retry."}
          {state === "loading" && "Checking this device’s alert settings…"}
        </p>
        {(state === "disabled" || state === "error") && publicKey ? <button type="button" onClick={enable} className="mt-3 min-h-11 touch-manipulation rounded-full bg-orange px-5 py-2.5 text-sm font-extrabold text-navy transition active:scale-[0.98]">Enable alerts</button> : null}
        {enabled ? <button type="button" onClick={disable} className="mt-3 min-h-11 touch-manipulation rounded-full border border-navy/15 px-5 py-2.5 text-sm font-bold text-navy transition active:scale-[0.98]">Disable on this device</button> : null}
        {state === "loading" ? <LoaderCircle className="mt-3 size-5 animate-spin text-orange" aria-label="Loading" /> : null}
      </div>
    </div>
  </aside>;
}

