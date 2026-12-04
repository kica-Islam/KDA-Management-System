import type { ReactNode } from "react";
import { PageHeader } from "@/components/ui/page-header";
import { findSection } from "@/lib/nav";
import { SubTabs } from "./sub-tabs";

/** Page title + subtitle + the section's sub-tabs. */
export function SectionHeader({
  sectionSlug,
  title,
  subtitle,
  actions,
}: {
  sectionSlug: string;
  title?: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  const section = findSection(sectionSlug);
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={title ?? section?.label ?? ""} subtitle={subtitle ?? section?.description} actions={actions} />
      <SubTabs sectionSlug={sectionSlug} />
    </div>
  );
}
