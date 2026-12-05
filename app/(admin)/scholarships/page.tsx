import { Plus, TicketPercent } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { DiscountTotalsPanel } from "@/components/billing/discount-totals";
import { SectionHeader } from "@/components/shell/section-header";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { type Column, DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { ExportButton } from "@/components/ui/export-button";
import { FilterBar } from "@/components/ui/filter-bar";
import { MonthRangePicker } from "@/components/ui/month-range";
import { Pager } from "@/components/ui/pager";
import {
  applyCouponFilters,
  COUPON_FUNDS,
  COUPON_STATUSES,
  type CouponKind,
  couponStatusMeta,
  discountLabel,
  readCouponFilters,
} from "@/lib/coupons";
import { loadCourses } from "@/lib/courses";
import { ledgerTotals, loadLedger } from "@/lib/discounts";
import { formatDate, formatWon } from "@/lib/format";
import { readPage, type SearchParams, withParams } from "@/lib/pagination";
import { rangeLabel, rangeOptions, readRange, yearStart } from "@/lib/period";
import { currentMonth } from "@/lib/student-profile";
import { createClient } from "@/lib/supabase/server";
import { CouponActiveToggle } from "./coupon-active-toggle";

export const metadata: Metadata = { title: "Coupons · Scholarships" };

export default function CouponsPage({ searchParams }: PageProps<"/scholarships">) {
  return (
    <div className="flex flex-col gap-5">
      <SectionHeader
        sectionSlug="scholarships"
        title="Coupons"
        subtitle="Scholarship coupons for the enrollment form and student profiles. Deactivate a coupon to stop new uses."
        actions={
          <ButtonLink href="/scholarships/new" variant="primary">
            <Plus aria-hidden="true" className="size-4" />
            New coupon
          </ButtonLink>
        }
      />
      <Suspense
        fallback={
          <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading coupons">
            <div className="h-10 w-full max-w-2xl animate-pulse rounded-sm bg-gray-100" />
            <div className="h-96 animate-pulse rounded-md bg-gray-100" />
          </div>
        }
      >
        <CouponList searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

type Row = {
  id: string;
  code: string;
  occasion: string;
  course_name: string;
  kind: CouponKind;
  value: number;
  fund: "zakat" | "special";
  expires_on: string | null;
  usage_limit: number;
  uses: number;
  total_given: number;
  months_counted: number;
  status: string;
  is_active: boolean;
  description: string | null;
};

async function CouponList({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [params, supabase] = await Promise.all([searchParams, createClient()]);
  const filters = readCouponFilters(params);
  const page = readPage(params);
  const current = currentMonth();
  const names = { from: "dfrom", to: "dto" };
  const range = readRange(params, current, yearStart(current), names);
  const [courses, ledger, result] = await Promise.all([
    loadCourses(supabase, { includeInactive: true }),
    loadLedger(supabase, range, { q: "", fund: "", reason: "" }),
    applyCouponFilters(
      supabase
        .from("coupon_list")
        .select("id, code, occasion, course_name, kind, value, fund, expires_on, usage_limit, uses, total_given, months_counted, status, is_active, description", {
          count: "exact",
        }),
      filters,
    )
      .order("created_at", { ascending: false })
      .range(page.from, page.to),
  ]);
  const rows = (result.data ?? []) as Row[];
  const total = result.count ?? 0;
  const filtered = Boolean(filters.q || filters.status || filters.course || filters.fund);
  const exportParams = withParams(params, { page: null, size: null });
  const exportHref = `/scholarships/export${exportParams === "?" ? "" : exportParams}`;

  const status = (r: Row) => {
    const meta = couponStatusMeta(r.status);
    return <Badge tone={meta.tone}>{meta.label}</Badge>;
  };
  const code = (r: Row) => (
    <span className="flex items-center gap-0.5">
      <span className="font-mono text-body font-medium whitespace-nowrap text-gray-900">{r.code}</span>
      <CopyButton text={r.code} label={`Copy code ${r.code}`} />
    </span>
  );
  const discount = (r: Row) => (
    <span className="flex flex-col whitespace-nowrap">
      <span className="text-gray-900">{discountLabel(r.kind, r.value)}</span>
      <span className="text-small text-gray-500">{COUPON_FUNDS[r.fund]}</span>
    </span>
  );

  const columns: Column<Row>[] = [
    { key: "code", header: "Code", cell: code },
    {
      key: "occasion",
      header: "Occasion",
      cell: (r) => (
        <span className="flex min-w-36 flex-col">
          <span className="text-gray-900">{r.occasion}</span>
          {r.description ? <span className="line-clamp-2 text-small text-gray-500">{r.description}</span> : null}
        </span>
      ),
    },
    { key: "course", header: "Course", cell: (r) => <span className="whitespace-nowrap">{r.course_name}</span> },
    { key: "discount", header: "Discount", cell: discount },
    {
      key: "expires",
      header: "Expires",
      cell: (r) => <span className="whitespace-nowrap text-small tabular">{r.expires_on ? formatDate(r.expires_on) : "No expiry"}</span>,
    },
    {
      key: "uses",
      header: "Uses",
      align: "right",
      cell: (r) => (
        <span className="whitespace-nowrap tabular">
          {r.uses} / {r.usage_limit}
        </span>
      ),
    },
    {
      key: "given",
      header: <span title="Every discount this coupon has given on monthly bills, from the discount ledger">Total given</span>,
      align: "right",
      cell: (r) => (
        <span className="flex flex-col items-end whitespace-nowrap tabular">
          <span className="text-gray-900">{formatWon(r.total_given)}</span>
          <span className="text-small text-gray-500">{r.months_counted === 1 ? "1 bill line" : `${r.months_counted} bill lines`}</span>
        </span>
      ),
    },
    { key: "status", header: "Status", cell: status },
    { key: "actions", header: <span className="sr-only">Actions</span>, align: "right", cell: (r) => <CouponActiveToggle id={r.id} code={r.code} active={r.is_active} /> },
  ];

  const pager = <Pager state={page} total={total} params={params} />;
  const empty = (
    <EmptyState
      icon={TicketPercent}
      title={filtered ? "No coupons match these filters." : "No coupons yet. Create one for a family who needs Zakat or a special discount."}
      action={
        filtered ? (
          <ButtonLink href="/scholarships" variant="secondary" size="sm">
            Clear filters
          </ButtonLink>
        ) : (
          <ButtonLink href="/scholarships/new" variant="primary" size="sm">
            New coupon
          </ButtonLink>
        )
      }
    />
  );

  return (
    <div className="flex flex-col gap-4">
      <DiscountTotalsPanel
        totals={ledgerTotals(ledger)}
        period={rangeLabel(range)}
        exportHref={`/scholarships/ledger/export?from=${range.from.slice(0, 7)}&to=${range.to.slice(0, 7)}`}
        picker={<MonthRangePicker months={rangeOptions(current)} from={range.from} to={range.to} names={names} />}
      />
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <FilterBar
          searchLabel="Search coupons"
          keep={{ size: params.size as string | undefined, dfrom: params.dfrom as string | undefined, dto: params.dto as string | undefined }}
          searchPlaceholder="Code or occasion"
          searchValue={filters.q}
          selects={[
            {
              name: "status",
              label: "Status",
              allLabel: "All statuses",
              value: filters.status,
              options: COUPON_STATUSES.map((s) => ({ value: s.value, label: s.label })),
            },
            {
              name: "course",
              label: "Course",
              allLabel: "Any course",
              value: filters.course,
              options: [{ value: "all", label: "All-courses coupons" }, ...courses.map((c) => ({ value: c.id, label: c.name }))],
            },
            {
              name: "fund",
              label: "Fund",
              allLabel: "All funds",
              value: filters.fund,
              options: Object.entries(COUPON_FUNDS).map(([value, label]) => ({ value, label })),
            },
          ]}
        />
        <ExportButton href={exportHref} />
      </div>

      <div className="hidden md:block">
        <DataTable caption="Coupons" columns={columns} rows={rows} rowKey={(r) => r.id} empty={empty} footer={pager} />
      </div>

      <div className="overflow-hidden rounded-md border border-gray-200 bg-white shadow-sm md:hidden">
        {rows.length === 0 ? (
          empty
        ) : (
          <ul className="divide-y divide-gray-200">
            {rows.map((r) => (
              <li key={r.id} className="flex flex-col gap-2 px-4 py-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">{code(r)}</div>
                  {status(r)}
                </div>
                <p className="text-body text-gray-900">{r.occasion}</p>
                <p className="text-small text-gray-600">
                  {discountLabel(r.kind, r.value)} · {COUPON_FUNDS[r.fund]} · {r.course_name}
                </p>
                <p className="text-small text-gray-600 tabular">
                  Uses {r.uses} / {r.usage_limit} · {r.expires_on ? `Expires ${formatDate(r.expires_on)}` : "No expiry"} ·{" "}
                  {formatWon(r.total_given)} given
                </p>
                <div>
                  <CouponActiveToggle id={r.id} code={r.code} active={r.is_active} />
                </div>
              </li>
            ))}
          </ul>
        )}
        <div className="border-t border-gray-200">{pager}</div>
      </div>
    </div>
  );
}
