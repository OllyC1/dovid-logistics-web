import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const manifest = readFileSync("src/app/manifest.ts", "utf8");
const globalStyles = readFileSync("src/app/globals.css", "utf8");
const authLayout = readFileSync("src/app/(auth)/layout.tsx", "utf8");
const loginPage = readFileSync("src/app/(auth)/login/page.tsx", "utf8");
const proxy = readFileSync("src/proxy.ts", "utf8");
const header = readFileSync("src/components/layout/header.tsx", "utf8");
const footer = readFileSync("src/components/layout/footer.tsx", "utf8");
const pushWorker = readFileSync("public/push-sw.js", "utf8");
const homePage = readFileSync("src/app/page.tsx", "utf8");
const standaloneEntry = readFileSync("src/components/pwa/standalone-app-entry.tsx", "utf8");

describe("installable Dovid application shell", () => {
  it("opens every installed app at the shared secure login entry", () => {
    expect(manifest).toContain('id: "/"');
    expect(manifest).toContain('start_url: "/login"');
    expect(manifest).toContain('scope: "/"');
    expect(manifest).toContain('display: "standalone"');
  });

  it("routes returning authenticated users from login to their role workspace", () => {
    expect(loginPage).toContain('export const dynamic = "force-dynamic"');
    expect(loginPage).toContain("getAuthenticatedRole().catch(() => null)");
    expect(loginPage).toContain("postLoginDestination(auth.staffRole, auth.staffStatus, auth.currentAal)");
    expect(proxy).toContain('"/login"');
  });

  it("uses app chrome in standalone mode while preserving the normal website", () => {
    expect(globalStyles).toContain("@media (display-mode: standalone)");
    expect(globalStyles).toContain("[data-public-site-chrome] { display: none !important; }");
    expect(globalStyles).toContain("env(safe-area-inset-top)");
    expect(header).toContain("data-public-site-chrome");
    expect(footer).toContain("data-public-site-chrome");
    expect(authLayout).toContain("data-auth-shell");
    expect(authLayout).toContain("data-auth-card");
    expect(globalStyles).toContain("[data-standalone-home] { display: none !important; }");
    expect(homePage).toContain("<StandaloneAppEntry />");
    expect(standaloneEntry).toContain('router.replace("/login")');
  });

  it("keeps Android push delivery independent of an open or active browser page", () => {
    expect(pushWorker).toContain('self.addEventListener("push"');
    expect(pushWorker).toContain('self.addEventListener("notificationclick"');
    expect(pushWorker).toContain("self.clients.openWindow(url)");
    expect(pushWorker).not.toMatch(/getAuthenticatedRole|signInWithPassword/);
  });
});
