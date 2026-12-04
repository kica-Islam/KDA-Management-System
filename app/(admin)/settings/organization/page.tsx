import type { Metadata } from "next";
import { Suspense } from "react";
import { SectionHeader } from "@/components/shell/section-header";
import { ReadOnlyNote } from "@/components/ui/read-only-note";
import { getCurrentAdmin } from "@/lib/auth";
import { toOrganization } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";
import { OrganizationForm } from "./organization-form";

export const metadata: Metadata = { title: "Organization · Settings" };

export default function OrganizationPage() {
  return (
    <div className="flex flex-col gap-6">
      <SectionHeader sectionSlug="settings" title="Organization" subtitle="School name, contact details and receipt text." />
      <Suspense fallback={<div className="h-96 animate-pulse rounded-md bg-gray-100" />}>
        <OrganizationContent />
      </Suspense>
    </div>
  );
}

async function OrganizationContent() {
  const admin = await getCurrentAdmin();
  const supabase = await createClient();
  const { data } = await supabase.from("settings").select("value").eq("key", "organization").maybeSingle();

  return (
    <div className="flex flex-col gap-4">
      {admin.isSuperAdmin ? null : <ReadOnlyNote />}
      <OrganizationForm initial={toOrganization(data?.value)} readOnly={!admin.isSuperAdmin} />
    </div>
  );
}

