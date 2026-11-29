import { randomUUID } from "node:crypto";

type AdminClient = ReturnType<(typeof import("@/lib/supabase/admin"))["createSupabaseAdminClient"]>;
type ControlledRole = "customer" | "admin" | "rider";

export type ControlledRiderFixture = {
  orderId: string;
  quoteId: string;
  pricingRuleId: string;
  paymentIntentId: string;
  serviceAreaId: string;
  runId?: string;
  vehicleId?: string;
};

type IdentityIds = { customerId: string; administratorId: string; riderId: string };

async function insert(admin: AdminClient, table: string, values: Record<string, unknown> | Record<string, unknown>[]) {
  const result = await admin.from(table).insert(values);
  if (result.error) throw result.error;
}

async function remove(admin: AdminClient, table: string, column: string, value: string) {
  const result = await admin.from(table).delete().eq(column, value);
  if (result.error) throw result.error;
}

async function requireControlledIdentity(admin: AdminClient, userId: string, expectedRole: ControlledRole) {
  const { data, error } = await admin.auth.admin.getUserById(userId);
  const user = data.user;
  if (error || !user || user.app_metadata?.controlled_e2e !== true || user.app_metadata?.e2e_role !== expectedRole) {
    throw new Error("Controlled test identity is invalid");
  }
  const expectedProfileRole = expectedRole === "admin" ? "admin" : expectedRole;
  const { data: profile } = await admin.from("profiles").select("role").eq("id", userId).maybeSingle();
  if (profile?.role !== expectedProfileRole) throw new Error("Controlled test profile role is invalid");
  if (expectedRole !== "customer") {
    const { data: membership } = await admin.from("staff_memberships")
      .select("staff_role,status")
      .eq("user_id", userId)
      .eq("staff_role", expectedRole)
      .eq("status", "active")
      .maybeSingle();
    if (!membership) throw new Error("Controlled staff membership is invalid");
  }
}

async function requireControlledFixture(admin: AdminClient, orderId: string) {
  const { data: order } = await admin.from("delivery_orders")
    .select("id,customer_id,rider_id,quote_id,order_reference")
    .eq("id", orderId)
    .maybeSingle();
  if (!order || !order.customer_id || !order.rider_id || !order.quote_id || !order.order_reference.startsWith("DOV-RIDER-")) {
    throw new Error("Controlled rider fixture was not found");
  }
  const { data: quote } = await admin.from("quotes").select("request_payload").eq("id", order.quote_id).maybeSingle();
  const requestPayload = quote?.request_payload as Record<string, unknown> | null;
  if (requestPayload?.controlledE2E !== true) throw new Error("Order is not a controlled rider fixture");
  await Promise.all([
    requireControlledIdentity(admin, order.customer_id, "customer"),
    requireControlledIdentity(admin, order.rider_id, "rider"),
  ]);
  return order;
}

