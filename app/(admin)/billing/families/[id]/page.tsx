import { ArrowLeft, CircleAlert, HandCoins, Receipt, Users, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BillStatusBadge, MethodBadge } from "@/components/billing/badges";
import {
  AddChildButton,
  DeleteFamilyButton,
  EditFamilyButton,
  RemoveFromFamilyButton,
  type StudentOption,
} from "@/components/billing/family-controls";
import { RecordPaymentButton } from "@/components/billing/record-payment";
import { PaymentMenu } from "@/components/billing/row-actions";
import { Badge } from "@/components/ui/badge";
import { type Column, DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { KpiCard, KpiGrid } from "@/components/ui/kpi-card";
import { getCurrentAdmin } from "@/lib/auth";
import { formatMonthShort, formatYearMonth, UUID_RE } from "@/lib/billing";
import { loadPaymentContext } from "@/lib/billing-server";
import { FAMILY_COLUMNS, type FamilyRow, toFamilyOption } from "@/lib/families";
import { formatDate, formatWon } from "@/lib/format";
import { formatPhone } from "@/lib/phone";
import { currentMonth } from "@/lib/student-profile";
import { safeReturnPath, studentNo } from "@/lib/students";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Family · Billing" };

export default function FamilyPage({ params, searchParams }: PageProps<"/billing/families/[id]">) {
  return (
    <Suspense fallback={<div className="h-[640px] animate-pulse rounded-md bg-gray-100" />}>
      <Family params={params} searchParams={searchParams} />
    </Suspense>
  );
}

type Child = {
  id: string;
  student_no: number;
  full_name: string;
  email: string | null;
  courses_label: string | null;
  on_billing: boolean;
  monthly_fee: number;
  bill_status: string | null;
  due_this_month: number;
  balance_this_month: number;
  owed_earlier: number;
  owed_months: number;
  stopped: boolean;
  archived_at: string | null;
};

type OpenBill = { id: string; student_id: string; bill_month: string; charges: number; paid: number; balance: number; status: string };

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
  payer_name: string | null;
  family_id: string | null;
  months: string[];
  voided_at: string | null;
  email_count: number;
};

const digits = (s: string | null | undefined) => (s ?? "").replace(/\D/g, "");

