import { FileText, Mail } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { MethodBadge } from "@/components/billing/badges";
import { SectionHeader } from "@/components/shell/section-header";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { type Column, DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { ExportButton } from "@/components/ui/export-button";
import { FilterBar } from "@/components/ui/filter-bar";
import { Pager } from "@/components/ui/pager";
import { formatYearMonth, recentMonths } from "@/lib/billing";
import { loadPaymentContext } from "@/lib/billing-server";
import { formatDate, formatMonthLong, formatWon } from "@/lib/format";
import { readPage, type SearchParams, withParams } from "@/lib/pagination";
import { applyPaymentFilters, readPaymentFilters } from "@/lib/payments-list";
import { currentMonth } from "@/lib/student-profile";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Receipts · Billing" };

export default function ReceiptsPage({ searchParams }: PageProps<"/billing/receipts">) {
  return (
    <div className="flex flex-col gap-5">
      <SectionHeader
        sectionSlug="billing"
        title="Receipts"
        subtitle="One receipt per payment or refund. Open one to print it (A5 or A4) or email it to the family."
      />
      <Suspense fallback={<div className="h-[560px] animate-pulse rounded-md bg-gray-100" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

type Row = {
  id: string;
  receipt_no: string;
  kind: "payment" | "refund";
  amount: number;
  paid_on: string;
  method: string;
  payer_name: string | null;
  student_id: string | null;
  months: string[];
  voided_at: string | null;
  email_count: number;
  emailed_at: string | null;
};

async function Content({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [params, supabase] = await Promise.all([searchParams, createClient()]);
  const filters = readPaymentFilters(params);
  const page = readPage(params);
  const [result, ctx] = await Promise.all([
    applyPaymentFilters(
      supabase
        .from("payment_list")
        .select("id, receipt_no, kind, amount, paid_on, method, payer_name, student_id, months, voided_at, email_count, emailed_at", { count: "exact" }),
      filters,
    )
      .order("paid_on", { ascending: false })
      .order("created_at", { ascending: false })
      .range(page.from, page.to),
    loadPaymentContext(supabase),
  ]);
  const rows = (result.data ?? []) as Row[];
  const total = result.count ?? 0;
  const here = `/billing/receipts${withParams(params, {}).replace(/^\?$/, "")}`;
  const exportParams = withParams(params, { page: null, size: null });
  const filtered = Boolean(filters.q || filters.kind || filters.state || filters.method || filters.month);

  const columns: Column<Row>[] = [
    {
      key: "receipt",
      header: "Receipt no.",
      cell: (r) => (
        <span className="flex flex-wrap items-center gap-1.5 whitespace-nowrap">
          <Link
            href={`/billing/receipts/${r.id}?from=${encodeURIComponent(here)}`}
            className={r.voided_at ? "text-gray-500 line-through tabular hover:underline" : "font-medium text-gray-900 tabular hover:text-primary-700 hover:underline"}
          >
            {r.receipt_no}
          </Link>
          {r.kind === "refund" ? <Badge tone="warning">Refund</Badge> : null}
          {r.voided_at ? <Badge tone="danger">Voided</Badge> : null}
        </span>
      ),
    },
    { key: "date", header: "Date", cell: (r) => <span className="whitespace-nowrap tabular">{formatDate(`${r.paid_on}T12:00:00+09:00`)}</span> },
    {
      key: "payer",
      header: "Student / family",
      cell: (r) =>
        r.student_id ? (
          <Link href={`/students/${r.student_id}/billing?from=${encodeURIComponent(here)}`} className="whitespace-nowrap text-gray-900 hover:text-primary-700 hover:underline">
            {r.payer_name}
          </Link>
        ) : (
          <span className="whitespace-nowrap">{r.payer_name}</span>
        ),
    },
    { key: "months", header: "Month(s)", cell: (r) => <span className="text-small">{r.months.map(formatYearMonth).join(", ") || "—"}</span> },
    {
      key: "amount",
      header: "Amount",
      align: "right",
      cell: (r) => <span className={r.voided_at ? "text-gray-500 line-through" : "font-medium text-gray-900"}>{formatWon(r.amount)}</span>,
    },
    { key: "method", header: "Method", cell: (r) => <MethodBadge method={r.method} /> },
    {
      key: "emailed",
      header: "Emailed",
      cell: (r) =>
        r.email_count > 0 ? (
          <span className="inline-flex items-center gap-1 whitespace-nowrap text-small text-gray-600" title={r.emailed_at ? `Last sent ${formatDate(r.emailed_at)}` : undefined}>
            <Mail aria-hidden="true" className="size-3.5" />
            {r.email_count === 1 ? "Sent" : `Sent ${r.email_count}×`}
          </span>
        ) : (
          <span className="text-small text-gray-500">Not sent</span>
        ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <FilterBar
          searchLabel="Search receipts"
          searchPlaceholder="Receipt no., student, ID or reference"
          searchValue={filters.q}
          keep={{ size: params.size as string | undefined }}
          selects={[
            {
              name: "month",
              label: "Month",
              allLabel: "All months",
              value: filters.month.slice(0, 7),
              options: recentMonths(currentMonth(), 24).map((m) => ({ value: m.slice(0, 7), label: formatMonthLong(m) })),
            },
            {
              name: "method",
              label: "Method",
              allLabel: "All methods",
              value: filters.method,
              options: ctx.billing.payment_methods.map((m) => ({ value: m, label: m })),
            },
            {
              name: "kind",
              label: "Type",
              allLabel: "Payments & refunds",
              value: filters.kind,
              options: [
                { value: "payment", label: "Payments" },
                { value: "refund", label: "Refunds" },
              ],
            },
            {
              name: "state",
              label: "Voided",
              allLabel: "Valid & voided",
              value: filters.state,
              options: [
                { value: "active", label: "Valid only" },
                { value: "voided", label: "Voided only" },
              ],
            },
          ]}
        />
        <ExportButton href={`/billing/payments/export${exportParams === "?" ? "" : exportParams}`} />
      </div>
      <DataTable
        caption="Receipts"
        columns={columns}
        rows={rows}
        rowKey={(r) => r.id}
        footer={<Pager state={page} total={total} params={params} />}
        empty={
          <EmptyState
            icon={FileText}
            title={filtered ? "No receipts match these filters." : "No receipts yet. Each recorded payment gets one."}
            action={
              filtered ? (
                <ButtonLink href="/billing/receipts" variant="secondary" size="sm">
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
