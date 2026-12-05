import type { Metadata } from "next";
import { Suspense } from "react";
import { SectionHeader } from "@/components/shell/section-header";
import { ReadOnlyNote } from "@/components/ui/read-only-note";
import { seoulToday } from "@/lib/age";
import { getCurrentAdmin } from "@/lib/auth";
import { toBilling } from "@/lib/billing";
import { toTransport } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";
import { BillingSettingsForm } from "./billing-settings-form";

export const metadata: Metadata = { title: "Billing · Settings" };

export default function BillingSettingsPage() {
  return (
    <div className="flex flex-col gap-6">
      <SectionHeader
        sectionSlug="settings"
        title="Billing"
        subtitle="Bill day, payment methods, receipt numbers and free-transport conditions. Fees are under Courses & Fees."
      />
      <Suspense fallback={<div className="h-96 animate-pulse rounded-md bg-gray-100" />}>
        <Content />
      </Suspense>
    </div>
  );
}

async function Content() {
  const [admin, supabase] = await Promise.all([getCurrentAdmin(), createClient()]);
  const { data } = await supabase.from("settings").select("key, value").in("key", ["billing", "transport"]);
  const byKey = new Map((data ?? []).map((r) => [r.key, r.value]));
  return (
    <div className="flex flex-col gap-4">
      {admin.isSuperAdmin ? null : <ReadOnlyNote />}
      <BillingSettingsForm
        billing={toBilling(byKey.get("billing"))}
        conditions={toTransport(byKey.get("transport")).free_conditions}
        readOnly={!admin.isSuperAdmin}
        sampleYear={seoulToday().y}
      />
    </div>
  );
}
