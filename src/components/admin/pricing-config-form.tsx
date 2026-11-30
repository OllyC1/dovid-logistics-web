"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import type { FinancialConfig, PaymentRail } from "@/features/pricing/types";

const fields: Array<{ key: keyof FinancialConfig; label: string; scale?: number }> = [
  { key: "fuelPricePerLitreKobo", label: "Fuel price per litre (NGN)", scale: 100 },
  { key: "motorcycleFuelEfficiencyKmPerLitre", label: "Fuel efficiency (km/litre)" },
  { key: "riderBaseSalaryMonthlyKobo", label: "Rider base salary monthly (NGN)", scale: 100 },
  { key: "riderMaximumBonusMonthlyKobo", label: "Maximum rider bonus monthly (NGN)", scale: 100 },
  { key: "maintenanceReservePerKmKobo", label: "Maintenance reserve per km (NGN)", scale: 100 },
  { key: "depreciationReservePerKmKobo", label: "Depreciation reserve per km (NGN)", scale: 100 },
  { key: "overheadPerBikeMonthlyKobo", label: "Monthly overhead per bike (NGN)", scale: 100 },
  { key: "targetDeliveriesPerBikePerDay", label: "Target deliveries per bike/day" },
  { key: "targetOperatingMarginBps", label: "Target margin (basis points)" },
  { key: "competitorDiscountTargetBps", label: "Competitor discount target (basis points)" },
  { key: "minimumCustomerFareKobo", label: "Minimum customer fare (NGN)", scale: 100 },
  { key: "roundingIncrementKobo", label: "Rounding increment (NGN)", scale: 100 },
];

const paymentRails: Array<{ key: PaymentRail; label: string }> = [
  { key: "online", label: "Online checkout" },
  { key: "bank_transfer", label: "Bank transfer checkout" },
];

function numberFrom(form: FormData, name: string, scale = 1) {
  return Math.round(Number(form.get(name)) * scale);
}

export function PricingConfigForm({ configurationId, config }: { configurationId: string; config: FinancialConfig }) {
  const [state, setState] = useState({ pending: false, message: "", ok: false });

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState({ pending: true, message: "", ok: false });
    const form = new FormData(event.currentTarget);
    const assumptions: FinancialConfig = {
      ...config,
      paymentPercentageFeeBps: { ...config.paymentPercentageFeeBps },
      paymentFixedFeeKobo: { ...config.paymentFixedFeeKobo },
      paymentFixedFeeWaiverBelowKobo: { online: 0, bank_transfer: 0, ...config.paymentFixedFeeWaiverBelowKobo },
      paymentFeeCapKobo: { online: 0, bank_transfer: 0, ...config.paymentFeeCapKobo },
    };
    for (const field of fields) {
      (assumptions as unknown as Record<string, unknown>)[field.key] = numberFrom(form, String(field.key), field.scale);
    }
    for (const rail of paymentRails) {
      assumptions.paymentPercentageFeeBps[rail.key] = numberFrom(form, `${rail.key}PercentageBps`);
      assumptions.paymentFixedFeeKobo[rail.key] = numberFrom(form, `${rail.key}FixedFeeNaira`, 100);
      assumptions.paymentFixedFeeWaiverBelowKobo![rail.key] = numberFrom(form, `${rail.key}WaiverBelowNaira`, 100);
      assumptions.paymentFeeCapKobo![rail.key] = numberFrom(form, `${rail.key}FeeCapNaira`, 100);
    }
    const response = await fetch("/api/admin/pricing/config", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ configurationId, assumptions, changeReason: form.get("changeReason") }),
    });
    const body = await response.json();
    setState({ pending: false, message: response.ok ? `Draft version ${body.version} created.` : body.error, ok: response.ok });
  }

  return <form onSubmit={submit} className="grid gap-5">
    <div className="grid gap-4 md:grid-cols-2">
      {fields.map((field) => <Field key={String(field.key)} name={String(field.key)} label={field.label} type="number" min={0} step={field.scale ? "0.01" : "1"} defaultValue={Number(config[field.key]) / (field.scale ?? 1)} required />)}
    </div>

    <details className="group rounded-2xl border border-navy/10 bg-cloud p-4">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 font-extrabold text-navy">
        <span>Payment-provider costs</span>
        <span aria-hidden="true" className="text-2xl text-orange transition group-open:rotate-45">+</span>
      </summary>
      <p className="mt-3 text-sm leading-6 text-slate">Record the reviewed provider pricing before activating this draft. Percentage values use basis points: 150 means 1.5%.</p>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {paymentRails.map((rail) => <fieldset key={rail.key} className="grid min-w-0 gap-4 rounded-2xl bg-white p-4">
          <legend className="px-1 font-extrabold text-navy">{rail.label}</legend>
          <Field name={`${rail.key}PercentageBps`} label="Percentage fee (basis points)" type="number" min="0" step="1" defaultValue={config.paymentPercentageFeeBps[rail.key]} required />
          <Field name={`${rail.key}FixedFeeNaira`} label="Fixed fee (NGN)" type="number" min="0" step="0.01" defaultValue={config.paymentFixedFeeKobo[rail.key] / 100} required />
          <Field name={`${rail.key}WaiverBelowNaira`} label="Waive fixed fee below (NGN)" type="number" min="0" step="0.01" defaultValue={(config.paymentFixedFeeWaiverBelowKobo?.[rail.key] ?? 0) / 100} required />
          <Field name={`${rail.key}FeeCapNaira`} label="Maximum provider fee (NGN)" type="number" min="0" step="0.01" defaultValue={(config.paymentFeeCapKobo?.[rail.key] ?? 0) / 100} required />
        </fieldset>)}
      </div>
    </details>

    <Field name="changeReason" label="Change reason" minLength={5} required />
    {state.message ? <div role="status" className={`rounded-2xl p-4 text-sm ${state.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}><p>{state.message}</p>{state.ok ? <a href="/admin/history" className="mt-3 inline-flex min-h-11 items-center font-bold underline">Review and activate in Pricing history</a> : null}</div> : null}
    <Button type="submit" disabled={state.pending}>{state.pending ? "Saving version…" : "Create draft version"}</Button>
  </form>;
}
