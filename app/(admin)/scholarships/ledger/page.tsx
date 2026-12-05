import { BookOpenCheck, CircleAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { DiscountTotalsPanel } from "@/components/billing/discount-totals";
import { SectionHeader } from "@/components/shell/section-header";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { type Column, DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterBar } from "@/components/ui/filter-bar";
import { MonthRangePicker } from "@/components/ui/month-range";
import { Pager } from "@/components/ui/pager";
import { formatMonthShort } from "@/lib/billing";
import {
  FUND_LABEL,
  type LedgerRow,
  ledgerTotals,
  loadAgreedWithoutFund,
  loadLedger,
  readLedgerFilters,
  REASON_LABEL,
} from "@/lib/discounts";
import { formatWon } from "@/lib/format";
import { readPage, type SearchParams, withParams } from "@/lib/pagination";
import { rangeLabel, rangeOptions, readRange, yearStart } from "@/lib/period";
import { currentMonth } from "@/lib/student-profile";
import { studentNo } from "@/lib/students";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Discount Ledger · Scholarships" };

export default function LedgerPage({ searchParams }: PageProps<"/scholarships/ledger">) {
  return (
    <div className="flex flex-col gap-5">
      <SectionHeader
        sectionSlug="scholarships"
        title="Discount Ledger"
        subtitle="Every discount given on a monthly bill, by student, month and fund (Zakat or Special)."
      />
      <Suspense fallback={<div className="h-[640px] animate-pulse rounded-md bg-gray-100" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const FUND_TONE = { zakat: "primary", special: "info", not_set: "warning" } as const;

async function Content({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [params, supabase] = await Promise.all([searchParams, createClient()]);
  const current = currentMonth();
  const range = readRange(params, current, yearStart(current));
  const filters = readLedgerFilters(params);
  const page = readPage(params);
  const [rows, allInRange, noFund] = await Promise.all([
    loadLedger(supabase, range, filters),
    filters.q || filters.fund || filters.reason ? loadLedger(supabase, range, { q: "", fund: "", reason: "" }) : null,
    loadAgreedWithoutFund(supabase, current),
  ]);
  const totals = ledgerTotals(allInRange ?? rows);
  const visible = rows.slice(page.from, page.to + 1);
  const filtered = Boolean(filters.q || filters.fund || filters.reason);
  const rangeParams = `from=${range.from.slice(0, 7)}&to=${range.to.slice(0, 7)}`;
  const exportParams = withParams(params, { page: null, size: null, from: range.from.slice(0, 7), to: range.to.slice(0, 7) });
  const here = `/scholarships/ledger${withParams(params, {}).replace(/^\?$/, "")}`;
  const from = `from=${encodeURIComponent(here)}`;

  const columns: Column<LedgerRow>[] = [
    { key: "month", header: "Month", cell: (r) => <span className="whitespace-nowrap">{formatMonthShort(r.month)}</span> },
    {
      key: "student",
      header: "Student",
      cell: (r) => (
        <span className="flex min-w-36 flex-col">
          <span className="flex items-baseline gap-1.5">
            <Link href={`/students/${r.student_id}/billing?${from}`} className="font-medium text-gray-900 hover:text-primary-700 hover:underline">
              {r.full_name}
            </Link>
            <span className="text-small text-gray-500 tabular">{studentNo(r.student_no)}</span>
          </span>
          {r.guardian_name ? <span className="text-small text-gray-500">{r.guardian_name}</span> : null}
        </span>
      ),
    },
    {
      key: "course",
      header: "Course",
      cell: (r) => <span className="text-small">{r.course_name + (r.track_name ? ` · ${r.track_name}` : "")}</span>,
    },
    {
      key: "kind",
      header: "Discount",
      cell: (r) => (
        <span className="flex flex-col items-start gap-0.5">
          <span className="text-small text-gray-900">{r.reason === "coupon" ? r.coupon_code ?? "Coupon" : REASON_LABEL[r.reason]}</span>
          <Badge tone={FUND_TONE[r.fund]}>{FUND_LABEL[r.fund]}</Badge>
        </span>
      ),
    },
    { key: "standard", header: "Standard fee", align: "right", cell: (r) => formatWon(r.standard_amount) },
    { key: "amount", header: "Discount", align: "right", cell: (r) => <span className="font-medium text-gray-900">−{formatWon(r.amount)}</span> },
    { key: "charged", header: "Charged", align: "right", cell: (r) => formatWon(r.charged_amount) },
  ];

  return (
    <div className="flex flex-col gap-5">
      <DiscountTotalsPanel
        totals={totals}
        period={rangeLabel(range)}
        exportHref={`/scholarships/ledger/export${exportParams}`}
        picker={<MonthRangePicker months={rangeOptions(current)} from={range.from} to={range.to} />}
      />

      {noFund.length > 0 ? (
        <Card className="border-warning-text/30">
          <CardHeader
            title={
              <span className="flex items-center gap-2">
                <CircleAlert aria-hidden="true" className="size-5 text-warning-text" />
                Agreed fees with no fund
              </span>
            }
            description="These reduced fees are counted as “No fund set”. Choose Zakat or Special on the student's Courses tab; past months stay as they were billed."
          />
          <ul className="divide-y divide-gray-200">
            {noFund.map((n) => (
              <li key={n.enrollmentId} className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 md:px-5">
                <span className="flex flex-col">
                  <span className="font-medium text-gray-900">
                    {n.name} <span className="text-small font-normal text-gray-500 tabular">{studentNo(n.studentNo)}</span>
                  </span>
                  <span className="text-small text-gray-500">
                    {n.course} · agreed fee {formatWon(n.agreedFee)}
                  </span>
                </span>
                <ButtonLink href={`/students/${n.studentId}/courses?${from}`} size="sm">
                  Set the fund
                </ButtonLink>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <section aria-labelledby="ledger-heading" className="flex flex-col gap-3">
        <h2 id="ledger-heading" className="text-h3 text-gray-900">
          Ledger rows
        </h2>
        <FilterBar
          searchLabel="Search the ledger"
          searchPlaceholder="Student, guardian, phone, ID or coupon"
          searchValue={filters.q}
          keep={{ size: params.size as string | undefined, from: range.from.slice(0, 7), to: range.to.slice(0, 7) }}
          selects={[
            {
              name: "fund",
              label: "Fund",
              allLabel: "All funds",
              value: filters.fund,
              options: Object.entries(FUND_LABEL).map(([value, label]) => ({ value, label })),
            },
            {
              name: "reason",
              label: "Discount kind",
              allLabel: "All discount kinds",
              value: filters.reason,
              options: Object.entries(REASON_LABEL).map(([value, label]) => ({ value, label })),
            },
          ]}
        />
        <DataTable
          caption={`Discount ledger, ${rangeLabel(range)}`}
          columns={columns}
          rows={visible}
          rowKey={(r) => String(r.id)}
          footer={<Pager state={page} total={rows.length} params={params} />}
          empty={
            <EmptyState
              icon={BookOpenCheck}
              title={
                filtered
                  ? "No ledger rows match these filters."
                  : `No discounts in ${rangeLabel(range)}. A row is written when a discounted month is billed.`
              }
              action={
                filtered ? (
                  <ButtonLink href={`/scholarships/ledger?${rangeParams}`} variant="secondary" size="sm">
                    Clear filters
                  </ButtonLink>
                ) : undefined
              }
            />
          }
        />
      </section>
    </div>
  );
}
