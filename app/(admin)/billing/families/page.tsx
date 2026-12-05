import { CircleAlert, HandCoins, Users, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SectionHeader } from "@/components/shell/section-header";
import { Badge } from "@/components/ui/badge";
import { buttonClass, ButtonLink } from "@/components/ui/button";
import { type Column, DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterBar } from "@/components/ui/filter-bar";
import { KpiCard, KpiGrid } from "@/components/ui/kpi-card";
import { Pager } from "@/components/ui/pager";
import { type FamilyRow, loadFamilies, readFamilyFilters } from "@/lib/families";
import { formatWon } from "@/lib/format";
import { readPage, type SearchParams, withParams } from "@/lib/pagination";
import { formatPhone } from "@/lib/phone";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Families · Billing" };

export default function FamiliesPage({ searchParams }: PageProps<"/billing/families">) {
  return (
    <div className="flex flex-col gap-5">
      <SectionHeader
        sectionSlug="billing"
        title="Families"
        subtitle="Brothers and sisters billed together: one total for the guardian, and one payment split over the children's months."
      />
      <Suspense fallback={<div className="h-[560px] animate-pulse rounded-md bg-gray-100" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Content({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [params, supabase] = await Promise.all([searchParams, createClient()]);
  const filters = readFamilyFilters(params);
  const page = readPage(params);
  const [all, everything] = await Promise.all([
    loadFamilies(supabase, filters),
    filters.q || filters.state ? loadFamilies(supabase) : null,
  ]);
  const totals = everything ?? all;
  const rows = all.slice(page.from, page.to + 1);
  const filtered = Boolean(filters.q || filters.state);
  const owed = totals.reduce((s, f) => s + f.balance_this_month + f.owed_earlier, 0);
  const here = `/billing/families${withParams(params, {}).replace(/^\?$/, "")}`;
  const from = `from=${encodeURIComponent(here)}`;

  const columns: Column<FamilyRow>[] = [
    {
      key: "family",
      header: "Family",
      cell: (f) => (
        <span className="flex min-w-40 flex-col">
          <Link href={`/billing/families/${f.id}?${from}`} className="font-medium text-gray-900 hover:text-primary-700 hover:underline">
            {f.name}
          </Link>
          <span className="text-small text-gray-500">{[f.email, f.phone ? formatPhone(f.phone) : null].filter(Boolean).join(" · ") || "No contact saved"}</span>
        </span>
      ),
    },
    {
      key: "children",
      header: "Students",
      cell: (f) =>
        f.children ? (
          <span className="flex max-w-64 flex-col text-small text-gray-700">
            <span>{f.child_names.join(", ")}</span>
          </span>
        ) : (
          <Badge tone="neutral">No students</Badge>
        ),
    },
    { key: "fee", header: "Monthly total", align: "right", cell: (f) => formatWon(f.monthly_fee) },
    { key: "due", header: "Due this month", align: "right", cell: (f) => formatWon(f.due_this_month) },
    { key: "paid", header: "Paid", align: "right", cell: (f) => formatWon(f.paid_this_month) },
    {
      key: "balance",
      header: "Balance",
      align: "right",
      cell: (f) => <span className={f.balance_this_month > 0 ? "font-medium text-danger-text" : undefined}>{formatWon(f.balance_this_month)}</span>,
    },
    {
      key: "earlier",
      header: "Earlier months",
      align: "right",
      cell: (f) =>
        f.owed_earlier > 0 ? (
          <span className="flex flex-col items-end">
            <span className="font-medium text-danger-text">{formatWon(f.owed_earlier)}</span>
            <span className="text-small text-gray-500">
              {f.owed_months} {f.owed_months === 1 ? "month" : "months"}
            </span>
          </span>
        ) : (
          "—"
        ),
    },
    {
      key: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "right",
      cell: (f) =>
        f.balance_this_month + f.owed_earlier > 0 ? (
          <Link href={`/billing/families/${f.id}?pay=1&${from}`} className={buttonClass("secondary", "sm")}>
            <HandCoins aria-hidden="true" className="size-4" />
            Pay
          </Link>
        ) : null,
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <KpiGrid className="xl:grid-cols-3">
        <KpiCard icon={Users} label="Families" value={totals.length} detail={`${totals.reduce((s, f) => s + f.children, 0)} students`} />
        <KpiCard icon={Wallet} label="Family totals a month" value={formatWon(totals.reduce((s, f) => s + f.monthly_fee, 0))} />
        <KpiCard icon={CircleAlert} label="Owed by families" value={formatWon(owed)} tone={owed > 0 ? "alert" : "default"} />
      </KpiGrid>
      <FilterBar
        searchLabel="Search families"
        searchPlaceholder="Family, child, email or phone"
        searchValue={filters.q}
        keep={{ size: params.size as string | undefined }}
        selects={[
          {
            name: "state",
            label: "Balance",
            allLabel: "All families",
            value: filters.state,
            options: [
              { value: "owes", label: "Owes money" },
              { value: "clear", label: "Nothing owed" },
              { value: "empty", label: "No students" },
            ],
          },
        ]}
      />
      <DataTable
        caption="Families"
        columns={columns}
        rows={rows}
        rowKey={(f) => f.id}
        footer={<Pager state={page} total={all.length} params={params} />}
        empty={
          <EmptyState
            icon={Users}
            title={
              filtered
                ? "No families match these filters."
                : "No families yet. Start one from a student's Billing tab; students with the same email or phone are suggested."
            }
            action={
              filtered ? (
                <ButtonLink href="/billing/families" variant="secondary" size="sm">
                  Clear filters
                </ButtonLink>
              ) : undefined
            }
          />
        }
      />
    </div>
  );
}
