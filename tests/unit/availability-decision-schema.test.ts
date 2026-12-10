import { describe, expect, it } from "vitest";
import { availabilityDecisionSchema } from "@/app/api/admin/dispatch/requests/[id]/route";

describe("manual availability approval validation", () => {
  it("requires a pricing mode for approval", () => {
    expect(availabilityDecisionSchema.safeParse({ status: "approved", reason: "Verified parcel capacity." }).success).toBe(false);
    expect(availabilityDecisionSchema.safeParse({ status: "approved", reason: "Verified parcel capacity.", priceMode: "calculated" }).success).toBe(true);
  });

  it("requires an integer NGN minor-unit amount for custom prices", () => {
    expect(availabilityDecisionSchema.safeParse({ status: "approved", reason: "Customer agreed custom handling.", priceMode: "custom" }).success).toBe(false);
    expect(availabilityDecisionSchema.safeParse({ status: "approved", reason: "Customer agreed custom handling.", priceMode: "custom", approvedAmountMinor: 350_000 }).success).toBe(true);
    expect(availabilityDecisionSchema.safeParse({ status: "approved", reason: "Customer agreed custom handling.", priceMode: "custom", approvedAmountMinor: 350_000.5 }).success).toBe(false);
  });

  it("does not allow a rejected request to carry pricing instructions", () => {
    expect(availabilityDecisionSchema.safeParse({ status: "rejected", reason: "Parcel exceeds safe motorcycle capacity.", priceMode: "calculated" }).success).toBe(false);
  });
});
