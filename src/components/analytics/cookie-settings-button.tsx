"use client";

export function CookieSettingsButton({ className }: { className?: string }) {
  return <button type="button" className={className} onClick={() => window.dispatchEvent(new Event("dovid:open-cookie-preferences"))}>Cookie settings</button>;
}
