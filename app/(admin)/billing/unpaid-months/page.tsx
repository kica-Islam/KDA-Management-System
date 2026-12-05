import { CalendarX, CircleCheck, HandCoins, Users, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BillStatusBadge } from "@/components/billing/badges";
import { BillMenu } from "@/components/billing/row-actions";
import { SectionHeader } from "@/components/shell/section-header";
import { Badge } from "@/components/ui/badge";
import { buttonClass, ButtonLink } from "@/components/ui/button";
import { type Column, DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { ExportButton } from "@/components/ui/export-button";
import { FilterBar } from "@/components/ui/filter-bar";
import { KpiCard, KpiGrid } from "@/components/ui/kpi-card";
import { Pager } from "@/components/ui/pager";
import { getCurrentAdmin } from "@/lib/auth";
import { formatMonthShort, recentMonths } from "@/lib/billing";
import { loadPaymentContext } from "@/lib/billing-server";
import { formatMonthLong, formatWon } from "@/lib/format";
import { readPage, type SearchParams, withParams } from "@/lib/pagination";
import { formatPhone } from "@/lib/phone";
import { currentMonth } from "@/lib/student-profile";
import { studentNo } from "@/lib/students";
import { createClient } from "@/lib/supabase/server";
import { loadUnpaid, readUnpaidFilters, type UnpaidRow } from "@/lib/unpaid";

export const metadata: Metadata = { title: "Unpaid Months · Billing" };

export default function UnpaidMonthsPage({ searchParams }: PageProps<"/billing/unpaid-months">) {
  return (
    <div className="flex flex-col gap-5">
      <SectionHeader
        sectionSlug="billing"
        title="Unpaid Months"
        subtitle="Every month with money still owed, oldest first. A month stays owed until it is paid or a Super Admin waives it."
      />
      <Suspense fallback={<div className="h-[560px] animate-pulse rounded-md bg-gray-100" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Content({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [params, supabase, admin] = await Promise.all([searchParams, createClient(), getCurrentAdmin()]);
  const filters = readUnpaidFilters(params);
  const page = readPage(params);
  const current = currentMonth();
  const [all, ctx] = await Promise.all([loadUnpaid(supabase, filters, current), loadPaymentContext(supabase)]);
  const rows = all.slice(page.from, page.to + 1);
  const owed = all.reduce((s, r) => s + r.balance, 0);
  const students = new Set(all.map((r) => r.studentId)).size;
  const filtered = Boolean(filters.q || filters.month || filters.scope);

  const here = `/billing/unpaid-months${withParams(params, {}).replace(/^\?$/, "")}`;
  const from = `from=${encodeURIComponent(here)}`;
  const exportParams = withParams(params, { page: null, size: null });

  const columns: Column<UnpaidRow>[] = [
    {
      key: "student",
      header: "Student",
      cell: (r) => (
        <span className="flex min-w-40 flex-col">
          <span className="flex items-baseline gap-1.5">
            <Link href={`/students/${r.studentId}/billing?${from}`} className="font-medium text-gray-900 hover:text-primary-700 hover:underline">
              {r.name}
            </Link>
            <span className="text-small text-gray-500 tabular">{studentNo(r.studentNo)}</span>
            {r.archived ? <Badge>Archived</Badge> : null}
          </span>
          <span className="text-small text-gray-500 tabular">
            {r.guardian ? `${r.guardian} · ` : ""}
            {formatPhone(r.phone)}
          </span>
        </span>
      ),
    },
    {
      key: "month",
      header: "Month",
      cell: (r) => (
        <span className="flex flex-col whitespace-nowrap">
          <span className="text-gray-900">{formatMonthShort(r.month)}</span>
          {r.month === current ? <span className="text-small text-gray-500">This month</span> : null}
        </span>
      ),
    },
    { key: "due", header: "Due", align: "right", cell: (r) => formatWon(r.charges) },
    { key: "paid", header: "Paid", align: "right", cell: (r) => formatWon(r.paid) },
    { key: "balance", header: "Balance", align: "right", cell: (r) => <span className="font-medium text-danger-text">{formatWon(r.balance)}</span> },
    { key: "status", header: "Status", cell: (r) => <BillStatusBadge status={r.status} /> },
    {
      key: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "right",
      cell: (r) => (
        <span className="flex items-center justify-end gap-1">
          <Link href={`/students/${r.studentId}/billing?pay=1&${from}`} className={buttonClass("secondary", "sm")}>
            <HandCoins aria-hidden="true" className="size-4" />
            Pay
          </Link>
          {admin.isSuperAdmin ? (
            <BillMenu
              bill={{ id: r.billId, month: r.month, balance: r.balance, paid: r.paid, waived: false }}
              methods={ctx.billing.payment_methods}
              today={ctx.today}
            />
          ) : null}
        </span>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <KpiGrid className="xl:grid-cols-3">
        <KpiCard icon={Wallet} label={filtered ? "Owed (these filters)" : "Total owed"} value={formatWon(owed)} tone={owed > 0 ? "alert" : "default"} />
        <KpiCard icon={CalendarX} label="Unpaid months" value={all.length} />
        <KpiCard icon={Users} label="Students who owe" value={students} />
      </KpiGrid>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <FilterBar
          searchLabel="Search unpaid months"
          searchPlaceholder="Student, guardian, phone or ID"
          searchValue={filters.q}
          keep={{ size: params.size as string | undefined }}
          selects={[
            {
              name: "scope",
              label: "Which months",
              allLabel: "All unpaid months",
              value: filters.scope,
              options: [
                { value: "earlier", label: "Earlier months only" },
                { value: "current", label: "This month only" },
              ],
            },
            {
              name: "month",
              label: "Month",
              allLabel: "Any month",
              value: filters.month.slice(0, 7),
              options: recentMonths(current, 24).map((m) => ({ value: m.slice(0, 7), label: formatMonthLong(m) })),
            },
          ]}
        />
        <ExportButton href={`/billing/unpaid-months/export${exportParams === "?" ? "" : exportParams}`} />
      </div>
      <DataTable
        caption="Unpaid months"
        columns={columns}
        rows={rows}
        rowKey={(r) => r.billId}
        footer={<Pager state={page} total={all.length} params={params} />}
        empty={
          <EmptyState
            icon={CircleCheck}
            title={filtered ? "No unpaid months match these filters." : "Nothing is owed. Every billed month is paid, waived or a scholarship."}
            action={
              filtered ? (
                <ButtonLink href="/billing/unpaid-months" variant="secondary" size="sm">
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
