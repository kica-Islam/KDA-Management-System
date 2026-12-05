import type { Metadata } from "next";
import { Suspense } from "react";
import { SectionHeader } from "@/components/shell/section-header";
import { ReadOnlyNote } from "@/components/ui/read-only-note";
import { getCurrentAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { EnrollmentFormSettings } from "./enrollment-form-settings";

export const metadata: Metadata = { title: "Enrollment Form · Settings" };

export default function EnrollmentFormSettingsPage() {
  return (
    <div className="flex flex-col gap-6">
      <SectionHeader
        sectionSlug="settings"
        title="Enrollment Form"
        subtitle="Open or close the public form and edit its texts. Courses and fees come from Courses & Fees."
      />
      <Suspense fallback={<div className="h-96 animate-pulse rounded-md bg-gray-100" />}>
        <Content />
      </Suspense>
    </div>
  );
}

async function Content() {
  const [admin, supabase] = await Promise.all([getCurrentAdmin(), createClient()]);
  const { data } = await supabase.from("settings").select("value").eq("key", "enrollment_form").maybeSingle();
  const v = (data?.value ?? {}) as Record<string, unknown>;
  const str = (k: string) => (typeof v[k] === "string" ? (v[k] as string) : "");
  return (
    <div className="flex flex-col gap-4">
      {admin.isSuperAdmin ? null : <ReadOnlyNote />}
      <EnrollmentFormSettings
        readOnly={!admin.isSuperAdmin}
        initial={{ open: v.open !== false, intro: str("intro"), scholarship_callout: str("scholarship_callout"), success_message: str("success_message") }}
      />
    </div>
  );
}
