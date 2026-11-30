import type { SupabaseClient } from "@supabase/supabase-js";
import { assessCommercialReadiness } from "@/features/pricing/readiness";
import type { FinancialConfig } from "@/features/pricing/types";
import { livePaymentsEnabled } from "@/lib/launch-controls";

export async function assertLivePaymentCommercialReadiness(admin: SupabaseClient, now = new Date()) {
  if (!livePaymentsEnabled()) return;

  const { data, error } = await admin.from("pricing_configuration_versions")
    .select("assumptions")
    .eq("status", "active")
    .lte("effective_at", now.toISOString())
    .order("effective_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error("Live payment safety checks are temporarily unavailable.");

  const readiness = assessCommercialReadiness(data?.assumptions as Partial<FinancialConfig> | null);
  if (!readiness.ready) {
    throw new Error("Live payment checkout is paused until the commercial configuration is approved.");
  }
}
