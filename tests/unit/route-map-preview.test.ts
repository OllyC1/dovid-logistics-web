import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { decodeGooglePolyline } from "@/components/maps/route-map-preview";

describe("customer route map", () => {
  it("decodes a Google encoded road polyline", () => {
    expect(decodeGooglePolyline("_p~iF~ps|U_ulLnnqC_mqNvxq`@")).toEqual([
      { lat: 38.5, lng: -120.2 },
      { lat: 40.7, lng: -120.95 },
      { lat: 43.252, lng: -126.453 },
    ]);
  });

  it("keeps internal service-zone labels out of the customer route presentation", () => {
    const source = readFileSync("src/components/maps/route-map-preview.tsx", "utf8");
    expect(source).toContain("Your road route");
    expect(source).toContain("Open full route in Google Maps");
    expect(source).not.toMatch(/Zone [A-F]/);
  });

  it("renders a single mobile-first route map instead of separate embedded address maps", () => {
    const booking = readFileSync("src/components/booking/booking-wizard.tsx", "utf8");
    expect(booking).toContain("<RouteMapPreview");
    expect(booking.match(/showMapPreview=\{false\}/g)).toHaveLength(3);
    expect(booking).toContain("routePolyline");
  });
});
