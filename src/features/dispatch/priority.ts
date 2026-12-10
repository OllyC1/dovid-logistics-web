import type { ServiceLevel } from "@/features/pricing/types";

export type DispatchPriorityClass = "scheduled_due" | "aged" | "express" | "scheduled_upcoming" | "standard";

export type PrioritizableDelivery = {
  service_level: ServiceLevel | string;
  scheduled_at: string | null;
  created_at: string;
};

export type DispatchPriority = {
  rank: number;
  className: DispatchPriorityClass;
  label: string;
  urgent: boolean;
};

const SCHEDULED_DUE_WINDOW_MS = 30 * 60_000;
const STANDARD_AGING_MS = 60 * 60_000;

export function getDispatchPriority(delivery: PrioritizableDelivery, now = new Date()): DispatchPriority {
  const createdAt = new Date(delivery.created_at).getTime();
  const scheduledAt = delivery.scheduled_at ? new Date(delivery.scheduled_at).getTime() : Number.POSITIVE_INFINITY;

  if (delivery.service_level === "scheduled" && scheduledAt <= now.getTime() + SCHEDULED_DUE_WINDOW_MS) {
    return { rank: 0, className: "scheduled_due", label: "Scheduled · due soon", urgent: true };
  }
  if (delivery.service_level !== "scheduled" && Number.isFinite(createdAt) && createdAt <= now.getTime() - STANDARD_AGING_MS) {
    return { rank: 1, className: "aged", label: "Waiting · priority", urgent: true };
  }
  if (delivery.service_level === "express") {
    return { rank: 2, className: "express", label: "Express · ASAP", urgent: true };
  }
  if (delivery.service_level === "scheduled") {
    return { rank: 4, className: "scheduled_upcoming", label: "Scheduled", urgent: false };
  }
  return { rank: 3, className: "standard", label: "Standard", urgent: false };
}

export function compareDispatchPriority(left: PrioritizableDelivery, right: PrioritizableDelivery, now = new Date()) {
  const leftPriority = getDispatchPriority(left, now);
  const rightPriority = getDispatchPriority(right, now);
  if (leftPriority.rank !== rightPriority.rank) return leftPriority.rank - rightPriority.rank;

  if (left.service_level === "scheduled" && right.service_level === "scheduled") {
    const scheduledDifference = new Date(left.scheduled_at ?? left.created_at).getTime() - new Date(right.scheduled_at ?? right.created_at).getTime();
    if (scheduledDifference !== 0) return scheduledDifference;
  }
  return new Date(left.created_at).getTime() - new Date(right.created_at).getTime();
}

export function formatScheduledPickup(value: string | null) {
  if (!value) return null;
  return new Intl.DateTimeFormat("en-NG", {
    timeZone: "Africa/Lagos",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}
