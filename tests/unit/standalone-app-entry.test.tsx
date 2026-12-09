// @vitest-environment jsdom

import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StandaloneAppEntry } from "@/components/pwa/standalone-app-entry";

const navigation = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: navigation.replace }) }));

describe.each([375, 390])("standalone app entry at %ipx", viewportWidth => {
  beforeEach(() => {
    navigation.replace.mockReset();
    Object.defineProperty(window, "innerWidth", { configurable: true, value: viewportWidth });
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: vi.fn().mockReturnValue({ matches: true })
    });
  });

  afterEach(cleanup);

  it("keeps the marketing homepage out of the installed app", async () => {
    render(<StandaloneAppEntry />);
    await vi.waitFor(() => expect(navigation.replace).toHaveBeenCalledWith("/login"));
  });
});
