"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ActionFeedback } from "@/components/ui/action-feedback";
import { ReasonDialog } from "@/components/ui/reason-dialog";
import { AvailabilityApprovalDialog } from "@/components/admin/availability-approval-dialog";
import type { DispatchReadiness } from "@/features/dispatch/readiness";
import { compareDispatchPriority, formatScheduledPickup, getDispatchPriority } from "@/features/dispatch/priority";

type Rider = { id: string; full_name: string | null };
type Vehicle = { id: string; code: string; registration_number: string | null; registration_verified_at: string | null; registration_verification_method: string | null; registration_verification_reference: string | null; manufacturer: string | null; model: string | null; model_year: number | null; operational_status: string; safety_status: string; assigned_rider_id: string | null; home_territory_codes: string[]; max_active_assignments: number; max_payload_weight_grams: number | null; cargo_length_mm: number | null; cargo_width_mm: number | null; cargo_height_mm: number | null; capacity_verified_at: string | null };
type Request = { id: string; reference_code: string; decision: string; reason_code: string; road_distance_meters: number | null; created_at: string; request_payload: Record<string, unknown>; pricing_snapshot: Record<string, unknown> | null };
type Order = { id: string; order_reference: string; pickup_address: string; delivery_address: string; pickup_zone_id: string | null; service_level: string; scheduled_at: string | null; created_at: string };

const territoryOptions = [
  ["A", "Northeast"], ["B", "North / Central"], ["C", "City centre"],
  ["D", "South"], ["E", "West"], ["F", "Outskirts"],
] as const;

function record(value: unknown) { return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {}; }
function text(value: unknown) { return typeof value === "string" && value.trim() ? value.trim() : null; }
function amount(value: unknown) { return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : 0; }
function phoneHref(value: unknown) { const normalized = text(value)?.replace(/[^+\d]/g, "") ?? ""; return normalized.replace(/\D/g, "").length >= 7 ? `tel:${normalized}` : null; }
function whatsappHref(value: unknown) { const normalized = text(value)?.replace(/\D/g, "") ?? ""; return normalized.length >= 7 ? `https://wa.me/${normalized.replace(/^0/, "234")}` : null; }
function formatMoney(amountMinor: number) { return new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 }).format(amountMinor / 100); }

