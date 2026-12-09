// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StaffPushControls } from "@/components/notifications/staff-push-controls";

const navigation = vi.hoisted(() => ({ pathname: "/rider" }));
vi.mock("next/navigation", () => ({ usePathname: () => navigation.pathname }));

describe.each([375, 390])("staff push controls at %ipx", viewportWidth => {
  beforeEach(() => {
    navigation.pathname = "/rider";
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

  it("disappears after this device has enabled notifications", async () => {
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: {
        getRegistration: vi.fn().mockResolvedValue({ pushManager: { getSubscription: vi.fn().mockResolvedValue({ endpoint: "https://push.example/device" }) } })
      }
    });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: vi.fn().mockResolvedValue({ configured: true, subscribed: true, publicKey: "vapid-public-key" })
    }));

    render(<StaffPushControls />);
    await vi.waitFor(() => expect(navigator.serviceWorker.getRegistration).toHaveBeenCalled());
    expect(screen.queryByText("Android delivery alerts")).toBeNull();
    expect(screen.queryByRole("button", { name: "Disable on this device" })).toBeNull();
  });

  it("does not occupy delivery detail screens", async () => {
    navigation.pathname = "/rider/orders/order-1";
    render(<StaffPushControls />);
    await Promise.resolve();
    expect(screen.queryByText("Android delivery alerts")).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });
});

