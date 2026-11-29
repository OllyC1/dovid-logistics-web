import { describe, expect, it } from "vitest";
import { prioritizeServiceZones } from "@/features/service-areas/prioritization";

describe("service-zone prioritization", () => {
  it("evaluates a reviewed local zone before the citywide fallback", () => {
    const zones = prioritizeServiceZones([
      { code: "IBD", is_citywide: true },
      { code: "F", is_citywide: false },
      { code: "A", is_citywide: false },
    ]);

    expect(zones.map((zone) => zone.code)).toEqual(["F", "A", "IBD"]);
  });

  it("does not mutate the database result array", () => {
    const original = [
      { code: "IBD", is_citywide: true },
      { code: "A", is_citywide: false },
    ];

    prioritizeServiceZones(original);

    expect(original.map((zone) => zone.code)).toEqual(["IBD", "A"]);
  });
});
