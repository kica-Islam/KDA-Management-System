import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AdminOption } from "@/components/billing/record-payment";
import { seoulToday, toIsoDate } from "@/lib/age";
import { type BillingSettings, toBilling } from "@/lib/billing";
import type { Database } from "@/lib/supabase/database.types";

type Client = SupabaseClient<Database>;

export type PaymentContext = { billing: BillingSettings; admins: AdminOption[]; today: string };

/** What every payment form needs: the method list, the active admins and today (Seoul). */
export async function loadPaymentContext(supabase: Client): Promise<PaymentContext> {
  const [{ data: setting }, { data: admins }] = await Promise.all([
    supabase.from("settings").select("value").eq("key", "billing").maybeSingle(),
    supabase.from("profiles").select("id, full_name").eq("status", "active").order("full_name"),
  ]);
  return {
    billing: toBilling(setting?.value),
    admins: (admins ?? []).map((a) => ({ id: a.id, name: a.full_name })),
    today: toIsoDate(seoulToday()),
  };
}
