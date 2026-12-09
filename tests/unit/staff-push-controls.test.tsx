// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StaffPushControls } from "@/components/notifications/staff-push-controls";

describe.each([375, 390])("staff push controls at %ipx", viewportWidth => {
  beforeEach(() => {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: viewportWidth });
    Object.defineProperty(window, "PushManager", { configurable: true, value: class PushManager {} });
    Object.defineProperty(window, "Notification", {
      configurable: true,
      value: { permission: "default", requestPermission: vi.fn() }
    });
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: { getRegistration: vi.fn().mockResolvedValue(undefined) }
    });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: vi.fn().mockResolvedValue({ configured: true, subscribed: false, publicKey: "vapid-public-key" })
    }));
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("shows an explicit Android opt-in without assignment decision controls", async () => {
    render(<StaffPushControls />);
    expect(await screen.findByRole("button", { name: "Enable alerts" })).toBeTruthy();
    expect(screen.getByText(/Assignments remain automatic|new assignments are visible/i)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /decline|accept assignment/i })).toBeNull();
  });
});

