import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { hashAssistedSecret } from "@/features/assisted-bookings/security";
import { getDispatchManagerAuthorization as getAuthenticatedRole } from "@/lib/auth/staff";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const availabilityDecisionSchema = z.object({
  status: z.enum(["approved", "rejected"]),
  reason: z.string().trim().min(8).max(1_000),
  priceMode: z.enum(["calculated", "custom"]).optional(),
  approvedAmountMinor: z.number().int().min(0).max(100_000_000).optional(),
}).superRefine((value, context) => {
  if (value.status === "approved" && !value.priceMode) context.addIssue({ code: "custom", path: ["priceMode"], message: "Choose the approved pricing method." });
  if (value.status === "approved" && value.priceMode === "custom" && value.approvedAmountMinor === undefined) context.addIssue({ code: "custom", path: ["approvedAmountMinor"], message: "Enter the approved customer price." });
  if (value.status === "rejected" && (value.priceMode || value.approvedAmountMinor !== undefined)) context.addIssue({ code: "custom", path: ["priceMode"], message: "Rejected requests cannot set a price." });
});

function record(value: unknown) { return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {}; }
function integer(value: unknown) { return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null; }

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await getAuthenticatedRole();
  if (!auth || auth.role !== "admin") return NextResponse.json({ error: "Admin authorization required" }, { status: 403 });
  const parsed = availabilityDecisionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "A valid decision, price and reason are required.", issues: parsed.error.flatten() }, { status: 400 });
  const { id } = await params;
  const admin = createSupabaseAdminClient();
  const { data: pendingRequest, error: loadError } = await admin.from("delivery_availability_requests")
    .select("id,reference_code,status,request_payload,pricing_snapshot")
    .eq("id", id)
    .eq("status", "pending")
    .maybeSingle();
  if (loadError) return NextResponse.json({ error: loadError.message }, { status: 409 });
  if (!pendingRequest) return NextResponse.json({ error: "This request was already reviewed or is no longer pending." }, { status: 409 });

  const payload = record(pendingRequest.request_payload);
  const pricingSnapshot = record(pendingRequest.pricing_snapshot);
  const pricingInternal = record(pricingSnapshot.internal);
  const calculatedAmountMinor = integer(pricingSnapshot.customerTotalKobo);
  const minimumProfitableAmountMinor = integer(pricingInternal.minimumProfitableCustomerTotalKobo);
  let approvedAmountMinor: number | null = null;
  let priceMode: "calculated" | "custom" | null = null;
  let approvalPricingSnapshot: Record<string, unknown> | null = null;

  if (parsed.data.status === "approved") {
    if (calculatedAmountMinor === null) return NextResponse.json({ error: "The verified calculated price is unavailable. Refresh the request before approving it." }, { status: 409 });
    priceMode = parsed.data.priceMode!;
    approvedAmountMinor = priceMode === "custom" ? parsed.data.approvedAmountMinor! : calculatedAmountMinor;
    const belowProfitabilityFloor = minimumProfitableAmountMinor !== null && approvedAmountMinor < minimumProfitableAmountMinor;
    if (belowProfitabilityFloor && auth.staffRole !== "super_admin") return NextResponse.json({ error: "Only a verified Super Admin can approve a price below the profitability floor." }, { status: 403 });
    approvalPricingSnapshot = {
      calculatedAmountMinor,
      approvedAmountMinor,
      currency: "NGN",
      priceMode,
      minimumProfitableAmountMinor,
      belowProfitabilityFloor,
      approvedBy: auth.user.id,
      approvedAt: new Date().toISOString(),
      reason: parsed.data.reason,
      sourcePricingSnapshot: pricingSnapshot,
    };
  }

  const now = new Date().toISOString();
  const { data, error } = await admin.from("delivery_availability_requests").update({
    status: parsed.data.status,
    review_reason: parsed.data.reason,
    reviewed_by: auth.user.id,
    reviewed_at: now,
    updated_at: now,
    approval_price_mode: priceMode,
    approved_amount_minor: approvedAmountMinor,
    approved_currency: approvedAmountMinor === null ? null : "NGN",
    approval_pricing_snapshot: approvalPricingSnapshot,
  }).eq("id", id).eq("status", "pending").select("id,reference_code,status,request_payload,approved_amount_minor,approved_currency,approval_price_mode").single();
  if (error) return NextResponse.json({ error: error.message }, { status: 409 });

  await admin.from("audit_logs").insert({ actor_id: auth.user.id, actor_type: "admin", action: `availability_request.${parsed.data.status}`, resource_type: "delivery_availability_request", resource_id: id, metadata: { reason: parsed.data.reason, priceMode, approvedAmountMinor, currency: approvedAmountMinor === null ? null : "NGN", belowProfitabilityFloor: Boolean(approvalPricingSnapshot?.belowProfitabilityFloor) } });

  const email = z.email().safeParse(payload.notificationEmail);
  let notificationQueued = false;
  if (email.success) {
    const token = parsed.data.status === "approved" ? randomBytes(32).toString("base64url") : null;
    if (token) {
      const { error: tokenError } = await admin.from("availability_request_access_tokens").insert({ availability_request_id: data.id, token_hash: hashAssistedSecret(token), expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString() });
      if (!tokenError) {
        const { error: notificationError } = await admin.from("notifications").insert({ customer_id: null, order_id: null, channel: "email", event_type: "dispatch_request_approved", title: "Your Dovid route is approved", subject: "Continue your Dovid Logistics booking", body: `Dispatch approved delivery request ${data.reference_code} at the reviewed price. Your order has not been created and no rider has been assigned yet. Review and accept the secure quote, then complete the applicable payment step.`, recipient_email: email.data.toLowerCase(), deduplication_key: `email:availability-approved:${data.id}`, status: "queued", delivery_status: "queued", priority: 85, metadata: { actionPath: `/book?approvalToken=${token}`, availabilityRequestId: data.id, reference: data.reference_code, pickupAddress: payload.pickupAddress, deliveryAddress: payload.deliveryAddress, amountMinor: approvedAmountMinor, currency: "NGN" }, next_attempt_at: now });
        notificationQueued = !notificationError;
      }
    } else {
      const { error: notificationError } = await admin.from("notifications").insert({ customer_id: null, order_id: null, channel: "email", event_type: "dispatch_request_rejected", title: "Update on your Dovid delivery request", subject: "Update on your Dovid Logistics route request", body: `Dispatch could not approve delivery request ${data.reference_code}. No order was created and no payment was taken.`, recipient_email: email.data.toLowerCase(), deduplication_key: `email:availability-rejected:${data.id}`, status: "queued", delivery_status: "queued", priority: 80, metadata: { actionPath: "/book", availabilityRequestId: data.id, reference: data.reference_code, pickupAddress: payload.pickupAddress, deliveryAddress: payload.deliveryAddress, reason: parsed.data.reason }, next_attempt_at: now });
      notificationQueued = !notificationError;
    }
  }
  return NextResponse.json({ status: parsed.data.status, reference: data.reference_code, notificationQueued, continuationReady: parsed.data.status === "approved", approvedAmountMinor, currency: approvedAmountMinor === null ? null : "NGN", priceMode });
}