async function Family({
  params,
  searchParams,
}: {
  params: PageProps<"/billing/families/[id]">["params"];
  searchParams: PageProps<"/billing/families/[id]">["searchParams"];
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  if (!UUID_RE.test(id)) notFound();
  const supabase = await createClient();
  const [admin, ctx, familyRes, childRes] = await Promise.all([
    getCurrentAdmin(),
    loadPaymentContext(supabase),
    supabase.from("family_list").select(FAMILY_COLUMNS).eq("id", id).maybeSingle(),
    supabase
      .from("student_billing")
      .select(
        "id, student_no, full_name, email, courses_label, on_billing, monthly_fee, bill_status, due_this_month, balance_this_month, owed_earlier, owed_months, stopped, archived_at",
      )
      .eq("family_id", id)
      .order("student_no"),
  ]);
  const family = familyRes.data as FamilyRow | null;
  if (!family) notFound();
  const children = (childRes.data ?? []) as Child[];
  const childIds = children.map((c) => c.id);
  const month = currentMonth();

  const [billsRes, paymentsRes, candidatesRes] = await Promise.all([
    childIds.length
      ? supabase
          .from("bill_summary")
          .select("id, student_id, bill_month, charges, paid, balance, status")
          .in("student_id", childIds)
          .gt("balance", 0)
          .order("bill_month")
      : Promise.resolve({ data: [] as OpenBill[] }),
    supabase
      .from("payment_list")
      .select("id, receipt_no, kind, amount, paid_on, method, reference, note, received_by, received_by_name, payer_name, family_id, months, voided_at, email_count")
      .or([`family_id.eq.${id}`, childIds.length ? `student_id.in.(${childIds.join(",")})` : ""].filter(Boolean).join(","))
      .order("paid_on", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("student_billing")
      .select("id, student_no, full_name, email, phone, monthly_fee, on_billing")
      .is("family_id", null)
      .is("archived_at", null)
      .order("full_name")
      .limit(1000),
  ]);
  const names = new Map(children.map((c) => [c.id, c.full_name]));
  const open = ((billsRes.data ?? []) as OpenBill[]).sort(
    (a, b) => a.bill_month.localeCompare(b.bill_month) || (names.get(a.student_id) ?? "").localeCompare(names.get(b.student_id) ?? ""),
  );
  const payments = (paymentsRes.data ?? []) as Payment[];

  // Suggested children: the same email or phone as the family or a child in it.
  const emails = new Set([family.email, ...children.map((c) => c.email)].filter((x): x is string => Boolean(x)).map((e) => e.toLowerCase()));
  const phones = new Set([digits(family.phone)].filter((p) => p.length >= 7));
  const { data: childPhones } = childIds.length
    ? await supabase.from("students").select("phone").in("id", childIds)
    : { data: [] as { phone: string }[] };
  for (const c of childPhones ?? []) if (digits(c.phone).length >= 7) phones.add(digits(c.phone));
  const candidates: StudentOption[] = (candidatesRes.data ?? [])
    .map((c) => {
      const byEmail = c.email && emails.has(c.email.toLowerCase());
      const byPhone = phones.has(digits(c.phone));
      return {
        id: c.id as string,
        name: c.full_name ?? "",
        studentNo: c.student_no ?? 0,
        monthlyFee: c.on_billing ? (c.monthly_fee ?? 0) : 0,
        matchedOn: byEmail ? "email" : byPhone ? "phone" : undefined,
      };
    })
    .sort((a, b) => Number(Boolean(b.matchedOn)) - Number(Boolean(a.matchedOn)) || a.name.localeCompare(b.name));

  const fromRaw = Array.isArray(sp.from) ? sp.from[0] : sp.from;
  const back = safeReturnPath(fromRaw ?? "", "/billing/families");
  const autoOpen = (Array.isArray(sp.pay) ? sp.pay[0] : sp.pay) === "1";
  const owed = family.balance_this_month + family.owed_earlier;
  const hasEmail = Boolean(family.email || children.some((c) => c.email));
  const here = `from=${encodeURIComponent(`/billing/families/${id}`)}`;

  const childColumns: Column<Child>[] = [
    {
      key: "student",
      header: "Student",
      cell: (c) => (
        <span className="flex min-w-40 flex-col">
          <span className="flex items-baseline gap-1.5">
            <Link href={`/students/${c.id}/billing?${here}`} className="font-medium text-gray-900 hover:text-primary-700 hover:underline">
              {c.full_name}
            </Link>
            <span className="text-small text-gray-500 tabular">{studentNo(c.student_no)}</span>
          </span>
          <span className="text-small text-gray-500">{c.courses_label ?? "No course"}</span>
        </span>
      ),
    },
    {
      key: "fee",
      header: "Monthly fee",
      align: "right",
      cell: (c) =>
        c.archived_at ? <Badge>Archived</Badge> : c.stopped ? <Badge>Billing stopped</Badge> : c.on_billing ? formatWon(c.monthly_fee) : "—",
    },
    { key: "due", header: "Due this month", align: "right", cell: (c) => formatWon(c.due_this_month) },
    {
      key: "status",
      header: "This month",
      cell: (c) => (c.bill_status ? <BillStatusBadge status={c.bill_status} /> : <span className="text-small text-gray-500">Not billed</span>),
    },
    {
      key: "balance",
      header: "Balance",
      align: "right",
      cell: (c) => (
        <span className={c.balance_this_month + c.owed_earlier > 0 ? "font-medium text-danger-text" : undefined}>
          {formatWon(c.balance_this_month + c.owed_earlier)}
        </span>
      ),
    },
    {
      key: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "right",
      cell: (c) => <RemoveFromFamilyButton studentId={c.id} studentName={c.full_name} familyId={family.id} familyName={family.name} />,
    },
  ];

  const billColumns: Column<OpenBill>[] = [
    { key: "student", header: "Student", cell: (b) => names.get(b.student_id) ?? "" },
    {
      key: "month",
      header: "Month",
      cell: (b) => (
        <span className="whitespace-nowrap">
          {formatMonthShort(b.bill_month)}
          {b.bill_month === month ? <span className="text-small text-gray-500"> · this month</span> : null}
        </span>
      ),
    },
    { key: "due", header: "Due", align: "right", cell: (b) => formatWon(b.charges) },
    { key: "paid", header: "Paid", align: "right", cell: (b) => formatWon(b.paid) },
    { key: "balance", header: "Balance", align: "right", cell: (b) => <span className="font-medium text-danger-text">{formatWon(b.balance)}</span> },
    { key: "status", header: "Status", cell: (b) => <BillStatusBadge status={b.status} /> },
  ];

  const paymentColumns: Column<Payment>[] = [
    { key: "date", header: "Date", cell: (p) => <span className="whitespace-nowrap tabular">{formatDate(`${p.paid_on}T12:00:00+09:00`)}</span> },
    {
      key: "receipt",
      header: "Receipt",
      cell: (p) => (
        <span className="flex flex-col items-start gap-0.5 whitespace-nowrap">
          <span className={p.voided_at ? "text-gray-500 line-through tabular" : "font-medium text-gray-900 tabular"}>{p.receipt_no}</span>
          {p.kind === "refund" ? <Badge tone="warning">Refund</Badge> : null}
          {p.voided_at ? <span className="text-small text-danger-text">Voided</span> : null}
        </span>
      ),
    },
    {
      key: "payer",
      header: "Paid for",
      cell: (p) => (p.family_id ? <Badge tone="info">Whole family</Badge> : <span className="text-small">{p.payer_name}</span>),
    },
    { key: "months", header: "Months", cell: (p) => <span className="text-small">{p.months.map(formatYearMonth).join(", ") || "—"}</span> },
    {
      key: "amount",
      header: "Amount",
      align: "right",
      cell: (p) => <span className={p.voided_at ? "text-gray-500 line-through" : "font-medium text-gray-900"}>{formatWon(p.amount)}</span>,
    },
    { key: "method", header: "Method", cell: (p) => <MethodBadge method={p.method} /> },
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
          isSuperAdmin={admin.isSuperAdmin}
          methods={ctx.billing.payment_methods}
          admins={ctx.admins}
          today={ctx.today}
          hasEmail={hasEmail}
        />
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <div>
        <Link
          href={back}
          className="-ml-2 inline-flex h-9 items-center gap-1.5 rounded-sm px-2 text-body text-gray-600 hover:bg-gray-100 hover:text-gray-900"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          Back
        </Link>
      </div>
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <p className="text-small text-gray-500">Family</p>
          <h1 className="text-h1 text-balance text-gray-900">{family.name}</h1>
          <p className="mt-1 text-small text-gray-500">
            {[family.email, family.phone ? formatPhone(family.phone) : null].filter(Boolean).join(" · ") || "No family contact saved."}
            {family.note ? ` · ${family.note}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <EditFamilyButton
            familyId={family.id}
            initial={{ name: family.name, email: family.email ?? "", phone: family.phone ?? "", note: family.note ?? "" }}
          />
          <AddChildButton family={toFamilyOption(family)} candidates={candidates} limit={ctx.billing.family_size_limit} />
          {admin.isSuperAdmin && children.length === 0 && payments.length === 0 ? (
            <DeleteFamilyButton familyId={family.id} name={family.name} />
          ) : null}
          <RecordPaymentButton
            studentId=""
            familyId={family.id}
            studentName={family.name}
            bills={open.map((b) => ({ id: b.id, month: b.bill_month, balance: b.balance, charges: b.charges, paid: b.paid, who: names.get(b.student_id) }))}
            methods={ctx.billing.payment_methods}
            admins={ctx.admins}
            currentAdminId={admin.id}
            today={ctx.today}
            hasEmail={hasEmail}
            autoOpen={autoOpen}
            label="Record family payment"
          />
        </div>
      </div>

      <KpiGrid>
        <KpiCard compact icon={Users} label="Students" value={family.children} detail={`Limit ${ctx.billing.family_size_limit}`} />
        <KpiCard compact icon={Wallet} label="Monthly total" value={formatWon(family.monthly_fee)} />
        <KpiCard
          compact
          icon={Receipt}
          label="This month"
          value={formatWon(family.due_this_month)}
          detail={`${formatWon(family.paid_this_month)} paid`}
        />
        <KpiCard
          compact
          icon={CircleAlert}
          label="Owed in all"
          value={formatWon(owed)}
          tone={owed > 0 ? "alert" : "default"}
          detail={family.owed_earlier > 0 ? `${formatWon(family.owed_earlier)} from earlier months` : "Nothing from earlier months"}
        />
      </KpiGrid>

      <section aria-labelledby="children-heading" className="flex flex-col gap-3">
        <h2 id="children-heading" className="text-h3 text-gray-900">
          Students
        </h2>
        <DataTable
          caption="Students in the family"
          columns={childColumns}
          rows={children}
          rowKey={(c) => c.id}
          empty={<EmptyState icon={Users} title="No students in this family. Add one with Add student." />}
        />
      </section>

      <section aria-labelledby="open-heading" className="flex flex-col gap-3">
        <h2 id="open-heading" className="text-h3 text-gray-900">
          Unpaid months
        </h2>
        <DataTable
          caption="Unpaid months for the family"
          columns={billColumns}
          rows={open}
          rowKey={(b) => b.id}
          empty={<EmptyState icon={HandCoins} title="Nothing owed. Every month is paid, waived or a scholarship." />}
        />
        {open.length > 1 ? (
          <p className="text-small text-gray-500">A family payment is split over the chosen months, oldest month first.</p>
        ) : null}
      </section>

      <section aria-labelledby="payments-heading" className="flex flex-col gap-3">
        <h2 id="payments-heading" className="text-h3 text-gray-900">
          Payments
        </h2>
        <DataTable
          caption="Payments for the family"
          columns={paymentColumns}
          rows={payments}
          rowKey={(p) => p.id}
          empty={<EmptyState icon={HandCoins} title="No payments yet." />}
        />
      </section>
    </div>
  );
}
