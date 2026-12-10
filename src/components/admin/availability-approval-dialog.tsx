"use client";

import { useId, useMemo, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Button } from "@/components/ui/button";

export type AvailabilityApprovalRequest = {
  id: string;
  reference_code: string;
  calculatedAmountMinor: number;
  minimumProfitableAmountMinor: number | null;
};

function formatNaira(amountMinor: number) {
  return new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 }).format(amountMinor / 100);
}

export function AvailabilityApprovalDialog({
  request,
  canOverrideBelowFloor,
  pending,
  onCancel,
  onConfirm,
}: {
  request: AvailabilityApprovalRequest | null;
  canOverrideBelowFloor: boolean;
  pending: boolean;
  onCancel: () => void;
  onConfirm: (input: { reason: string; priceMode: "calculated" | "custom"; approvedAmountMinor?: number }) => void | Promise<void>;
}) {
  const reasonId = useId();
  const amountId = useId();
  const [priceMode, setPriceMode] = useState<"calculated" | "custom">("calculated");
  const [amountNaira, setAmountNaira] = useState(() => String((request?.calculatedAmountMinor ?? 0) / 100));
  const [reason, setReason] = useState("");

  const approvedAmountMinor = useMemo(() => {
    if (priceMode === "calculated") return request?.calculatedAmountMinor ?? 0;
    const parsed = Number(amountNaira);
    return Number.isFinite(parsed) ? Math.round(parsed * 100) : -1;
  }, [amountNaira, priceMode, request]);
  const belowFloor = Boolean(request?.minimumProfitableAmountMinor && approvedAmountMinor < request.minimumProfitableAmountMinor);
  const validAmount = approvedAmountMinor >= 0 && approvedAmountMinor <= 100_000_000;
  const canSubmit = Boolean(request) && validAmount && reason.trim().length >= 8 && (!belowFloor || canOverrideBelowFloor);

  function close() {
    if (pending) return;
    onCancel();
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!request || !canSubmit) return;
    await onConfirm({ reason: reason.trim(), priceMode, ...(priceMode === "custom" ? { approvedAmountMinor } : {}) });
  }

  return <Dialog.Root open={Boolean(request)} onOpenChange={(open) => { if (!open) close(); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-50 bg-navy/70 backdrop-blur-sm" />
      <Dialog.Content className="fixed inset-x-3 top-1/2 z-50 max-h-[calc(100dvh-1.5rem)] -translate-y-1/2 overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl sm:left-1/2 sm:right-auto sm:w-full sm:max-w-xl sm:-translate-x-1/2 sm:p-7">
        <Dialog.Title className="text-xl font-extrabold text-navy sm:text-2xl">Approve this delivery request</Dialog.Title>
        <Dialog.Description className="mt-2 text-sm leading-6 text-slate">Freeze the customer price for {request?.reference_code}. Approval creates no order, payment or rider assignment; the customer must accept the secure quote first.</Dialog.Description>
        <form className="mt-5 grid gap-5" onSubmit={submit}>
          <fieldset className="grid gap-3">
            <legend className="text-sm font-extrabold text-navy">Approved customer price</legend>
            <label className="flex min-h-14 items-start gap-3 rounded-2xl border border-navy/15 p-4 text-sm leading-6 text-navy">
              <input type="radio" name="approvalPriceMode" value="calculated" checked={priceMode === "calculated"} onChange={() => setPriceMode("calculated")} className="mt-1 size-5 shrink-0" />
              <span><strong>Calculated price</strong><span className="block text-slate">{formatNaira(request?.calculatedAmountMinor ?? 0)} from the verified pricing snapshot.</span></span>
            </label>
            <label className="flex min-h-14 items-start gap-3 rounded-2xl border border-navy/15 p-4 text-sm leading-6 text-navy">
              <input type="radio" name="approvalPriceMode" value="custom" checked={priceMode === "custom"} onChange={() => setPriceMode("custom")} className="mt-1 size-5 shrink-0" />
              <span className="min-w-0 flex-1"><strong>Custom price</strong><span className="block text-slate">Use a request-specific amount without changing the global rate card.</span></span>
            </label>
          </fieldset>
          {priceMode === "custom" ? <label htmlFor={amountId} className="grid gap-2 text-sm font-bold text-navy">Customer price in naira
            <input id={amountId} required type="number" inputMode="decimal" min="0" max="1000000" step="50" value={amountNaira} onChange={(event) => setAmountNaira(event.target.value)} className="min-h-12 rounded-xl border p-3 font-normal" />
          </label> : null}
          {request?.minimumProfitableAmountMinor ? <p className="rounded-2xl bg-cloud p-4 text-sm leading-6 text-slate">Current profitability floor: <strong className="text-navy">{formatNaira(request.minimumProfitableAmountMinor)}</strong>. A lower custom price requires a verified Super Admin session and remains visible in the audit history.</p> : null}
          {belowFloor ? <p role="alert" className="rounded-2xl bg-amber-50 p-4 text-sm font-bold leading-6 text-amber-950">{canOverrideBelowFloor ? "This price is below the recorded profitability floor. Your Super Admin override and reason will be audited." : "This price is below the recorded profitability floor. Ask a Super Admin to approve it or enter a higher amount."}</p> : null}
          <label htmlFor={reasonId} className="grid gap-2 text-sm font-bold text-navy">Approval reason and verified evidence
            <textarea id={reasonId} required minLength={8} maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} className="min-h-28 resize-y rounded-2xl border p-4 font-normal" placeholder="Record the parcel review, capacity check and customer agreement" />
          </label>
          <div className="grid grid-cols-2 gap-3"><Button type="button" variant="outline" disabled={pending} onClick={close}>Cancel</Button><Button type="submit" disabled={pending || !canSubmit}>{pending ? "Approving…" : "Approve request"}</Button></div>
        </form>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
