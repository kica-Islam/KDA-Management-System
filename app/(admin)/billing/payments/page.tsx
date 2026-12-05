import { BadgePercent, Banknote, CircleAlert, Gauge, HandCoins, Home, Receipt, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { MethodBadge } from "@/components/billing/badges";
import { MonthPicker } from "@/components/billing/month-picker";
import { SectionHeader } from "@/components/shell/section-header";
import { Badge } from "@/components/ui/badge";
import { BarList, ChartCard, GroupedBarChart } from "@/components/ui/chart";
import { type Column, DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { ExportButton } from "@/components/ui/export-button";
import { KpiCard, KpiGrid } from "@/components/ui/kpi-card";
import { Pager } from "@/components/ui/pager";
import { addMonths, BILL_STATUS, type BillStatus, formatMonthShort, formatYearMonth, readMonthParam, recentMonths } from "@/lib/billing";
import { formatDate, formatMonthLong, formatWon } from "@/lib/format";
import { readPage, type SearchParams, withParams } from "@/lib/pagination";
import { currentMonth } from "@/lib/student-profile";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Payments · Billing" };

export default function PaymentsPage({ searchParams }: PageProps<"/billing/payments">) {
  return (
    <div className="flex flex-col gap-5">
      <SectionHeader
        sectionSlug="billing"
        title="Payments"
        subtitle="Money collected and billed, month by month. Voided payments are left out of every total."
      />
      <Suspense fallback={<div className="h-[720px] animate-pulse rounded-md bg-gray-100" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const CHART_MONTHS = 12;

function monthEnd(month: string): string {
  return addMonths(month, 1);
}

type PaymentRow = {
  id: string;
  receipt_no: string;
  kind: "payment" | "refund";
  amount: number;
  paid_on: string;
  method: string;
  payer_name: string | null;
  student_id: string | null;
  student_no: number | null;
  received_by_name: string | null;
  months: string[];
  voided_at: string | null;
};

async function Content({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [params, supabase] = await Promise.all([searchParams, createClient()]);
  const current = currentMonth();
  const month = readMonthParam(params.month, current);
  const next = monthEnd(month);
  const start = addMonths(month, -(CHART_MONTHS - 1));
  const page = readPage(params);

  const [billsRes, paymentsRes, ledgerRes, tableRes] = await Promise.all([
    supabase
      .from("bill_summary")
      .select("student_id, bill_month, charges, paid, balance, status, waived_at")
      .gte("bill_month", start)
      .lt("bill_month", next),
    supabase.from("payment_list").select("amount, paid_on, method").is("voided_at", null).gte("paid_on", start).lt("paid_on", next),
    supabase.from("discount_ledger").select("amount, fund, student_id").eq("month", month),
    supabase
      .from("payment_list")
      .select("id, receipt_no, kind, amount, paid_on, method, payer_name, student_id, student_no, received_by_name, months, voided_at", {
        count: "exact",
      })
      .gte("paid_on", month)
      .lt("paid_on", next)
      .order("paid_on", { ascending: false })
      .order("created_at", { ascending: false })
      .range(page.from, page.to),
  ]);
  const bills = billsRes.data ?? [];
  const payments = paymentsRes.data ?? [];
  const thisMonthBills = bills.filter((b) => b.bill_month === month);
  const { data: outstandingRows } = await supabase.from("bill_summary").select("balance").lt("bill_month", next).gt("balance", 0);

  const studentIds = [...new Set(thisMonthBills.map((b) => b.student_id).filter((x): x is string => Boolean(x)))];
  const { data: familyRows } = studentIds.length
    ? await supabase.from("students").select("id, family_id").in("id", studentIds)
    : { data: [] as { id: string; family_id: string | null }[] };

  // KPIs for the chosen month.
  const inMonth = (d: string | null) => Boolean(d && d >= month && d < next);
  const collected = payments.filter((p) => inMonth(p.paid_on)).reduce((s, p) => s + (p.amount ?? 0), 0);
  const billed = thisMonthBills.filter((b) => !b.waived_at).reduce((s, b) => s + (b.charges ?? 0), 0);
  const paidOnBills = thisMonthBills.filter((b) => !b.waived_at).reduce((s, b) => s + (b.paid ?? 0), 0);
  const outstanding = (outstandingRows ?? []).reduce((s, b) => s + (b.balance ?? 0), 0);
  const rate = billed > 0 ? Math.round((Math.min(paidOnBills, billed) / billed) * 100) : null;
  const families = new Set((familyRows ?? []).map((f) => f.family_id ?? `student:${f.id}`)).size;
  const discounts = (ledgerRes.data ?? []).reduce((s, d) => s + d.amount, 0);
  const zakat = (ledgerRes.data ?? []).filter((d) => d.fund === "zakat").reduce((s, d) => s + d.amount, 0);

  // Collected vs billed per month.
  const months = Array.from({ length: CHART_MONTHS }, (_, i) => addMonths(start, i));
  const billedBy = months.map((m) =>
    bills.filter((b) => b.bill_month === m && !b.waived_at).reduce((s, b) => s + (b.charges ?? 0), 0),
  );
  const collectedBy = months.map((m) =>
    payments.filter((p) => p.paid_on && p.paid_on >= m && p.paid_on < monthEnd(m)).reduce((s, p) => s + (p.amount ?? 0), 0),
  );

  // By method (this month).
  const methodMap = new Map<string, { amount: number; count: number }>();
  for (const p of payments.filter((x) => inMonth(x.paid_on))) {
    const key = p.method ?? "—";
    const row = methodMap.get(key) ?? { amount: 0, count: 0 };
    row.amount += p.amount ?? 0;
    row.count += 1;
    methodMap.set(key, row);
  }
  const methods = [...methodMap.entries()].sort((a, b) => b[1].amount - a[1].amount);

  // Billing status of students (this month's bills).
  const statusOrder: BillStatus[] = ["paid", "partly_paid", "unpaid", "waived", "scholarship"];
  const statusCounts = statusOrder.map((s) => ({ status: s, count: thisMonthBills.filter((b) => b.status === s).length }));

  const tableRows = (tableRes.data ?? []) as PaymentRow[];
  const total = tableRes.count ?? 0;
  const here = `/billing/payments${withParams(params, {}).replace(/^\?$/, "")}`;
  const exportParams = withParams(params, { page: null, size: null, month: month.slice(0, 7) });
  const monthLabel = formatMonthLong(month);

  const columns: Column<PaymentRow>[] = [
    { key: "date", header: "Date", cell: (p) => <span className="whitespace-nowrap tabular">{formatDate(`${p.paid_on}T12:00:00+09:00`)}</span> },
    {
      key: "receipt",
      header: "Receipt no.",
      cell: (p) => (
        <span className="flex flex-wrap items-center gap-1.5 whitespace-nowrap">
          <Link
            href={`/billing/receipts/${p.id}?from=${encodeURIComponent(here)}`}
            className={p.voided_at ? "text-gray-500 line-through tabular hover:underline" : "font-medium text-gray-900 tabular hover:text-primary-700 hover:underline"}
          >
            {p.receipt_no}
          </Link>
          {p.kind === "refund" ? <Badge tone="warning">Refund</Badge> : null}
          {p.voided_at ? <Badge tone="danger">Voided</Badge> : null}
        </span>
      ),
    },
    {
      key: "payer",
      header: "Student / family",
      cell: (p) =>
        p.student_id ? (
          <Link href={`/students/${p.student_id}/billing?from=${encodeURIComponent(here)}`} className="whitespace-nowrap text-gray-900 hover:text-primary-700 hover:underline">
            {p.payer_name}
          </Link>
        ) : (
          <span className="whitespace-nowrap">{p.payer_name}</span>
        ),
    },
    { key: "months", header: "Month(s)", cell: (p) => <span className="text-small">{p.months.map(formatYearMonth).join(", ") || "—"}</span> },
    {
      key: "amount",
      header: "Amount",
      align: "right",
      cell: (p) => <span className={p.voided_at ? "text-gray-500 line-through" : "font-medium text-gray-900"}>{formatWon(p.amount)}</span>,
    },
    { key: "method", header: "Method", cell: (p) => <MethodBadge method={p.method} /> },
    { key: "by", header: "Received by", cell: (p) => <span className="whitespace-nowrap text-small">{p.received_by_name ?? "—"}</span> },
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <MonthPicker months={recentMonths(current, 24)} value={month} />
        <ExportButton href={`/billing/payments/export${exportParams}`} label="Export payments" />
      </div>

      <KpiGrid>
        <KpiCard icon={HandCoins} label={`Collected in ${monthLabel}`} value={formatWon(collected)} detail="Payments less refunds, by payment date" />
        <KpiCard icon={Receipt} label={`Billed for ${monthLabel}`} value={formatWon(billed)} detail={`${thisMonthBills.length} bill${thisMonthBills.length === 1 ? "" : "s"}`} />
        <KpiCard
          icon={CircleAlert}
          label="Outstanding"
          value={formatWon(outstanding)}
          tone={outstanding > 0 ? "alert" : "default"}
          detail={`All months up to ${formatMonthShort(month)}`}
        />
        <KpiCard
          icon={Gauge}
          label="Collection rate"
          value={rate === null ? "—" : `${rate}%`}
          detail={billed > 0 ? `${formatWon(paidOnBills)} of ${monthLabel} bills paid` : "Nothing billed"}
        />
        <KpiCard icon={Users} label="Students on billing" value={studentIds.length} detail={`Billed for ${monthLabel}`} />
        <KpiCard icon={Home} label="Families on billing" value={families} detail="A student with no family counts as one" />
        <KpiCard icon={Banknote} label="Average per family" value={families > 0 ? formatWon(Math.round(billed / families)) : "—"} />
        <KpiCard
          icon={BadgePercent}
          label="Discounts given"
          value={formatWon(discounts)}
          detail={discounts > 0 ? `Zakat ${formatWon(zakat)} · other ${formatWon(discounts - zakat)}` : `For ${monthLabel}`}
        />
      </KpiGrid>

      <ChartCard
        title="Collected vs. billed"
        description={`Last ${CHART_MONTHS} months to ${monthLabel}. Hover a bar for its amount.`}
        table={{
          headers: ["Month", "Billed", "Collected"],
          numeric: [false, true, true],
          rows: months.map((m, i) => [formatMonthShort(m), formatWon(billedBy[i]), formatWon(collectedBy[i])]),
        }}
      >
        <GroupedBarChart
          categories={months.map((m) => formatMonthShort(m).split(" ")[0])}
          series={[
            { name: "Billed", values: billedBy },
            { name: "Collected", values: collectedBy },
          ]}
          unit="won"
        />
      </ChartCard>

      <div className="grid gap-5 lg:grid-cols-2">
        <ChartCard
          title="Collected by method"
          description={monthLabel}
          table={{
            headers: ["Method", "Amount", "Payments"],
            numeric: [false, true, true],
            rows: methods.map(([m, v]) => [m, formatWon(v.amount), v.count]),
          }}
        >
          <BarList
            items={methods.map(([m, v]) => ({ label: m, value: v.amount, detail: `${v.count} payment${v.count === 1 ? "" : "s"}` }))}
            unit="won"
            empty="No payments this month."
          />
        </ChartCard>
        <ChartCard
          title="Billing status of students"
          description={`${monthLabel} bills`}
          table={{
            headers: ["Status", "Students"],
            numeric: [false, true],
            rows: statusCounts.map((s) => [BILL_STATUS[s.status].label, s.count]),
          }}
        >
          <BarList
            items={statusCounts.map((s) => ({ label: BILL_STATUS[s.status].label, value: s.count }))}
            unit="count"
            empty="No bills this month."
          />
        </ChartCard>
      </div>

      <section aria-labelledby="month-payments" className="flex flex-col gap-3">
        <h2 id="month-payments" className="text-h3 text-gray-900">
          Payments in {monthLabel}
        </h2>
        <DataTable
          caption={`Payments in ${monthLabel}`}
          columns={columns}
          rows={tableRows}
          rowKey={(p) => p.id}
          empty={<EmptyState icon={HandCoins} title={`No payments recorded in ${monthLabel}.`} />}
          footer={<Pager state={page} total={total} params={params} />}
        />
      </section>
    </div>
  );
}