async function cleanupKnownFixture(admin: AdminClient, fixture: ControlledRiderFixture) {
  const [{ data: linkedAssignments }, { data: linkedRunAssignments }] = await Promise.all([
    admin.from("delivery_assignments").select("delivery_run_id,vehicle_id").eq("order_id", fixture.orderId),
    admin.from("run_assignments").select("run_id").eq("order_id", fixture.orderId),
  ]);
  const runIds = new Set([
    fixture.runId,
    ...(linkedAssignments ?? []).map((assignment) => assignment.delivery_run_id),
    ...(linkedRunAssignments ?? []).map((assignment) => assignment.run_id),
  ].filter((id): id is string => Boolean(id)));
  const vehicleIds = new Set([
    fixture.vehicleId,
    ...(linkedAssignments ?? []).map((assignment) => assignment.vehicle_id),
  ].filter((id): id is string => Boolean(id)));
  const { data: intents } = await admin.from("payment_intents").select("id").eq("order_id", fixture.orderId);
  for (const intent of intents ?? []) {
    for (const table of ["payment_refunds", "payment_disputes", "payment_reconciliations", "payment_checkout_sessions"]) {
      await remove(admin, table, "payment_intent_id", intent.id);
    }
  }
  const { data: notifications } = await admin.from("notifications").select("id,metadata").eq("order_id", fixture.orderId);
  for (const notification of notifications ?? []) {
    const { count, error } = await admin.from("notification_delivery_attempts")
      .select("id", { count: "exact", head: true })
      .eq("notification_id", notification.id);
    if (error) throw error;
    if ((count ?? 0) > 0) {
      const retained = await admin.from("notifications").update({
        customer_id: null,
        order_id: null,
        recipient_email: null,
        title: "Controlled acceptance audit",
        subject: "Controlled acceptance audit",
        body: "Controlled test notification retained for immutable provider-delivery audit.",
        metadata: {
          ...((notification.metadata as Record<string, unknown> | null) ?? {}),
          controlledE2E: true,
          cleanupRedacted: true,
        },
      }).eq("id", notification.id).eq("order_id", fixture.orderId);
      if (retained.error) throw retained.error;
    } else {
      await remove(admin, "notifications", "id", notification.id);
    }
  }
  for (const table of [
    "customer_surcharges", "redelivery_requests", "delivery_incidents", "delivery_attempts",
    "delivery_waiting_sessions", "delivery_expense_reports", "delivery_expenses", "delivery_feedback",
    "parcel_custody_events", "delivery_proofs", "payment_transactions", "guest_order_access_tokens",
    "payer_change_requests", "receiver_payment_tokens",
  ]) await remove(admin, table, "order_id", fixture.orderId);
  for (const runId of runIds) {
    await remove(admin, "delivery_run_stops", "run_id", runId);
    await remove(admin, "run_assignments", "run_id", runId);
  }
  await remove(admin, "delivery_assignments", "order_id", fixture.orderId);
  await remove(admin, "payment_intents", "order_id", fixture.orderId);
  await remove(admin, "delivery_status_events", "order_id", fixture.orderId);
  await remove(admin, "delivery_packages", "order_id", fixture.orderId);
  await remove(admin, "audit_logs", "resource_id", fixture.orderId);
  await remove(admin, "delivery_orders", "id", fixture.orderId);
  for (const runId of runIds) await remove(admin, "delivery_runs", "id", runId);
  for (const vehicleId of vehicleIds) await remove(admin, "fleet_vehicles", "id", vehicleId);
  await remove(admin, "quote_cost_estimates", "quote_id", fixture.quoteId);
  await remove(admin, "guest_quote_access_tokens", "quote_id", fixture.quoteId);
  await remove(admin, "quotes", "id", fixture.quoteId);
  await remove(admin, "pricing_rules", "id", fixture.pricingRuleId);
  await remove(admin, "service_areas", "id", fixture.serviceAreaId);
}

