import { CalendarClock, CircleAlert, HandCoins, Receipt, Users, Wallet } from "lucide-react";
import Link from "next/link";
import type { Metadata } from "next";
import { BillStatusBadge, MethodBadge } from "@/components/billing/badges";
import { RemoveFromFamilyButton, StudentFamilyActions } from "@/components/billing/family-controls";
import { RecordPaymentButton } from "@/components/billing/record-payment";
import { BillMenu, PaymentMenu } from "@/components/billing/row-actions";
import { StopBillingButton } from "@/components/billing/student-controls";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import { type Column, DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { KpiCard, KpiGrid } from "@/components/ui/kpi-card";
import { getCurrentAdmin } from "@/lib/auth";
import { formatMonthShort, formatYearMonth } from "@/lib/billing";
import { loadPaymentContext } from "@/lib/billing-server";
import { FAMILY_COLUMNS, type FamilyRow, loadFamilyChoices } from "@/lib/families";
import { formatDate, formatDateTime, formatMonthLong, formatWon } from "@/lib/format";
import type { SearchParams } from "@/lib/pagination";
import type { StudentProfile } from "@/lib/student-profile";
import { createClient } from "@/lib/supabase/server";
import { ProfileShell } from "../profile-shell";

export const metadata: Metadata = { title: "Billing · Student" };

export default function StudentBillingPage({ params, searchParams }: PageProps<"/students/[id]/billing">) {
  return (
    <ProfileShell params={params} searchParams={searchParams} tab="billing">
      {({ profile, isSuperAdmin }) => <Billing profile={profile} isSuperAdmin={isSuperAdmin} searchParams={searchParams} />}
    </ProfileShell>
  );
}

type Bill = {
  id: string;
  bill_month: string;
  charges: number;
  discount: number;
  gross: number;
  paid: number;
  balance: number;
  status: string;
  waived_at: string | null;
  waived_reason: string | null;
};

type Line = {
  bill_id: string;
  kind: "course" | "admission" | "transport";
  label: string;
  standard_amount: number;
  discount_amount: number;
  discount_fund: string | null;
  amount: number;
  waived_at: string | null;
};

type Payment = {
  id: string;
  receipt_no: string;
  kind: "payment" | "refund";
  amount: number;
  paid_on: string;
  method: string;
  reference: string | null;
  note: string | null;
  received_by: string | null;
  received_by_name: string | null;
  months: string[];
  voided_at: string | null;
  void_reason: string | null;
  email_count: number;
  family_id: string | null;
};

const PAYMENT_COLUMNS =
  "id, receipt_no, kind, amount, paid_on, method, reference, note, received_by, received_by_name, months, voided_at, void_reason, email_count, family_id";

const KIND_ORDER = { course: 0, admission: 1, transport: 2 } as const;

async function Billing({
  profile,
  isSuperAdmin,
  searchParams,
}: {
  profile: StudentProfile;
  isSuperAdmin: boolean;
  searchParams: Promise<SearchParams>;
}) {
  const { student: s, month } = profile;
  const supabase = await createClient();
  const [sp, admin, ctx, billsRes, summaryRes, familyRes, choices] = await Promise.all([
    searchParams,
    getCurrentAdmin(),
    loadPaymentContext(supabase),
    supabase
      .from("bill_summary")
      .select("id, bill_month, charges, discount, gross, paid, balance, status, waived_at, waived_reason")
      .eq("student_id", s.id)
      .order("bill_month", { ascending: false }),
    supabase
      .from("student_billing")
      .select("monthly_fee, monthly_discount, on_billing, needs_course, transport_fee_not_set, stopped, last_paid_on")
      .eq("id", s.id)
      .maybeSingle(),
    s.family_id ? supabase.from("family_list").select(FAMILY_COLUMNS).eq("id", s.family_id).maybeSingle() : Promise.resolve({ data: null }),
    s.family_id || s.archived_at ? Promise.resolve(null) : loadFamilyChoices(supabase, s.id),
  ]);
  const bills = (billsRes.data ?? []) as Bill[];
  const summary = summaryRes.data;
  const family = familyRes.data as FamilyRow | null;
  const billIds = bills.map((b) => b.id);

  // The student's own payments, plus family payments that paid any of their months.
  const [{ data: lineData }, { data: allocData }] = await Promise.all([
    billIds.length
      ? supabase
          .from("bill_lines")
          .select("bill_id, kind, label, standard_amount, discount_amount, discount_fund, amount, waived_at")
          .in("bill_id", billIds)
      : Promise.resolve({ data: [] as Line[] }),
    billIds.length
      ? supabase.from("payment_allocations").select("payment_id").in("bill_id", billIds)
      : Promise.resolve({ data: [] as { payment_id: string }[] }),
  ]);
  const familyPaymentIds = [...new Set((allocData ?? []).map((a) => a.payment_id))];
  const { data: paymentData } = await supabase
    .from("payment_list")
    .select(PAYMENT_COLUMNS)
    .or([`student_id.eq.${s.id}`, familyPaymentIds.length ? `id.in.(${familyPaymentIds.join(",")})` : ""].filter(Boolean).join(","))
    .order("paid_on", { ascending: false })
    .order("created_at", { ascending: false });
  const payments = (paymentData ?? []) as Payment[];
  const lines = ((lineData ?? []) as Line[]).sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind]);

  const thisMonth = bills.find((b) => b.bill_month === month) ?? null;
  const open = bills.filter((b) => b.balance > 0).sort((a, b) => a.bill_month.localeCompare(b.bill_month));
  const earlier = open.filter((b) => b.bill_month < month);
  const owedEarlier = earlier.reduce((sum, b) => sum + b.balance, 0);
  const openBills = open.map((b) => ({ id: b.id, month: b.bill_month, balance: b.balance, charges: b.charges, paid: b.paid }));
  const lastBilled = bills[0]?.bill_month ?? null;
  const name = `${s.first_name} ${s.last_name}`;
  const autoOpen = (Array.isArray(sp.pay) ? sp.pay[0] : sp.pay) === "1";

  const paymentProps = {
    studentId: s.id,
    studentName: name,
    bills: openBills,
    methods: ctx.billing.payment_methods,
    admins: ctx.admins,
    currentAdminId: admin.id,
    today: ctx.today,
    hasEmail: Boolean(s.email),
  };

  const billColumns: Column<Bill>[] = [
    {
      key: "month",
      header: "Month",
      cell: (b) => (
        <span className="flex flex-col whitespace-nowrap">
          <span className="font-medium text-gray-900">{formatMonthShort(b.bill_month)}</span>
          {b.bill_month === month ? <span className="text-small text-gray-500">This month</span> : null}
        </span>
      ),
    },
    {
      key: "lines",
      header: "Lines",
      cell: (b) => (
        <ul className="flex min-w-56 flex-col gap-0.5">
          {lines
            .filter((l) => l.bill_id === b.id)
            .map((l, i) => (
              <li key={i} className="flex justify-between gap-4 text-small">
                <span className={l.waived_at ? "text-gray-500 line-through" : "text-gray-700"}>
                  {l.label}
                  {l.discount_amount > 0 ? (
                    <span className="text-gray-500">
                      {" "}
                      (−{formatWon(l.discount_amount)}
                      {l.discount_fund && l.discount_fund !== "not_set" ? `, ${l.discount_fund === "zakat" ? "Zakat" : "Special"}` : ""})
                    </span>
                  ) : null}
                  {l.waived_at ? <span className="ml-1 text-gray-500 no-underline">waived</span> : null}
                </span>
                <span className="text-gray-900 tabular">{formatWon(l.amount)}</span>
              </li>
            ))}
        </ul>
      ),
    },
    { key: "due", header: "Due", align: "right", cell: (b) => formatWon(b.charges) },
    { key: "paid", header: "Paid", align: "right", cell: (b) => formatWon(b.paid) },
    {
      key: "balance",
      header: "Balance",
      align: "right",
      cell: (b) => <span className={b.balance > 0 ? "font-medium text-danger-text" : undefined}>{formatWon(b.balance)}</span>,
    },
    {
      key: "status",
      header: "Status",
      cell: (b) => (
        <span className="flex flex-col items-start gap-0.5">
          <BillStatusBadge status={b.status} />
          {b.waived_reason ? <span className="max-w-48 text-small text-gray-500">{b.waived_reason}</span> : null}
        </span>
      ),
    },
    {
      key: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "right",
      cell: (b) => (
        <span className="flex items-center justify-end gap-1">
          {b.balance > 0 ? (
            <RecordPaymentButton {...paymentProps} billId={b.id} label="Pay" size="sm" variant="secondary" />
          ) : null}
          {isSuperAdmin ? (
            <BillMenu
              bill={{ id: b.id, month: b.bill_month, balance: b.balance, paid: b.paid, waived: Boolean(b.waived_at) }}
              methods={ctx.billing.payment_methods}
              today={ctx.today}
            />
          ) : null}
        </span>
      ),
    },
  ];

  const paymentColumns: Column<Payment>[] = [
    {
      key: "date",
      header: "Date",
      cell: (p) => <span className="whitespace-nowrap tabular">{formatDate(`${p.paid_on}T12:00:00+09:00`)}</span>,
    },
    {
      key: "receipt",
      header: "Receipt",
      cell: (p) => (
        <span className="flex flex-col items-start gap-0.5 whitespace-nowrap">
          <span className={p.voided_at ? "text-gray-500 line-through tabular" : "font-medium text-gray-900 tabular"}>{p.receipt_no}</span>
          {p.kind === "refund" ? <Badge tone="warning">Refund</Badge> : null}
          {p.family_id ? <Badge tone="info">Family payment</Badge> : null}
          {p.voided_at ? (
            <span className="text-small text-danger-text" title={p.void_reason ?? undefined}>
              Voided{p.void_reason ? `: ${p.void_reason}` : ""}
            </span>
          ) : null}
        </span>
      ),
    },
    {
      key: "months",
      header: "Months",
      cell: (p) => <span className="text-small">{p.months.map(formatYearMonth).join(", ") || "—"}</span>,
    },
    {
      key: "amount",
      header: "Amount",
      align: "right",
      cell: (p) => <span className={p.voided_at ? "text-gray-500 line-through" : "font-medium text-gray-900"}>{formatWon(p.amount)}</span>,
    },
    {
      key: "method",
      header: "Method",
      cell: (p) => (
        <span className="flex flex-col items-start gap-0.5">
          <MethodBadge method={p.method} />
          {p.reference ? <span className="text-small text-gray-500">{p.reference}</span> : null}
        </span>
      ),
    },
    { key: "by", header: "Received by", cell: (p) => <span className="whitespace-nowrap text-small">{p.received_by_name ?? "—"}</span> },
    {
      key: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "right",
      cell: (p) => (
        <PaymentMenu
          payment={{
            id: p.id,
            receiptNo: p.receipt_no,
            kind: p.kind,
            amount: p.amount,
            paidOn: p.paid_on,
            method: p.method,
            reference: p.reference,
            note: p.note,
            receivedById: p.received_by,
            voided: Boolean(p.voided_at),
            emailCount: p.email_count,
          }}
          isSuperAdmin={isSuperAdmin}
          methods={ctx.billing.payment_methods}
          admins={ctx.admins}
          today={ctx.today}
          hasEmail={Boolean(s.email)}
        />
      ),
    },
  ];

  const stopPending = s.billing_stops_after !== null && s.billing_stops_after >= month;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-body text-gray-700">
          {summary?.on_billing ? (
            <>
              Monthly fee now <span className="font-semibold text-gray-900 tabular">{formatWon(summary.monthly_fee ?? 0)}</span>
              {(summary.monthly_discount ?? 0) > 0 ? (
                <span className="text-small text-gray-500"> (after a {formatWon(summary.monthly_discount ?? 0)} discount)</span>
              ) : null}
            </>
          ) : (
            "Not on billing: no started course."
          )}
        </p>
        <div className="flex flex-wrap gap-2">
          <StopBillingButton
            studentId={s.id}
            studentName={name}
            currentMonth={month}
            stopsAfter={s.billing_stops_after}
            lastBilledMonth={lastBilled}
          />
          <RecordPaymentButton {...paymentProps} autoOpen={autoOpen} />
        </div>
      </div>

      {summary?.transport_fee_not_set ? (
        <Notice tone="warning">
          Transport fee not set. This student uses school transport without free transport or a monthly amount, so bills
          have no transport line. Set it on the Overview tab.
        </Notice>
      ) : null}
      {summary?.needs_course ? (
        <Notice tone="warning">One enrollment needs a course before it can be billed. Choose it on the Courses tab.</Notice>
      ) : null}
      {s.billing_stops_after ? (
        <Notice tone={stopPending ? "info" : "neutral"}>
          {stopPending ? "Billing stops after " : "Billing stopped after "}
          <span className="font-medium">{formatMonthLong(s.billing_stops_after)}</span>
          {s.billing_stop_reason ? `: ${s.billing_stop_reason}` : "."}
          {s.billing_stop_at ? <span className="text-gray-500"> (set {formatDateTime(s.billing_stop_at)})</span> : null}
        </Notice>
      ) : null}

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-5">
          <div className="flex min-w-0 items-start gap-3">
            <Users aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-gray-500" />
            {family ? (
              <p className="text-body text-gray-700">
                In the family{" "}
                <Link href={`/billing/families/${family.id}`} className="font-medium text-gray-900 hover:text-primary-700 hover:underline">
                  {family.name}
                </Link>{" "}
                with {family.children - 1} other {family.children - 1 === 1 ? "student" : "students"}. Family total{" "}
                <span className="font-medium text-gray-900 tabular">{formatWon(family.monthly_fee)}</span> a month
                {family.balance_this_month + family.owed_earlier > 0 ? (
                  <>
                    , <span className="font-medium text-danger-text tabular">{formatWon(family.balance_this_month + family.owed_earlier)}</span> owed
                  </>
                ) : null}
                .
              </p>
            ) : (
              <p className="text-body text-gray-700">
                Not in a family.
                {choices && (choices.suggestedFamilies.length || choices.siblings.length) ? (
                  <span className="text-gray-500">
                    {" "}
                    {choices.suggestedFamilies.length
                      ? `Suggested: ${choices.suggestedFamilies.map((f) => f.name).join(", ")} (same ${choices.suggestedFamilies[0].matchedOn}).`
                      : `${choices.siblings.length} other ${choices.siblings.length === 1 ? "student has" : "students have"} the same email or phone.`}
                  </span>
                ) : null}
              </p>
            )}
          </div>
          {family ? (
            <RemoveFromFamilyButton studentId={s.id} studentName={name} familyId={family.id} familyName={family.name}>
              Remove from family
            </RemoveFromFamilyButton>
          ) : choices ? (
            <StudentFamilyActions
              student={{ id: s.id, name, studentNo: s.student_no, monthlyFee: choices.ownFee }}
              suggestedFamilies={choices.suggestedFamilies}
              otherFamilies={choices.otherFamilies}
              siblings={choices.siblings}
              contact={{ lastName: s.last_name, email: s.email ?? "", phone: s.phone ?? "" }}
              limit={ctx.billing.family_size_limit}
            />
          ) : null}
        </div>
      </Card>

      <KpiGrid>
        <KpiCard
          compact
          icon={Receipt}
          label={`Due for ${formatMonthLong(month)}`}
          value={thisMonth ? formatWon(thisMonth.charges) : "—"}
          detail={thisMonth ? <BillStatusBadge status={thisMonth.status} /> : "Not billed yet"}
        />
        <KpiCard
          compact
          icon={Wallet}
          label="Balance this month"
          value={formatWon(thisMonth?.balance ?? 0)}
          tone={(thisMonth?.balance ?? 0) > 0 ? "alert" : "default"}
          detail={thisMonth ? `${formatWon(thisMonth.paid)} paid` : undefined}
        />
        <KpiCard
          compact
          icon={CircleAlert}
          label="Owed for earlier months"
          value={formatWon(owedEarlier)}
          tone={owedEarlier > 0 ? "alert" : "default"}
          detail={earlier.length ? `${earlier.length} month${earlier.length === 1 ? "" : "s"}` : "Nothing owed"}
        />
        <KpiCard
          compact
          icon={CalendarClock}
          label="Last payment"
          value={summary?.last_paid_on ? formatDate(`${summary.last_paid_on}T12:00:00+09:00`) : "—"}
        />
      </KpiGrid>

      {earlier.length > 0 ? (
        <Card className="border-danger-text/30">
          <CardHeader
            title="Unpaid earlier months"
            description={`${formatWon(owedEarlier)} owed. ${isSuperAdmin ? "Waive a month from its menu below." : "Only a Super Admin can waive a month."}`}
          />
          <ul className="divide-y divide-gray-200">
            {earlier.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 md:px-5">
                <span className="flex items-center gap-2">
                  <span className="font-medium text-gray-900">{formatMonthLong(b.bill_month)}</span>
                  <BillStatusBadge status={b.status} />
                </span>
                <span className="flex items-center gap-3">
                  <span className="font-medium text-danger-text tabular">{formatWon(b.balance)}</span>
                  <RecordPaymentButton {...paymentProps} billId={b.id} label="Pay" size="sm" variant="secondary" />
                  {isSuperAdmin ? (
                    <BillMenu
                      bill={{ id: b.id, month: b.bill_month, balance: b.balance, paid: b.paid, waived: Boolean(b.waived_at) }}
                      methods={ctx.billing.payment_methods}
                      today={ctx.today}
                    />
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <section aria-labelledby="bills-heading" className="flex flex-col gap-3">
        <h2 id="bills-heading" className="text-h3 text-gray-900">
          Monthly bills
        </h2>
        <DataTable
          caption="Monthly bills"
          columns={billColumns}
          rows={bills}
          rowKey={(b) => b.id}
          empty={
            <EmptyState
              icon={Receipt}
              title={
                summary?.on_billing
                  ? "No bill yet. This month's bill is created on the bill day, or from Billing → Student Billing."
                  : "No bills. Bills start when a course starts."
              }
            />
          }
        />
      </section>

      <section aria-labelledby="payments-heading" className="flex flex-col gap-3">
        <h2 id="payments-heading" className="text-h3 text-gray-900">
          Payments and receipts
        </h2>
        <DataTable
          caption="Payments"
          columns={paymentColumns}
          rows={payments}
          rowKey={(p) => p.id}
          empty={<EmptyState icon={HandCoins} title="No payments recorded yet." />}
        />
      </section>
    </div>
  );
}

function Notice({ tone, children }: { tone: "warning" | "info" | "neutral"; children: React.ReactNode }) {
  const styles = {
    warning: "bg-warning-bg text-warning-text",
    info: "bg-info-bg text-info-text",
    neutral: "bg-gray-100 text-gray-700",
  } as const;
  return <p className={`rounded-sm px-3 py-2.5 text-small ${styles[tone]}`}>{children}</p>;
}
