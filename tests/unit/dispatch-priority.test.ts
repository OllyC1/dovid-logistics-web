import { describe, expect, it } from "vitest";
import { compareDispatchPriority, getDispatchPriority } from "@/features/dispatch/priority";

const now = new Date("2026-12-10T12:00:00.000Z");
const delivery = (service_level: string, created_at: string, scheduled_at: string | null = null) => ({ service_level, created_at, scheduled_at });

describe("delivery dispatch priority", () => {
  it("puts scheduled work due within 30 minutes first", () => {
    expect(getDispatchPriority(delivery("scheduled", "2026-12-10T11:55:00.000Z", "2026-12-10T12:20:00.000Z"), now)).toMatchObject({ rank: 0, className: "scheduled_due", urgent: true });
  });

  it("ages non-scheduled work ahead of new express work without promoting future scheduled work", () => {
    const agedStandard = delivery("standard", "2026-12-10T10:30:00.000Z");
    const express = delivery("express", "2026-12-10T11:55:00.000Z");
    const standard = delivery("standard", "2026-12-10T11:50:00.000Z");
    const futureScheduled = delivery("scheduled", "2026-12-10T09:00:00.000Z", "2026-12-11T12:00:00.000Z");
    expect(compareDispatchPriority(agedStandard, express, now)).toBeLessThan(0);
    expect(compareDispatchPriority(express, standard, now)).toBeLessThan(0);
    expect(compareDispatchPriority(standard, futureScheduled, now)).toBeLessThan(0);
  });

  it("orders scheduled deliveries in the same priority class by pickup time", () => {
    const earlier = delivery("scheduled", "2026-12-10T11:50:00.000Z", "2026-12-11T10:00:00.000Z");
    const later = delivery("scheduled", "2026-12-10T11:40:00.000Z", "2026-12-11T11:00:00.000Z");
    expect(compareDispatchPriority(earlier, later, now)).toBeLessThan(0);
  });
});