export async function createControlledRiderFixture(
  admin: AdminClient,
  identities: IdentityIds,
  withRun: boolean,
) {
  await Promise.all([
    requireControlledIdentity(admin, identities.customerId, "customer"),
    requireControlledIdentity(admin, identities.administratorId, "admin"),
    requireControlledIdentity(admin, identities.riderId, "rider"),
  ]);
  const { count: activeFixtureCount, error: fixtureCountError } = await admin.from("delivery_orders")
    .select("id", { count: "exact", head: true })
    .eq("customer_id", identities.customerId)
    .like("order_reference", "DOV-RIDER-%");
  if (fixtureCountError || (activeFixtureCount ?? 0) >= 4) throw new Error("Controlled rider fixture limit reached");

  const pricingRuleId = randomUUID();
  const quoteId = randomUUID();
  const orderId = randomUUID();
  const paymentIntentId = randomUUID();
  const serviceAreaId = randomUUID();
  const zoneId = randomUUID();
  const suffix = orderId.slice(0, 8).toUpperCase();
  const fixture: ControlledRiderFixture = { orderId, quoteId, pricingRuleId, paymentIntentId, serviceAreaId };

  try {
    await insert(admin, "pricing_rules", {
      id: pricingRuleId, name: `Rider acceptance ${suffix}`, base_fee_minor: 10_000,
      included_distance_meters: 0, per_kilometer_minor: 0, minimum_fee_minor: 10_000, active: false,
    });
    await insert(admin, "quotes", {
      id: quoteId, pricing_rule_id: pricingRuleId, customer_id: identities.customerId,
      request_payload: {
        pickupAddress: "Bodija, Ibadan", deliveryAddress: "Dugbe, Ibadan", packageSize: "small",
        packageCategory: "parcel", additionalStops: [], oversized: false, controlledE2E: true,
      },
      distance_meters: 4_000, amount_minor: 10_000, currency: "NGN",
      expires_at: new Date(Date.now() + 60 * 60_000).toISOString(), status: "confirmed",
      service_level: "standard", payment_method: "online",
    });
    await insert(admin, "delivery_orders", {
      id: orderId, customer_id: identities.customerId, quote_id: quoteId,
      order_reference: `DOV-RIDER-${suffix}`, tracking_reference: `TRK-RIDER-${suffix}`,
      idempotency_key: randomUUID(), pickup_address: "Bodija, Ibadan", pickup_latitude: 7.435,
      pickup_longitude: 3.91, delivery_address: "Dugbe, Ibadan", delivery_latitude: 7.3878,
      delivery_longitude: 3.8796, sender_name: "Controlled Sender", sender_phone: "08000000000",
      // Receiver-paid fixtures avoid exercising the real sender auto-dispatch
      // trigger. The payment is still fully cleared before rider assignment.
      recipient_name: "Controlled Receiver", recipient_phone: "08000000001", payer: "receiver_before_delivery",
      payment_method: "online", delivery_status: "awaiting_assignment", payment_status: "pending",
      distance_meters: 4_000, quoted_amount_minor: 10_000, currency: "NGN",
    });
    await insert(admin, "delivery_packages", {
      order_id: orderId, category: "parcel", size: "small",
      description: "Controlled mobile rider acceptance parcel", weight_grams: 1_000,
      length_mm: 250, width_mm: 180, height_mm: 120,
    });
    await insert(admin, "service_areas", {
      id: serviceAreaId, slug: `e2e-rider-${suffix.toLowerCase()}`,
      name: `Controlled rider area ${suffix}`, city: "Ibadan", state: "Oyo", active: false,
    });
    await insert(admin, "service_zones", {
      id: zoneId, service_area_id: serviceAreaId, name: `Controlled rider zone ${suffix}`,
      code: `E2E${suffix.slice(0, 6)}`, boundary_geojson: null, active: false,
      operational_status: "draft", booking_eligibility: "unavailable",
      dispatch_approval_required: true, boundary_source: "Controlled hosted mobile acceptance fixture",
    });
    await insert(admin, "service_area_operational_settings", {
      service_area_id: serviceAreaId, max_active_assignments_per_rider: 2,
      waiting_free_minutes: 10, waiting_fee_per_minute_kobo: 5_000,
      maximum_continuous_riding_minutes: 180, minimum_break_minutes: 20,
    });
    const orderZones = await admin.from("delivery_orders")
      .update({ pickup_zone_id: zoneId, delivery_zone_id: zoneId })
      .eq("id", orderId);
    if (orderZones.error) throw orderZones.error;
    await insert(admin, "payment_intents", {
      id: paymentIntentId, order_id: orderId, provider: "paystack",
      provider_reference: `rider-fixture-${orderId}`, amount_minor: 10_000, currency: "NGN",
      status: "paid", idempotency_key: randomUUID(), last_provider_status: "success",
      last_verified_at: new Date().toISOString(),
    });
    await insert(admin, "payment_transactions", {
      payment_intent_id: paymentIntentId, order_id: orderId,
      provider_transaction_id: `rider-test-${orderId}`, amount_minor: 10_000,
      currency: "NGN", status: "paid", immutable_payload: { domain: "test", fixture: true },
    });
    const payment = await admin.from("delivery_orders").update({ payment_status: "paid" })
      .eq("id", orderId).eq("payment_status", "pending").select("id").single();
    if (payment.error || !payment.data) throw payment.error ?? new Error("Controlled payment state was not applied");
    const assignment = await admin.from("delivery_orders")
      .update({ rider_id: identities.riderId, delivery_status: "assigned" })
      .eq("id", orderId).eq("delivery_status", "awaiting_assignment").select("id,rider_id").single();
    if (assignment.error || assignment.data?.rider_id !== identities.riderId) {
      throw assignment.error ?? new Error("Controlled rider assignment was not applied");
    }
    await insert(admin, "delivery_status_events", {
      order_id: orderId, previous_status: "awaiting_assignment", new_status: "assigned",
      actor_id: identities.administratorId, actor_type: "admin",
      metadata: { fixture: true, paymentClearanceVerified: true },
    });

    if (withRun) {
      const vehicleId = randomUUID();
      const runId = randomUUID();
      const deliveryAssignmentId = randomUUID();
      fixture.runId = runId;
      fixture.vehicleId = vehicleId;
      await insert(admin, "fleet_vehicles", {
        id: vehicleId, code: `E2E-RIDER-${suffix}`, operational_status: "assigned",
        assigned_rider_id: identities.riderId, max_active_assignments: 2, safety_status: "cleared",
        max_payload_weight_grams: 18_000, cargo_length_mm: 500, cargo_width_mm: 400,
        cargo_height_mm: 400, capacity_verified_at: new Date().toISOString(),
        capacity_verified_by: identities.administratorId, created_by: identities.administratorId,
      });
      await insert(admin, "delivery_runs", {
        id: runId, run_reference: `RUN-RIDER-${suffix}`, rider_id: identities.riderId,
        vehicle_id: vehicleId, status: "active", scheduled_start_at: new Date().toISOString(),
        started_at: new Date().toISOString(), compliance_confirmed_at: new Date().toISOString(),
        compliance_confirmed_by: identities.administratorId,
        compliance_notes: "Controlled hosted rider return workflow",
        idempotency_key: randomUUID(), created_by: identities.administratorId,
      });
      await insert(admin, "delivery_assignments", {
        id: deliveryAssignmentId, order_id: orderId, vehicle_id: vehicleId,
        rider_id: identities.riderId, assigned_by: identities.administratorId,
        score_snapshot: { fixture: true }, delivery_run_id: runId,
      });
      await insert(admin, "run_assignments", {
        run_id: runId, order_id: orderId, delivery_assignment_id: deliveryAssignmentId,
        status: "assigned", package_weight_grams: 1_000, package_volume_mm3: 5_400_000,
        compatibility_snapshot: { fixture: true }, route_snapshot: { fixture: true, durationSeconds: 1_800 },
        idempotency_key: randomUUID(),
      });
      await insert(admin, "delivery_run_stops", [{
        run_id: runId, order_id: orderId, stop_type: "pickup", sequence: 1, status: "next",
        address: "Bodija, Ibadan", latitude: 7.435, longitude: 3.91,
      }, {
        run_id: runId, order_id: orderId, stop_type: "dropoff", sequence: 2, status: "pending",
        address: "Dugbe, Ibadan", latitude: 7.3878, longitude: 3.8796,
      }]);
    }
    return fixture;
  } catch (error) {
    await cleanupKnownFixture(admin, fixture).catch(() => undefined);
    throw error;
  }
}

