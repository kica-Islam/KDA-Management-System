import { Hammer } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SectionHeader } from "@/components/shell/section-header";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { findSection, NAV } from "@/lib/nav";

const PHASE_NAMES = {
  1: "Phase 1: Foundation",
  2: "Phase 2: Enrollment and students",
  3: "Phase 3: Billing",
  4: "Phase 4: Teaching and insight",
} as const;

/** Every section and sub-tab not built yet gets a placeholder page. */
export function generateStaticParams() {
  return NAV.flatMap((section) => {
    if (section.tabs.length === 0) return [{ section: section.slug, tab: [] as string[] }];
    return section.tabs
      .filter((tab) => !tab.built)
      .map((tab) => ({ section: section.slug, tab: tab.slug ? [tab.slug] : ([] as string[]) }));
  });
}

function resolve(sectionSlug: string, tabSlug?: string[]) {
  const section = findSection(sectionSlug);
  if (!section) return null;
  const slug = tabSlug?.[0] ?? "";
  if ((tabSlug?.length ?? 0) > 1) return null;
  const tab = section.tabs.find((t) => t.slug === slug);
  if (section.tabs.length > 0 && !tab) return null;
  return { section, tab };
}

export async function generateMetadata({ params }: PageProps<"/[section]/[[...tab]]">): Promise<Metadata> {
  const { section, tab } = await params;
  const found = resolve(section, tab);
  if (!found) return {};
  return { title: found.tab && found.section.tabs.length > 1 ? `${found.tab.label} · ${found.section.label}` : found.section.label };
}

export default function PlaceholderPage({ params }: PageProps<"/[section]/[[...tab]]">) {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-md bg-gray-100" />}>
      <Placeholder params={params} />
    </Suspense>
  );
}

async function Placeholder({ params }: { params: PageProps<"/[section]/[[...tab]]">["params"] }) {
  const { section: sectionSlug, tab: tabSlug } = await params;
  const found = resolve(sectionSlug, tabSlug);
  if (!found) notFound();
  const { section, tab } = found;
  const phase = tab?.phase ?? section.phase;
  const title = tab && section.tabs.length > 1 && tab.slug !== "" ? tab.label : section.label;

  return (
    <div className="flex flex-col gap-6">
      <SectionHeader sectionSlug={section.slug} title={title} />
      <Card>
        <EmptyState
          icon={Hammer}
          title={
            <>
              <span className="font-medium text-gray-900">{tab?.label ?? section.label}</span> is not built yet. It
              arrives in {PHASE_NAMES[phase]}.
            </>
          }
        />
      </Card>
    </div>
  );
}
