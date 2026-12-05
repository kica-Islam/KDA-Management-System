import { HandCoins, Receipt, UserRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SectionHeader } from "@/components/shell/section-header";
import { BillStatusBadge } from "@/components/billing/badges";
import { CreateBillsButton } from "@/components/billing/create-bills-button";
import { Badge } from "@/components/ui/badge";
import { buttonClass, ButtonLink } from "@/components/ui/button";
import { type Column, DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { ExportButton } from "@/components/ui/export-button";
import { FilterBar } from "@/components/ui/filter-bar";
import { Pager } from "@/components/ui/pager";
import { seoulToday } from "@/lib/age";
import { toBilling } from "@/lib/billing";
import { applyBillingFilters, BILLING_PILLS, readBillingFilters } from "@/lib/billing-list";
import { cn } from "@/lib/cn";
import { formatDate, formatMonthLong, formatWon } from "@/lib/format";
import { readPage, type SearchParams, withParams } from "@/lib/pagination";
import { currentMonth } from "@/lib/student-profile";
import { studentNo } from "@/lib/students";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Student Billing · Billing" };

export default function StudentBillingPage({ searchParams }: PageProps<"/billing">) {
  return (
    <div className="flex flex-col gap-5">
      <SectionHeader
        sectionSlug="billing"
        title="Student Billing"
        subtitle="This month's bill, payments and arrears for every student on billing."
      />
      <Suspense fallback={<div className="h-[560px] animate-pulse rounded-md bg-gray-100" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

type Row = {
  id: string;
  student_no: number;
  full_name: string;
  guardian_name: string | null;
  status: string;
  family_name: string | null;
  courses_label: string | null;
  on_billing: boolean;
  needs_course: boolean;
  monthly_gross: number;
  monthly_discount: number;
  monthly_fee: number;
  bill_id: string | null;
  due_this_month: number;
  paid_this_month: number;
  balance_this_month: number;
  bill_status: string | null;
  owed_earlier: number;
  owed_months: number;
  last_paid_on: string | null;
  transport_fee_not_set: boolean;
  stopped: boolean;
  billing_stops_after: string | null;
  scholarship: boolean;
};

async function Content({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [params, supabase] = await Promise.all([searchParams, createClient()]);
  const filters = readBillingFilters(params);
  const page = readPage(params);
  const month = currentMonth();
  const base = () => supabase.from("student_billing").select("id", { count: "exact", head: true });

  const [result, billCount, setting, ...counts] = await Promise.all([
    applyBillingFilters(
      supabase
        .from("student_billing")
        .select(
          "id, student_no, full_name, guardian_name, status, family_name, courses_label, on_billing, needs_course, monthly_gross, monthly_discount, monthly_fee, bill_id, due_this_month, paid_this_month, balance_this_month, bill_status, owed_earlier, owed_months, last_paid_on, transport_fee_not_set, stopped, billing_stops_after, scholarship",
          { count: "exact" },
        ),
      filters,
    )
      .order("full_name")
      .range(page.from, page.to),
    supabase.from("monthly_bills").select("id", { count: "exact", head: true }).eq("bill_month", month),
    supabase.from("settings").select("value").eq("key", "billing").maybeSingle(),
    ...BILLING_PILLS.map((p) => applyBillingFilters(base(), { show: p.value, q: filters.q })),
  ]);
  const rows = (result.data ?? []) as Row[];
  const total = result.count ?? 0;
  const billing = toBilling(setting.data?.value);
  const billed = billCount.count ?? 0;
  const early = seoulToday().d < billing.bill_day;
  const monthLabel = formatMonthLong(month);

  const here = `/billing${withParams(params, {}).replace(/^\?$/, "")}`;
  const from = `from=${encodeURIComponent(here)}`;
  const profileHref = (id: string) => `/students/${id}/billing?${from}`;
  const exportParams = withParams(params, { page: null, size: null });
  const exportHref = `/billing/export${exportParams === "?" ? "" : exportParams}`;

  const statusCell = (r: Row) => {
    if (r.stopped) return <BillStatusBadge status="stopped" />;
    if (r.bill_status) return <BillStatusBadge status={r.bill_status} />;
    if (r.needs_course) return <Badge tone="danger">Needs course</Badge>;
    return <span className="text-small text-gray-500">Not billed</span>;
  };
  const flags = (r: Row) => (
    <span className="flex flex-wrap gap-1">
      {r.owed_months > 0 ? (
        <Badge tone="danger">
          Owes {r.owed_months} earlier month{r.owed_months === 1 ? "" : "s"}
        </Badge>
      ) : null}
      {r.transport_fee_not_set ? <Badge tone="warning">Transport fee not set</Badge> : null}
      {r.needs_course && r.bill_status ? <Badge tone="danger">Needs course</Badge> : null}
      {r.billing_stops_after && !r.stopped ? <Badge>Stops after {formatMonthLong(r.billing_stops_after)}</Badge> : null}
    </span>
  );

  const columns: Column<Row>[] = [
    {
      key: "student",
      header: "Student",
      cell: (r) => (
        <span className="flex min-w-44 flex-col gap-1">
          <span className="flex items-baseline gap-1.5">
            <Link href={profileHref(r.id)} className="font-medium text-gray-900 underline-offset-2 hover:text-primary-700 hover:underline">
              {r.full_name}
            </Link>
            <span className="text-small text-gray-500 tabular">{studentNo(r.student_no)}</span>
          </span>
          {flags(r)}
        </span>
      ),
    },
    { key: "family", header: "Family", cell: (r) => <span className="text-small">{r.family_name ?? "—"}</span> },
    {
      key: "courses",
      header: "Courses",
      cell: (r) => (
        <span className="flex flex-col text-small">
          {(r.courses_label ?? "—").split(", ").map((c) => (
            <span key={c} className="whitespace-nowrap">
              {c}
            </span>
          ))}
        </span>
      ),
    },
    { key: "fee", header: "Monthly fee", align: "right", cell: (r) => (r.on_billing ? formatWon(r.monthly_gross) : "—") },
    {
      key: "discount",
      header: "Discount",
      align: "right",
      cell: (r) => (r.monthly_discount > 0 ? `−${formatWon(r.monthly_discount)}` : "—"),
    },
    { key: "due", header: "Due this month", align: "right", cell: (r) => (r.bill_id ? formatWon(r.due_this_month) : "—") },
    { key: "paid", header: "Paid", align: "right", cell: (r) => (r.bill_id ? formatWon(r.paid_this_month) : "—") },
    {
      key: "balance",
      header: "Balance",
      align: "right",
      cell: (r) =>
        r.bill_id ? (
          <span className={r.balance_this_month > 0 ? "font-medium text-danger-text" : undefined}>{formatWon(r.balance_this_month)}</span>
        ) : (
          "—"
        ),
    },
    { key: "status", header: "Status", cell: statusCell },
    {
      key: "last",
      header: "Last payment",
      cell: (r) => <span className="whitespace-nowrap text-small tabular">{r.last_paid_on ? formatDate(`${r.last_paid_on}T12:00:00+09:00`) : "—"}</span>,
    },
    {
      key: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "right",
      cell: (r) => (
        <span className="flex justify-end gap-1">
          {r.balance_this_month > 0 || r.owed_months > 0 ? (
            <Link href={`/students/${r.id}/billing?pay=1&${from}`} className={buttonClass("secondary", "sm")}>
              <HandCoins aria-hidden="true" className="size-4" />
              Record payment
            </Link>
          ) : null}
          <Link href={profileHref(r.id)} className={buttonClass("ghost", "icon")} aria-label={`Open ${r.full_name}`}>
            <UserRound aria-hidden="true" className="size-4" />
          </Link>
        </span>
      ),
    },
  ];

  const pager = <Pager state={page} total={total} params={params} />;
  const empty = (
    <EmptyState
      icon={Receipt}
      title={filters.q || filters.show ? "No students match." : "No students on billing yet. Billing starts when a course starts."}
      action={
        filters.q || filters.show ? (
          <ButtonLink href="/billing" variant="secondary" size="sm">
            Clear filters
          </ButtonLink>
        ) : undefined
      }
    />
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 rounded-md border border-gray-200 bg-white px-4 py-3 shadow-sm md:flex-row md:items-center md:justify-between md:px-5">
        <p className="text-body text-gray-700">
          {billed > 0 ? (
            <>
              <span className="font-medium text-gray-900">{monthLabel}</span>: {billed} bill{billed === 1 ? "" : "s"} created.
              New courses that start this month are billed automatically.
            </>
          ) : early ? (
            <>
              {monthLabel} bills are created automatically on day {billing.bill_day}. You can create them now.
            </>
          ) : (
            <>
              {monthLabel} bills have not been created yet. The daily job creates them, or create them now.
            </>
          )}
        </p>
        <CreateBillsButton monthLabel={monthLabel} early={early} existing={billed} />
      </div>

      <nav aria-label="Billing filters" className="-mx-4 no-scrollbar overflow-x-auto px-4 lg:mx-0 lg:px-0">
        <ul className="flex min-w-max gap-1.5">
          {BILLING_PILLS.map((p, i) => {
            const active = filters.show === p.value;
            const count = counts[i]?.count ?? 0;
            return (
              <li key={p.value || "all"}>
                <Link
                  href={`/billing${withParams(params, { show: p.value || null, page: null })}`.replace(/\?$/, "")}
                  aria-current={active ? "true" : undefined}
                  scroll={false}
                  className={cn(
                    "inline-flex h-11 items-center gap-1.5 rounded-full border px-3 text-body md:h-8",
                    active
                      ? "border-primary-600 bg-primary-50 font-medium text-primary-700"
                      : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50",
                  )}
                >
                  {p.label}
                  <span className={cn("text-small tabular", active ? "text-primary-700" : "text-gray-500")}>{count}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <FilterBar
          searchLabel="Search students"
          searchPlaceholder="Name, guardian, phone, ID or family"
          searchValue={filters.q}
          keep={{ size: params.size as string | undefined, show: filters.show || undefined }}
        />
        <ExportButton href={exportHref} />
      </div>

      <DataTable caption="Student billing" columns={columns} rows={rows} rowKey={(r) => r.id} empty={empty} footer={pager} />
    </div>
  );
}