export async function cleanupControlledRiderFixture(admin: AdminClient, fixture: ControlledRiderFixture) {
  await requireControlledFixture(admin, fixture.orderId);
  await cleanupKnownFixture(admin, fixture);
}

export async function getControlledRiderFixtureStatus(admin: AdminClient, orderId: string) {
  await requireControlledFixture(admin, orderId);
  const [{ data: order }, proof, handover, returned, expense, { data: attempt }, { data: runAssignment }] = await Promise.all([
    admin.from("delivery_orders").select("delivery_status,payment_status").eq("id", orderId).single(),
    admin.from("delivery_proofs").select("id", { count: "exact", head: true }).eq("order_id", orderId),
    admin.from("parcel_custody_events").select("id", { count: "exact", head: true }).eq("order_id", orderId).eq("event_type", "handover_completed"),
    admin.from("parcel_custody_events").select("id", { count: "exact", head: true }).eq("order_id", orderId).eq("event_type", "returned_to_sender"),
    admin.from("delivery_expense_reports").select("id", { count: "exact", head: true }).eq("order_id", orderId),
    admin.from("delivery_attempts").select("status").eq("order_id", orderId).maybeSingle(),
    admin.from("run_assignments").select("status,released_at").eq("order_id", orderId).maybeSingle(),
  ]);
  return {
    deliveryStatus: order?.delivery_status ?? null,
    paymentStatus: order?.payment_status ?? null,
    proofCount: proof.count ?? 0,
    handoverCount: handover.count ?? 0,
    returnCount: returned.count ?? 0,
    expenseCount: expense.count ?? 0,
    attemptStatus: attempt?.status ?? null,
    runAssignmentStatus: runAssignment?.status ?? null,
    runAssignmentReleased: Boolean(runAssignment?.released_at),
  };
}