export function DispatchConsole({ vehicles, riders, missingRiderNames, requests, orders, readiness, canOverrideBelowFloor = false }: { vehicles: Vehicle[]; riders: Rider[]; missingRiderNames: number; requests: Request[]; orders: Order[]; readiness: DispatchReadiness; canOverrideBelowFloor?: boolean }) {
  const router = useRouter();
  const addBikeForm = useRef<HTMLFormElement>(null);
  const [feedback, setFeedback] = useState<{ text: string; ok: boolean } | null>(null);
  const [pending, setPending] = useState(false);
  const [decision, setDecision] = useState<{ request: Request; status: "approved" | "rejected" } | null>(null);
  const [fleetSearch, setFleetSearch] = useState("");
  const [fleetStatus, setFleetStatus] = useState("all");
  const [fleetSafety, setFleetSafety] = useState("all");
  const [fleetYear, setFleetYear] = useState("all");
  const fleetYears = useMemo(() => [...new Set(vehicles.map((vehicle) => vehicle.model_year).filter((year): year is number => Boolean(year)))].sort((a, b) => b - a), [vehicles]);
  const filteredVehicles = useMemo(() => {
    const search = fleetSearch.trim().toLowerCase();
    return vehicles.filter((vehicle) => {
      const searchable = [vehicle.code, vehicle.registration_number, vehicle.manufacturer, vehicle.model, vehicle.model_year].filter(Boolean).join(" ").toLowerCase();
      return (!search || searchable.includes(search)) && (fleetStatus === "all" || vehicle.operational_status === fleetStatus) && (fleetSafety === "all" || vehicle.safety_status === fleetSafety) && (fleetYear === "all" || String(vehicle.model_year) === fleetYear);
    });
  }, [fleetSafety, fleetSearch, fleetStatus, fleetYear, vehicles]);
  const prioritizedOrders = useMemo(() => [...orders].sort((left, right) => compareDispatchPriority(left, right)), [orders]);

  async function createVehicle(form: FormData) {
    setPending(true);
    setFeedback(null);
    try {
      const modelYear = String(form.get("modelYear") ?? "").trim();
      const response = await fetch("/api/admin/dispatch/fleet", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ registrationNumber: form.get("registrationNumber"), internalCode: String(form.get("internalCode") ?? "").trim() || undefined, manufacturer: form.get("manufacturer"), model: form.get("model"), modelYear: modelYear ? Number(modelYear) : null, homeTerritoryCodes: form.getAll("homeTerritoryCodes"), reason: form.get("reason") }) });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) return setFeedback({ text: body.error ?? "The bike could not be registered.", ok: false });
      addBikeForm.current?.reset();
      setFeedback({ text: `${body.vehicle.registrationNumber || body.vehicle.code} was added offline. Assign a rider, clear the safety review and verify carrying capacity before making it available.`, ok: true });
      router.refresh();
    } catch {
      setFeedback({ text: "We could not reach dispatch. Check your connection and try again.", ok: false });
    } finally {
      setPending(false);
    }
  }

  async function decide(id: string, status: "approved" | "rejected", reason: string, pricing?: { priceMode: "calculated" | "custom"; approvedAmountMinor?: number }) {
    setPending(true);
    setFeedback(null);
    try {
      const response = await fetch(`/api/admin/dispatch/requests/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status, reason, ...pricing }) });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) return setFeedback({ text: body.error ?? "The availability request could not be updated.", ok: false });
      setDecision(null);
      const notification = body.notificationQueued ? " A continuation email was queued for the customer." : " No email was sent because no valid notification email was supplied.";
      setFeedback({ text: `Request ${status}. The customer can now ${status === "approved" ? "continue from the secure link or open page" : "see the recorded rejection"}; no order, rider assignment or charge was created by this action.${notification}`, ok: true });
      router.refresh();
    } catch {
      setFeedback({ text: "We could not reach dispatch. Check your connection and try again.", ok: false });
    } finally {
      setPending(false);
    }
  }

  async function updateVehicle(vehicle: Vehicle, form: FormData) {
    setPending(true);
    setFeedback(null);
    try {
      const response = await fetch(`/api/admin/dispatch/fleet/${vehicle.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ registrationNumber: form.get("registrationNumber"), registrationVerified: form.get("registrationVerified") === "on", registrationVerificationMethod: String(form.get("registrationVerificationMethod") ?? "").trim() || null, registrationVerificationReference: String(form.get("registrationVerificationReference") ?? "").trim() || null, manufacturer: String(form.get("manufacturer") ?? "").trim() || null, model: String(form.get("model") ?? "").trim() || null, modelYear: form.get("modelYear") ? Number(form.get("modelYear")) : null, assignedRiderId: form.get("riderId") || null, operationalStatus: form.get("status"), safetyStatus: form.get("safetyStatus"), maxActiveAssignments: Number(form.get("maxActiveAssignments")), maxPayloadWeightGrams: form.get("maxPayloadWeightGrams") ? Number(form.get("maxPayloadWeightGrams")) : null, cargoLengthMm: form.get("cargoLengthMm") ? Number(form.get("cargoLengthMm")) : null, cargoWidthMm: form.get("cargoWidthMm") ? Number(form.get("cargoWidthMm")) : null, cargoHeightMm: form.get("cargoHeightMm") ? Number(form.get("cargoHeightMm")) : null, capacityVerified: form.get("capacityVerified") === "on", reason: form.get("reason") }) });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        const activeOrders = (body.activeAssignments ?? []).map((assignment: { orderReference: string }) => assignment.orderReference).join(", ");
        const activeRuns = (body.activeRuns ?? []).map((run: { reference: string }) => run.reference).join(", ");
        const details = [activeOrders && `Order: ${activeOrders}`, activeRuns && `Run: ${activeRuns}`].filter(Boolean).join(" · ");
        return setFeedback({ text: [body.error ?? "The bike configuration could not be updated.", details].filter(Boolean).join(" "), ok: false });
      }
      setFeedback({ text: "Bike configuration updated and recorded.", ok: true });
      router.refresh();
    } catch {
      setFeedback({ text: "We could not reach dispatch. Check your connection and try again.", ok: false });
    } finally {
      setPending(false);
    }
  }

  async function assign(order: Order, form: FormData) {
    setPending(true);
    setFeedback(null);
    try {
      const response = await fetch("/api/admin/dispatch/assign", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orderId: order.id, vehicleId: form.get("vehicleId"), riderId: form.get("riderId"), overrideReason: form.get("overrideReason") || undefined }) });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) return setFeedback({ text: body.error ?? "The assignment could not be completed.", ok: false });
      setFeedback({ text: `Assignment recorded with score ${body.score}.`, ok: true });
      router.refresh();
    } catch {
      setFeedback({ text: "We could not reach dispatch. Check your connection and try again.", ok: false });
    } finally {
      setPending(false);
    }
  }

  return <div className="grid gap-8">
    <section aria-labelledby="dispatch-readiness-heading" className={`rounded-3xl border p-4 shadow-sm sm:p-6 ${readiness.automaticCapacityAvailable ? "border-emerald-200 bg-emerald-50" : "border-amber-300 bg-amber-50"}`}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-wide text-orange">Booking capacity</p>
          <h2 id="dispatch-readiness-heading" className="mt-1 text-xl font-extrabold text-navy">{readiness.automaticCapacityAvailable ? "Automatic capacity is available" : "Automatic capacity is not ready"}</h2>
        </div>
        <span className={`w-fit rounded-full px-3 py-1 text-xs font-extrabold ${readiness.automaticCapacityAvailable ? "bg-emerald-700 text-white" : "bg-amber-900 text-white"}`}>{readiness.automaticCapacityAvailable ? "Ready" : "Action needed"}</span>
      </div>
      <p className="mt-3 max-w-3xl text-sm leading-6 text-slate">{readiness.automaticCapacityAvailable ? "Customers can pass the fleet-capacity check while an available motorcycle still has room. Coverage, hours, parcel, payment and profitability checks continue to apply." : "Customers cannot receive an automatic booking while no safety-cleared motorcycle and active rider have a free parcel slot. Requests may be held for review or shown as unavailable; no delivery obligation is created without capacity."}</p>
      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <article className="rounded-2xl bg-white p-3"><p className="text-xs font-bold text-slate">Ready motorcycles</p><p className="mt-1 text-2xl font-extrabold text-navy">{readiness.readyMotorcycles}<span className="text-sm text-slate"> / {readiness.totalMotorcycles}</span></p></article>
        <article className="rounded-2xl bg-white p-3"><p className="text-xs font-bold text-slate">Named active riders</p><p className="mt-1 text-2xl font-extrabold text-navy">{readiness.activeNamedRiders}</p></article>
        <article className="rounded-2xl bg-white p-3"><p className="text-xs font-bold text-slate">Free parcel slots</p><p className="mt-1 text-2xl font-extrabold text-navy">{readiness.availableParcelSlots}</p></article>
        <article className="rounded-2xl bg-white p-3"><p className="text-xs font-bold text-slate">Rider parcel limit</p><p className="mt-1 text-2xl font-extrabold text-navy">{readiness.riderParcelLimit || "Not set"}</p></article>
      </div>
      <div className="mt-5 grid gap-2 text-sm leading-6 text-navy">
        <p className="flex gap-2"><span aria-hidden="true">{readiness.readyMotorcycles > 0 ? "✓" : "○"}</span><span><strong>Motorcycle:</strong> measured capacity, safety clearance, active named rider and available/assigned status. Plate, make, model and year are optional company records.</span></p>
        <p className="flex gap-2"><span aria-hidden="true">○</span><span><strong>Optional route timing:</strong> {readiness.scheduleBuffersConfigured ? "pickup handover and end-of-day allowances are recorded." : "no extra handover or end-of-day allowance is configured; actual route duration and operating hours still apply."}</span></p>
        <p className="flex gap-2"><span aria-hidden="true">○</span><span><strong>Optional rider guidance:</strong> {readiness.riderRestRulesConfigured ? "riding and break guidance is recorded." : "riders may take an appropriate break during active work; this does not block booking capacity."}</span></p>
      </div>
      <div className="mt-5 grid gap-2 sm:flex sm:flex-wrap"><a href="#fleet-registry" className="inline-flex min-h-11 items-center justify-center rounded-xl bg-navy px-4 py-2 text-sm font-bold text-white">Review motorcycles</a><a href="/admin/team" className="inline-flex min-h-11 items-center justify-center rounded-xl border border-navy/20 bg-white px-4 py-2 text-sm font-bold text-navy">Manage riders</a><a href="/admin/coverage" className="inline-flex min-h-11 items-center justify-center rounded-xl border border-navy/20 bg-white px-4 py-2 text-sm font-bold text-navy">Set operating rules</a></div>
    </section>
    <section id="fleet-registry" className="grid scroll-mt-24 gap-4">
      <div>
        <h2 className="text-xl font-extrabold text-navy">Fleet registry</h2>
        <p className="mt-2 text-sm leading-6 text-slate">Every new bike starts offline. Plate, make, model, year and registration notes are optional company records; rider assignment, safety clearance and measured carrying capacity control dispatch readiness.</p>
      </div>
      <details className="rounded-3xl bg-white p-4 shadow-sm sm:p-6">
        <summary className="flex min-h-12 cursor-pointer items-center font-extrabold text-navy">Add a motorcycle</summary>
        <form ref={addBikeForm} action={createVehicle} className="mt-4 grid min-w-0 gap-4 sm:grid-cols-2">
          <label className="grid min-w-0 gap-2 text-sm font-bold text-navy">Plate / registration number <span className="font-normal text-slate">(optional)</span><input name="registrationNumber" autoCapitalize="characters" autoComplete="off" placeholder="e.g. ABC 123 XY" className="min-h-12 min-w-0 rounded-xl border p-3 font-normal uppercase" /></label>
          <label className="grid min-w-0 gap-2 text-sm font-bold text-navy">Internal bike name <span className="font-normal text-slate">(optional)</span><input name="internalCode" autoCapitalize="characters" autoComplete="off" placeholder="e.g. BIKE-03" className="min-h-12 min-w-0 rounded-xl border p-3 font-normal uppercase" /></label>
          <label className="grid min-w-0 gap-2 text-sm font-bold text-navy">Manufacturer <span className="font-normal text-slate">(optional)</span><input name="manufacturer" placeholder="e.g. Honda" className="min-h-12 min-w-0 rounded-xl border p-3 font-normal" /></label>
          <label className="grid min-w-0 gap-2 text-sm font-bold text-navy">Model <span className="font-normal text-slate">(optional)</span><input name="model" placeholder="e.g. Ace 125" className="min-h-12 min-w-0 rounded-xl border p-3 font-normal" /></label>
          <label className="grid min-w-0 gap-2 text-sm font-bold text-navy">Model year <span className="font-normal text-slate">(optional)</span><input name="modelYear" type="number" inputMode="numeric" min={1980} max={2100} className="min-h-12 min-w-0 rounded-xl border p-3 font-normal" /></label>
          <fieldset className="grid min-w-0 gap-2 sm:col-span-2">
            <legend className="text-sm font-bold text-navy">Preferred territories <span className="font-normal text-slate">(optional)</span></legend>
            <div className="grid gap-2 sm:grid-cols-2">{territoryOptions.map(([code, label]) => <label key={code} className="flex min-h-12 items-center gap-3 rounded-xl border p-3 text-sm text-navy"><input type="checkbox" name="homeTerritoryCodes" value={code} className="size-5 shrink-0" />Zone {code} · {label}</label>)}</div>
          </fieldset>
          <label className="grid min-w-0 gap-2 text-sm font-bold text-navy sm:col-span-2">Why is this bike being registered?<input required minLength={8} name="reason" placeholder="New company motorcycle received and documents checked" className="min-h-12 min-w-0 rounded-xl border p-3 font-normal" /></label>
          <Button disabled={pending} type="submit" className="w-full sm:col-span-2">{pending ? "Registering motorcycle…" : "Register motorcycle offline"}</Button>
        </form>
      </details>
      {missingRiderNames > 0 ? <p role="alert" className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm leading-6 text-amber-950">{missingRiderNames} active rider {missingRiderNames === 1 ? "account is" : "accounts are"} hidden because a rider name has not been recorded. Add the name in Team Management before assigning a bike.</p> : null}
      <details className="group rounded-3xl bg-white p-4 shadow-sm sm:p-5" open><summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 font-extrabold text-navy"><span>Search and filter motorcycles</span><span aria-hidden="true" className="text-orange transition group-open:rotate-45">+</span></summary><div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><label className="grid gap-2 text-sm font-bold text-navy sm:col-span-2 lg:col-span-1">Plate, make or model<input value={fleetSearch} onChange={(event) => setFleetSearch(event.target.value)} type="search" placeholder="Search fleet" className="min-h-12 rounded-xl border p-3 font-normal" /></label><label className="grid gap-2 text-sm font-bold text-navy">Operating status<select value={fleetStatus} onChange={(event) => setFleetStatus(event.target.value)} className="min-h-12 rounded-xl border p-3 font-normal"><option value="all">All statuses</option><option value="offline">Offline</option><option value="available">Available</option><option value="maintenance">Maintenance</option><option value="suspended">Suspended</option></select></label><label className="grid gap-2 text-sm font-bold text-navy">Safety review<select value={fleetSafety} onChange={(event) => setFleetSafety(event.target.value)} className="min-h-12 rounded-xl border p-3 font-normal"><option value="all">All safety states</option><option value="cleared">Cleared</option><option value="review_required">Review required</option><option value="blocked">Blocked</option></select></label><label className="grid gap-2 text-sm font-bold text-navy">Model year<select value={fleetYear} onChange={(event) => setFleetYear(event.target.value)} className="min-h-12 rounded-xl border p-3 font-normal"><option value="all">All years</option>{fleetYears.map((year) => <option key={year} value={year}>{year}</option>)}</select></label></div><div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-slate"><p>{filteredVehicles.length} of {vehicles.length} motorcycles shown</p><a href="/admin/team" className="inline-flex min-h-11 items-center font-bold text-orange">Invite or manage riders</a></div></details>
      <div className="grid gap-4 lg:grid-cols-2">{filteredVehicles.map((vehicle) => {
        const assignedRider = riders.find((rider) => rider.id === vehicle.assigned_rider_id);
        return <details key={vehicle.id} className="min-w-0 rounded-3xl bg-white p-4 shadow-sm sm:p-6">
          <summary className="min-h-12 cursor-pointer list-none rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-orange"><div className="flex min-w-0 items-start justify-between gap-3"><div className="min-w-0"><p className="text-xl font-extrabold text-navy">{vehicle.code}</p><p className="mt-1 break-words text-sm font-bold text-orange">{vehicle.registration_number || "Plate not recorded (optional)"}</p></div><span className="shrink-0 rounded-full bg-cloud px-3 py-1 text-xs font-bold capitalize text-navy">{vehicle.operational_status}</span></div><p className="mt-3 break-words text-sm leading-6 text-slate">{[vehicle.manufacturer, vehicle.model, vehicle.model_year].filter(Boolean).join(" · ") || "Optional bike details not recorded"}</p><p className="mt-1 text-sm text-slate">Rider: <strong className="text-navy">{assignedRider?.full_name || "Not assigned"}</strong> · Safety: <strong className="capitalize text-navy">{vehicle.safety_status.replaceAll("_", " ")}</strong> · Capacity: <strong className="text-navy">{vehicle.capacity_verified_at ? "Verified" : "Review needed"}</strong></p><p className="mt-3 text-sm font-bold text-orange">Review and edit</p></summary>
        <form action={(form) => updateVehicle(vehicle, form)} className="mt-5 grid min-w-0 gap-4 border-t border-navy/10 pt-5">
          <div className="grid gap-3 sm:grid-cols-2"><label className="grid min-w-0 gap-2 text-sm font-bold text-navy">Plate / registration number <span className="font-normal text-slate">(optional)</span><input name="registrationNumber" autoCapitalize="characters" autoComplete="off" defaultValue={vehicle.registration_number ?? ""} className="min-h-12 min-w-0 rounded-xl border p-3 font-normal uppercase" /></label><label className="grid min-w-0 gap-2 text-sm font-bold text-navy">Assigned rider<select name="riderId" defaultValue={vehicle.assigned_rider_id ?? ""} className="min-h-12 min-w-0 rounded-xl border p-3 font-normal"><option value="">Not assigned</option>{riders.map((rider) => <option key={rider.id} value={rider.id}>{rider.full_name}</option>)}</select></label></div>
          <div className="grid gap-3 sm:grid-cols-3"><label className="grid min-w-0 gap-2 text-sm font-bold text-navy">Manufacturer<input name="manufacturer" defaultValue={vehicle.manufacturer ?? ""} className="min-h-12 min-w-0 rounded-xl border p-3 font-normal" /></label><label className="grid min-w-0 gap-2 text-sm font-bold text-navy">Model<input name="model" defaultValue={vehicle.model ?? ""} className="min-h-12 min-w-0 rounded-xl border p-3 font-normal" /></label><label className="grid min-w-0 gap-2 text-sm font-bold text-navy">Model year<input name="modelYear" type="number" inputMode="numeric" min={1980} max={2100} defaultValue={vehicle.model_year ?? ""} className="min-h-12 min-w-0 rounded-xl border p-3 font-normal" /></label></div>
          <details className="rounded-2xl border border-navy/10 p-4"><summary className="min-h-11 cursor-pointer font-extrabold text-navy">Optional registration notes</summary><div className="mt-3 grid gap-3"><label className="flex min-h-12 items-start gap-3 rounded-xl border p-3 text-sm font-bold leading-6 text-navy"><input name="registrationVerified" type="checkbox" defaultChecked={Boolean(vehicle.registration_verified_at)} className="mt-1 size-5 shrink-0"/>Record that the company has checked this motorcycle</label><div className="grid gap-3 sm:grid-cols-2"><label className="grid gap-2 text-sm font-bold text-navy">How was it checked? <span className="font-normal text-slate">(optional)</span><input name="registrationVerificationMethod" defaultValue={vehicle.registration_verification_method ?? ""} placeholder="Company-owned fleet review" className="min-h-12 min-w-0 rounded-xl border p-3 font-normal" /></label><label className="grid gap-2 text-sm font-bold text-navy">Internal reference <span className="font-normal text-slate">(optional)</span><input name="registrationVerificationReference" defaultValue={vehicle.registration_verification_reference ?? ""} placeholder="Optional internal reference" className="min-h-12 min-w-0 rounded-xl border p-3 font-normal" /></label></div></div></details>
          <div className="grid gap-3 sm:grid-cols-2"><label className="grid min-w-0 gap-2 text-sm font-bold text-navy">Operating status<select name="status" defaultValue={vehicle.operational_status} className="min-h-12 min-w-0 rounded-xl border p-3 font-normal"><option value="offline">Offline</option><option value="available">Available for dispatch</option><option value="assigned">Assigned / carrying parcels</option><option value="maintenance">In maintenance</option><option value="suspended">Suspended</option></select></label><label className="grid min-w-0 gap-2 text-sm font-bold text-navy">Safety review<select name="safetyStatus" defaultValue={vehicle.safety_status} className="min-h-12 min-w-0 rounded-xl border p-3 font-normal"><option value="cleared">Cleared</option><option value="review_required">Review required</option><option value="blocked">Blocked</option></select></label></div>
          <div className="grid gap-3 sm:grid-cols-2"><label className="grid min-w-0 gap-2 text-sm font-bold text-navy">Maximum parcels<input required name="maxActiveAssignments" type="number" inputMode="numeric" min={1} max={10} defaultValue={vehicle.max_active_assignments} className="min-h-12 min-w-0 rounded-xl border p-3 font-normal"/></label><label className="grid min-w-0 gap-2 text-sm font-bold text-navy">Maximum payload (grams)<input name="maxPayloadWeightGrams" type="number" inputMode="numeric" min={1} defaultValue={vehicle.max_payload_weight_grams ?? ""} className="min-h-12 min-w-0 rounded-xl border p-3 font-normal"/></label></div>
          <fieldset className="grid gap-3 sm:grid-cols-3"><legend className="mb-2 text-sm font-bold text-navy sm:col-span-3">Measured cargo space in millimetres</legend><label className="grid min-w-0 gap-2 text-sm font-semibold text-navy">Length<input name="cargoLengthMm" type="number" inputMode="numeric" min={1} defaultValue={vehicle.cargo_length_mm ?? ""} className="min-h-12 min-w-0 rounded-xl border p-3 font-normal"/></label><label className="grid min-w-0 gap-2 text-sm font-semibold text-navy">Width<input name="cargoWidthMm" type="number" inputMode="numeric" min={1} defaultValue={vehicle.cargo_width_mm ?? ""} className="min-h-12 min-w-0 rounded-xl border p-3 font-normal"/></label><label className="grid min-w-0 gap-2 text-sm font-semibold text-navy">Height<input name="cargoHeightMm" type="number" inputMode="numeric" min={1} defaultValue={vehicle.cargo_height_mm ?? ""} className="min-h-12 min-w-0 rounded-xl border p-3 font-normal"/></label></fieldset>
          <label className="flex min-h-12 items-start gap-3 rounded-xl border p-3 text-sm font-bold leading-6 text-navy"><input name="capacityVerified" type="checkbox" defaultChecked={Boolean(vehicle.capacity_verified_at)} className="mt-1 size-5 shrink-0"/>I physically measured and verified this capacity</label>
          <p className="rounded-2xl bg-cloud p-4 text-sm leading-6 text-slate">A bike can become available after an active rider is assigned, safety is cleared, and payload and cargo measurements are verified. Plate and descriptive details are optional. “Assigned” is managed automatically while the bike has parcels; it may continue receiving work until the verified parcel limit is reached.</p>
          <label className="grid gap-2 text-sm font-bold text-navy">Reason and verification evidence<input required minLength={8} name="reason" placeholder="What changed, who checked it, and why" className="min-h-12 min-w-0 rounded-xl border p-3 font-normal"/></label>
          <Button disabled={pending} type="submit">{pending ? "Saving bike record…" : "Save bike record"}</Button>
        </form></details>;
      })}</div>
      {!vehicles.length ? <p className="rounded-3xl bg-white p-6 text-slate">No motorcycles are registered yet. Add the first bike above; it will remain offline until reviewed.</p> : filteredVehicles.length === 0 ? <p className="rounded-3xl bg-white p-6 text-slate">No motorcycles match these filters.</p> : null}
    </section>
    <section><h2 className="text-xl font-extrabold text-navy">Manual availability requests</h2><p className="mt-2 max-w-3xl text-sm leading-6 text-slate">Review the customer, parcel, route and pricing snapshot before approving. Customer contact details are restricted to authorized dispatch staff.</p><div className="mt-4 grid gap-4">{requests.length ? requests.map((request) => {
      const payload = request.request_payload;
      const pricing = record(request.pricing_snapshot);
      const internal = record(pricing.internal);
      const calculatedAmountMinor = amount(pricing.customerTotalKobo);
      const minimumProfitableAmountMinor = amount(internal.minimumProfitableCustomerTotalKobo) || null;
      const senderPhone = phoneHref(payload.senderPhone);
      const recipientPhone = phoneHref(payload.recipientPhone);
      const notificationEmail = text(payload.notificationEmail);
      const scheduledAt = text(payload.scheduledAt);
      return <article key={request.id} className="min-w-0 rounded-3xl bg-white p-4 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wide text-orange">{request.reference_code}</p><p className="mt-2 break-words font-extrabold text-navy">{String(payload.pickupAddress ?? "Pickup")} → {String(payload.deliveryAddress ?? "Destination")}</p></div><span className="rounded-full bg-orange/10 px-3 py-1 text-xs font-bold capitalize text-orange">{String(payload.serviceLevel ?? "standard")}</span></div>
        <p className="mt-3 text-sm leading-6 text-slate">{request.decision.replaceAll("_", " ")} · {request.reason_code.replaceAll("_", " ")} · {request.road_distance_meters ? `${(request.road_distance_meters / 1000).toFixed(1)} km` : "Distance unavailable"}</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl bg-cloud p-4"><p className="text-xs font-extrabold uppercase tracking-wide text-slate">Sender</p><p className="mt-2 break-words font-bold text-navy">{text(payload.senderName) ?? "Name unavailable"}</p><div className="mt-2 flex flex-wrap gap-3">{senderPhone ? <a className="inline-flex min-h-11 items-center font-bold text-orange" href={senderPhone}>Call sender</a> : null}{whatsappHref(payload.senderPhone) ? <a className="inline-flex min-h-11 items-center font-bold text-orange" href={whatsappHref(payload.senderPhone)!} target="_blank" rel="noopener noreferrer">WhatsApp</a> : null}</div></div>
          <div className="rounded-2xl bg-cloud p-4"><p className="text-xs font-extrabold uppercase tracking-wide text-slate">Receiver</p><p className="mt-2 break-words font-bold text-navy">{text(payload.recipientName) ?? "Name unavailable"}</p><div className="mt-2 flex flex-wrap gap-3">{recipientPhone ? <a className="inline-flex min-h-11 items-center font-bold text-orange" href={recipientPhone}>Call receiver</a> : null}{whatsappHref(payload.recipientPhone) ? <a className="inline-flex min-h-11 items-center font-bold text-orange" href={whatsappHref(payload.recipientPhone)!} target="_blank" rel="noopener noreferrer">WhatsApp</a> : null}</div></div>
        </div>
        {notificationEmail ? <a className="mt-3 inline-flex min-h-11 max-w-full items-center break-all font-bold text-orange" href={`mailto:${notificationEmail}`}>Email {notificationEmail}</a> : null}
        <dl className="mt-4 grid gap-3 rounded-2xl border border-navy/10 p-4 text-sm sm:grid-cols-2"><div><dt className="font-bold text-slate">Parcel</dt><dd className="mt-1 capitalize text-navy">{String(payload.packageCategory ?? "parcel")} · {String(payload.packageSize ?? "unknown")}{payload.oversized === true ? " · oversized" : ""}</dd></div><div><dt className="font-bold text-slate">Requested timing</dt><dd className="mt-1 text-navy">{scheduledAt ? new Date(scheduledAt).toLocaleString("en-NG", { timeZone: "Africa/Lagos" }) : "ASAP / no scheduled time"}</dd></div><div className="sm:col-span-2"><dt className="font-bold text-slate">Parcel notes</dt><dd className="mt-1 whitespace-pre-wrap text-navy">{text(payload.packageDescription) ?? "No additional parcel notes supplied."}</dd></div><div><dt className="font-bold text-slate">Calculated price</dt><dd className="mt-1 font-extrabold text-navy">{formatMoney(calculatedAmountMinor)}</dd></div><div><dt className="font-bold text-slate">Profitability floor</dt><dd className="mt-1 font-extrabold text-navy">{minimumProfitableAmountMinor ? formatMoney(minimumProfitableAmountMinor) : "Unavailable"}</dd></div></dl>
        <div className="mt-4 grid gap-2 sm:flex"><Button disabled={pending || calculatedAmountMinor <= 0} variant="outline" onClick={() => setDecision({ request, status: "approved" })}>Review and approve price</Button><Button disabled={pending} variant="ghost" onClick={() => setDecision({ request, status: "rejected" })}>Reject</Button></div>
      </article>;
    }) : <p className="rounded-3xl bg-white p-6 text-slate">No pending requests.</p>}</div></section>
    <section><h2 className="text-xl font-extrabold text-navy">Orders awaiting assignment</h2><p className="mt-2 text-sm leading-6 text-slate">The automatic queue selects due scheduled work, aged work, Express, standard, then future scheduled work. Manual assignment must preserve all capacity, safety and payment gates.</p><div className="mt-4 grid gap-3">{prioritizedOrders.length ? prioritizedOrders.map((order) => { const priority = getDispatchPriority(order); const scheduled = formatScheduledPickup(order.scheduled_at); return <form key={order.id} action={(form) => assign(order, form)} className="grid min-w-0 gap-3 rounded-3xl bg-white p-5 shadow-sm"><div className="flex flex-wrap items-center justify-between gap-2"><p className="font-extrabold text-navy">{order.order_reference}</p><span className={`rounded-full px-3 py-1 text-xs font-extrabold ${priority.urgent ? "bg-orange text-white" : "bg-cloud text-navy"}`}>{priority.label}</span></div>{scheduled ? <p className="text-sm font-bold text-navy">Scheduled pickup: {scheduled} WAT</p> : null}<p className="break-words text-sm leading-6 text-slate">{order.pickup_address} → {order.delivery_address}</p><div className="grid min-w-0 gap-3 sm:grid-cols-2"><label className="grid min-w-0 gap-2 text-sm font-bold text-navy">Bike<select required name="vehicleId" className="min-h-12 min-w-0 rounded-xl border p-3 font-normal"><option value="">Choose a safety-cleared bike with capacity</option>{vehicles.map((vehicle) => { const ready = Boolean(vehicle.capacity_verified_at) && ["available", "assigned"].includes(vehicle.operational_status) && vehicle.safety_status === "cleared" && Boolean(vehicle.assigned_rider_id); return <option key={vehicle.id} value={vehicle.id} disabled={!ready}>{vehicle.registration_number || vehicle.code} · {vehicle.capacity_verified_at ? vehicle.operational_status : "capacity check needed"} · limit {vehicle.max_active_assignments}</option>; })}</select></label><label className="grid min-w-0 gap-2 text-sm font-bold text-navy">Rider<select required name="riderId" className="min-h-12 min-w-0 rounded-xl border p-3 font-normal"><option value="">Choose an active rider</option>{riders.map((rider) => <option key={rider.id} value={rider.id}>{rider.full_name}</option>)}</select></label></div><label className="grid min-w-0 gap-2 text-sm font-bold text-navy">Override reason (only if needed)<input name="overrideReason" placeholder="Explain why dispatch should use a different rider" className="min-h-12 min-w-0 rounded-xl border p-3 font-normal"/></label><Button className="w-full sm:w-auto" disabled={pending || !vehicles.some((vehicle) => Boolean(vehicle.capacity_verified_at) && ["available", "assigned"].includes(vehicle.operational_status) && vehicle.safety_status === "cleared" && vehicle.assigned_rider_id)} type="submit">Check remaining capacity and assign</Button></form>; }) : <p className="rounded-3xl bg-white p-6 text-slate">No orders are awaiting assignment.</p>}</div></section>
    <ActionFeedback feedback={feedback} pending={pending} pendingText="Updating dispatch…" onDismiss={() => setFeedback(null)} />
    <AvailabilityApprovalDialog
      key={decision?.status === "approved" ? decision.request.id : "closed"}
      request={decision?.status === "approved" ? { id: decision.request.id, reference_code: decision.request.reference_code, calculatedAmountMinor: amount(record(decision.request.pricing_snapshot).customerTotalKobo), minimumProfitableAmountMinor: amount(record(record(decision.request.pricing_snapshot).internal).minimumProfitableCustomerTotalKobo) || null } : null}
      canOverrideBelowFloor={canOverrideBelowFloor}
      pending={pending}
      onCancel={() => setDecision(null)}
      onConfirm={(input) => decision ? decide(decision.request.id, "approved", input.reason, { priceMode: input.priceMode, approvedAmountMinor: input.approvedAmountMinor }) : undefined}
    />
    <ReasonDialog
      open={decision?.status === "rejected"}
      title="Reject this route request?"
      description="Record why this request cannot proceed so the decision remains auditable."
      confirmLabel="Reject request"
      pending={pending}
      onCancel={() => setDecision(null)}
      onConfirm={(reason) => decision ? decide(decision.request.id, "rejected", reason) : undefined}
    />
  </div>;
}
