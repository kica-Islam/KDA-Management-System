import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { findCurrentAdmin } from "@/lib/auth";
import { addMonths, billStatus } from "@/lib/billing";
import { FUND_LABEL, ledgerTotals, loadAgreedWithoutFund, loadLedger, totalsByMonth } from "@/lib/discounts";
import { REFERRALS } from "@/lib/enrollment";
import { formatWon } from "@/lib/format";
import { type MonthRange, monthEnd, monthsIn, rangeLabel } from "@/lib/period";
import { CREATED_VIA, statusMeta, type StudentStatus } from "@/lib/students";
import type { Database } from "@/lib/supabase/database.types";
import { attendanceRate, EMPLOYMENT, emptyCounts, type MarkCounts, serviceLength } from "@/lib/teaching";

type Client = SupabaseClient<Database>;

// ---------------------------------------------------------------------------
// The shape every report returns: a few headline numbers and one or more
// tables. The page, the printable view and the CSV/Excel export all read it.
// ---------------------------------------------------------------------------
export type CellValue = string | number | boolean | null;
export type ColumnKind = "text" | "won" | "int" | "percent" | "month" | "date" | "bill_status" | "method" | "student";

export type ReportColumn = { key: string; label: string; kind?: ColumnKind; width?: number };
/** `_href` (optional) links the "student" column; `_muted` greys a row (voided payments). */
export type ReportRow = Record<string, CellValue | undefined> & { _href?: string | null; _muted?: boolean };

export type ReportTable = {
  id: string;
  title: string;
  description?: string;
  columns: ReportColumn[];
  rows: ReportRow[];
  totals?: ReportRow;
  empty: string;
  /** The main table is paged on screen; the others are short summaries. */
  paged?: boolean;
};

export type ReportKpi = { label: string; value: string; detail?: string; alert?: boolean };
export type ReportData = { kpis: ReportKpi[]; tables: ReportTable[] };

export type ReportDef = {
  slug: string;
  title: string;
  subtitle: string;
  /** Months offered by default: "current" (this month) or "year" (January to now). */
  defaultFrom: "current" | "year" | "two_years";
  /** A snapshot (no period), e.g. students not set up today. */
  snapshot?: boolean;
  load: (supabase: Client, range: MonthRange, current: string) => Promise<ReportData>;
};

const won = (n: number) => formatWon(n);
const sum = <T>(rows: T[], f: (r: T) => number) => rows.reduce((s, r) => s + f(r), 0);
const studentHref = (id: string, tab = "billing") => `/students/${id}/${tab}`;

type StudentInfo = {
  id: string;
  student_no: number;
  first_name: string;
  last_name: string;
  status: StudentStatus;
  family_id: string | null;
  archived_at: string | null;
  registered_at: string;
  guardian_name: string | null;
};

async function studentsById(supabase: Client, ids: string[]) {
  const map = new Map<string, StudentInfo & { family: string | null }>();
  if (ids.length === 0) return map;
  const { data } = await supabase
    .from("students")
    .select("id, student_no, first_name, last_name, status, family_id, archived_at, registered_at, guardian_name, families(name)")
    .in("id", ids);
  for (const s of data ?? []) {
    const fam = s.families as unknown as { name: string } | null;
    map.set(s.id, { ...(s as unknown as StudentInfo), family: fam?.name ?? null });
  }
  return map;
}

const statusLabel = (s: { status: StudentStatus; archived_at: string | null }) =>
  s.archived_at ? "Archived" : statusMeta(s.status).label;

type BillRow = {
  id: string;
  student_id: string;
  bill_month: string;
  gross: number;
  discount: number;
  charges: number;
  paid: number;
  balance: number;
  status: string;
};

async function billsIn(supabase: Client, range: MonthRange, onlyOwed = false): Promise<BillRow[]> {
  let q = supabase
    .from("bill_summary")
    .select("id, student_id, bill_month, gross, discount, charges, paid, balance, status")
    .gte("bill_month", range.from)
    .lte("bill_month", range.to);
  if (onlyOwed) q = q.gt("balance", 0);
  const { data } = await q.order("bill_month").limit(20000);
  return (data ?? []) as BillRow[];
}

type PaymentRow = {
  id: string;
  receipt_no: string;
  kind: "payment" | "refund";
  amount: number;
  paid_on: string;
  method: string;
  reference: string | null;
  received_by_name: string | null;
  payer_name: string | null;
  student_id: string | null;
  family_id: string | null;
  months: string[];
  voided_at: string | null;
};

async function paymentsIn(supabase: Client, range: MonthRange): Promise<PaymentRow[]> {
  const { data } = await supabase
    .from("payment_list")
    .select("id, receipt_no, kind, amount, paid_on, method, reference, received_by_name, payer_name, student_id, family_id, months, voided_at")
    .gte("paid_on", range.from)
    .lte("paid_on", monthEnd(range.to))
    .order("paid_on")
    .order("created_at")
    .limit(20000);
  return (data ?? []) as PaymentRow[];
}

const PAYMENT_COLUMNS: ReportColumn[] = [
  { key: "date", label: "Date", kind: "date", width: 11 },
  { key: "receipt", label: "Receipt", width: 15 },
  { key: "payer", label: "Paid by", width: 24 },
  { key: "months", label: "Months", width: 18 },
  { key: "kind", label: "Kind", width: 9 },
  { key: "method", label: "Method", kind: "method", width: 14 },
  { key: "reference", label: "Reference", width: 16 },
  { key: "by", label: "Received by", width: 18 },
  { key: "amount", label: "Amount", kind: "won", width: 14 },
];

function paymentRow(p: PaymentRow): ReportRow {
  return {
    date: p.paid_on,
    receipt: p.voided_at ? `${p.receipt_no} (voided)` : p.receipt_no,
    payer: p.family_id ? `${p.payer_name ?? ""} (family)` : (p.payer_name ?? ""),
    months: p.months.join(", "),
    kind: p.kind === "refund" ? "Refund" : "Payment",
    method: p.method,
    reference: p.reference,
    by: p.received_by_name,
    amount: p.amount,
    _href: `/billing/receipts/${p.id}`,
    _muted: Boolean(p.voided_at),
  };
}

// ---------------------------------------------------------------------------
// Reports (spec 10)
// ---------------------------------------------------------------------------
const students: ReportDef = {
  slug: "",
  title: "Students",
  subtitle: "Every billed student in the period, with fee, discount, family, status and dates.",
  defaultFrom: "current",
  async load(supabase, range) {
    const bills = await billsIn(supabase, range);
    const ids = [...new Set(bills.map((b) => b.student_id))];
    const [info, { data: billing }] = await Promise.all([
      studentsById(supabase, ids),
      ids.length
        ? supabase.from("student_billing").select("id, courses_label").in("id", ids)
        : Promise.resolve({ data: [] as { id: string; courses_label: string | null }[] }),
    ]);
    const courses = new Map((billing ?? []).map((b) => [b.id as string, b.courses_label]));
    const rows: ReportRow[] = ids
      .map((id) => {
        const s = info.get(id);
        const mine = bills.filter((b) => b.student_id === id);
        return {
          no: s?.student_no ?? null,
          student: s ? `${s.first_name} ${s.last_name}` : "",
          family: s?.family ?? null,
          status: s ? statusLabel(s) : "",
          courses: courses.get(id) ?? null,
          registered: s?.registered_at.slice(0, 10) ?? null,
          first: mine[0]?.bill_month ?? null,
          last: mine[mine.length - 1]?.bill_month ?? null,
          months: mine.length,
          gross: sum(mine, (b) => b.gross),
          discount: sum(mine, (b) => b.discount),
          billed: sum(mine, (b) => b.charges),
          paid: sum(mine, (b) => b.paid),
          balance: sum(mine, (b) => b.balance),
          _href: studentHref(id),
        };
      })
      .sort((a, b) => String(a.student).localeCompare(String(b.student)));
    const t = (k: string) => sum(rows, (r) => Number(r[k] ?? 0));
    return {
      kpis: [
        { label: "Students billed", value: String(rows.length) },
        { label: "Billed", value: won(t("billed")), detail: `${won(t("discount"))} in discounts` },
        { label: "Paid", value: won(t("paid")) },
        { label: "Still owed", value: won(t("balance")), alert: t("balance") > 0 },
      ],
      tables: [
        {
          id: "students",
          title: "Billed students",
          paged: true,
          empty: `No student was billed in ${rangeLabel(range)}.`,
          columns: [
            { key: "no", label: "ID", kind: "int", width: 8 },
            { key: "student", label: "Student", kind: "student", width: 24 },
            { key: "family", label: "Family", width: 18 },
            { key: "status", label: "Status", width: 12 },
            { key: "courses", label: "Courses", width: 28 },
            { key: "registered", label: "Registered", kind: "date", width: 11 },
            { key: "first", label: "First billed", kind: "month", width: 11 },
            { key: "last", label: "Last billed", kind: "month", width: 11 },
            { key: "gross", label: "Standard", kind: "won", width: 13 },
            { key: "discount", label: "Discount", kind: "won", width: 13 },
            { key: "billed", label: "Billed", kind: "won", width: 13 },
            { key: "paid", label: "Paid", kind: "won", width: 13 },
            { key: "balance", label: "Balance", kind: "won", width: 13 },
          ],
          rows,
          totals: {
            student: "Total",
            gross: t("gross"),
            discount: t("discount"),
            billed: t("billed"),
            paid: t("paid"),
            balance: t("balance"),
          },
        },
      ],
    };
  },
};

const admission: ReportDef = {
  slug: "admission",
  title: "Admission",
  subtitle: "Admission fees billed, paid, unpaid and waived, and the books and bags still to hand over.",
  defaultFrom: "year",
  async load(supabase, range) {
    const [{ data: lineData }, { data: handData }] = await Promise.all([
      supabase
        .from("bill_lines")
        .select("id, bill_id, label, amount, waived_at, monthly_bills!inner(bill_month, student_id, waived_at)")
        .eq("kind", "admission")
        .gte("monthly_bills.bill_month", range.from)
        .lte("monthly_bills.bill_month", range.to)
        .limit(5000),
      supabase
        .from("enrollments")
        .select("id, student_id, admission_status, books_given_on, bag_given_on, courses(name), students!inner(archived_at, status)")
        .in("admission_status", ["due", "billed", "waived"])
        .or("books_given_on.is.null,bag_given_on.is.null")
        .is("students.archived_at", null)
        .limit(2000),
    ]);
    const lines = (lineData ?? []).map((l) => {
      const b = l.monthly_bills as unknown as { bill_month: string; student_id: string; waived_at: string | null };
      return { id: l.id, billId: l.bill_id, label: l.label, amount: l.amount, waived: Boolean(l.waived_at || b.waived_at), month: b.bill_month, studentId: b.student_id };
    });
    const { data: summaries } = lines.length
      ? await supabase.from("bill_summary").select("id, status").in("id", [...new Set(lines.map((l) => l.billId))])
      : { data: [] as { id: string; status: string }[] };
    const billState = new Map((summaries ?? []).map((s) => [s.id as string, s.status as string]));
    const hand = (handData ?? []).filter((e) => (e.students as unknown as { status: string }).status !== "cancelled");
    const info = await studentsById(supabase, [...new Set([...lines.map((l) => l.studentId), ...hand.map((e) => e.student_id)])]);
    const name = (id: string) => {
      const s = info.get(id);
      return s ? `${s.first_name} ${s.last_name}` : "";
    };

    const state = (l: (typeof lines)[number]) => {
      if (l.waived) return "Waived";
      const s = billState.get(l.billId);
      return s === "paid" ? "Paid" : s === "partly_paid" ? "Partly paid" : s === "waived" ? "Waived" : "Unpaid";
    };
    const rows: ReportRow[] = lines
      .sort((a, b) => a.month.localeCompare(b.month) || name(a.studentId).localeCompare(name(b.studentId)))
      .map((l) => ({
        month: l.month,
        no: info.get(l.studentId)?.student_no ?? null,
        student: name(l.studentId),
        course: l.label.replace(/^Admission fee · /, ""),
        amount: l.amount,
        state: state(l),
        _href: studentHref(l.studentId),
      }));
    const by = (s: string) => sum(rows.filter((r) => r.state === s), (r) => Number(r.amount));
    const handRows: ReportRow[] = hand
      .map((e) => ({
        no: info.get(e.student_id)?.student_no ?? null,
        student: name(e.student_id),
        course: (e.courses as unknown as { name: string } | null)?.name ?? "",
        admission: e.admission_status === "due" ? "Due, not billed yet" : e.admission_status === "waived" ? "Waived" : "Billed",
        books: e.books_given_on ?? "Not given",
        bag: e.bag_given_on ?? "Not given",
        _href: studentHref(e.student_id, "courses"),
      }))
      .sort((a, b) => String(a.student).localeCompare(String(b.student)));
    return {
      kpis: [
        { label: "Admission fees billed", value: won(sum(rows, (r) => Number(r.amount))), detail: `${rows.length} enrollments` },
        { label: "Paid", value: won(by("Paid")), detail: by("Partly paid") ? `${won(by("Partly paid"))} on partly paid bills` : undefined },
        { label: "Unpaid", value: won(by("Unpaid") + by("Partly paid")), alert: by("Unpaid") + by("Partly paid") > 0 },
        { label: "Books or bag to hand over", value: String(handRows.length) },
      ],
      tables: [
        {
          id: "admission",
          title: "Admission fees billed",
          description: "One line per new enrollment, on its first bill. Paid means the whole bill is paid.",
          paged: true,
          empty: `No admission fee was billed in ${rangeLabel(range)}.`,
          columns: [
            { key: "month", label: "Billed in", kind: "month", width: 11 },
            { key: "no", label: "ID", kind: "int", width: 8 },
            { key: "student", label: "Student", kind: "student", width: 24 },
            { key: "course", label: "Course", width: 20 },
            { key: "amount", label: "Amount", kind: "won", width: 13 },
            { key: "state", label: "State", width: 12 },
          ],
          rows,
          totals: { student: "Total", amount: sum(rows, (r) => Number(r.amount)) },
        },
        {
          id: "handover",
          title: "Books and bags still to hand over",
          description: "Enrollments with an admission fee where the books or the bag have no date yet (any period).",
          empty: "Every student with an admission fee has their books and bag.",
          columns: [
            { key: "no", label: "ID", kind: "int", width: 8 },
            { key: "student", label: "Student", kind: "student", width: 24 },
            { key: "course", label: "Course", width: 20 },
            { key: "admission", label: "Admission fee", width: 18 },
            { key: "books", label: "Books", width: 12 },
            { key: "bag", label: "Bag", width: 12 },
          ],
          rows: handRows,
        },
      ],
    };
  },
};

const transport: ReportDef = {
  slug: "transport",
  title: "Transport",
  subtitle: "Students using school transport: free or paid, the monthly amount, the condition and the address.",
  defaultFrom: "current",
  async load(supabase, range) {
    const [{ data }, { data: lineData }] = await Promise.all([
      supabase
        .from("students")
        .select("id, student_no, first_name, last_name, status, address, pickup_note, free_transport, free_transport_condition, transport_fee, phone, archived_at")
        .eq("uses_transport", true)
        .is("archived_at", null)
        .order("first_name")
        .limit(2000),
      supabase
        .from("bill_lines")
        .select("amount, monthly_bills!inner(bill_month)")
        .eq("kind", "transport")
        .is("waived_at", null)
        .gte("monthly_bills.bill_month", range.from)
        .lte("monthly_bills.bill_month", range.to)
        .limit(20000),
    ]);
    const list = data ?? [];
    const rows: ReportRow[] = list.map((s) => ({
      no: s.student_no,
      student: `${s.first_name} ${s.last_name}`,
      status: statusMeta(s.status).label,
      type: s.free_transport ? "Free" : s.transport_fee !== null ? "Paid" : "Fee not set",
      condition: s.free_transport ? s.free_transport_condition : null,
      fee: s.free_transport ? 0 : s.transport_fee,
      address: s.address,
      pickup: s.pickup_note,
      _href: `/students/${s.id}`,
    }));
    const billed = sum(lineData ?? [], (l) => l.amount);
    const notSet = rows.filter((r) => r.type === "Fee not set").length;
    return {
      kpis: [
        { label: "Students on transport", value: String(rows.length) },
        { label: "Free", value: String(rows.filter((r) => r.type === "Free").length) },
        { label: "Paid a month (now)", value: won(sum(rows, (r) => Number(r.fee ?? 0))), detail: notSet ? `${notSet} without a fee set` : undefined, alert: notSet > 0 },
        { label: `Billed, ${rangeLabel(range)}`, value: won(billed) },
      ],
      tables: [
        {
          id: "transport",
          title: "Students using transport",
          description: "Today's list, for the driver as well. The period only changes the amount billed above.",
          paged: true,
          empty: "No student uses school transport.",
          columns: [
            { key: "no", label: "ID", kind: "int", width: 8 },
            { key: "student", label: "Student", kind: "student", width: 24 },
            { key: "status", label: "Status", width: 12 },
            { key: "type", label: "Transport", width: 12 },
            { key: "condition", label: "Free because", width: 20 },
            { key: "fee", label: "Monthly fee", kind: "won", width: 13 },
            { key: "address", label: "Address", width: 36 },
            { key: "pickup", label: "Pickup note", width: 24 },
          ],
          rows,
          totals: { student: "Total", fee: sum(rows, (r) => Number(r.fee ?? 0)) },
        },
      ],
    };
  },
};

const payments: ReportDef = {
  slug: "payments",
  title: "Payments",
  subtitle: "Every payment and refund recorded in the period, with its method.",
  defaultFrom: "current",
  async load(supabase, range) {
    const list = await paymentsIn(supabase, range);
    const live = list.filter((p) => !p.voided_at);
    const collected = sum(live.filter((p) => p.kind === "payment"), (p) => p.amount);
    const refunded = -sum(live.filter((p) => p.kind === "refund"), (p) => p.amount);
    return {
      kpis: [
        { label: "Payments", value: String(live.filter((p) => p.kind === "payment").length) },
        { label: "Collected", value: won(collected) },
        { label: "Refunded", value: won(refunded) },
        { label: "Net", value: won(collected - refunded), detail: list.length - live.length ? `${list.length - live.length} voided, not counted` : undefined },
      ],
      tables: [
        {
          id: "payments",
          title: "Payments",
          description: "Voided payments are listed greyed out and are not counted in the total.",
          paged: true,
          empty: `No payment was recorded in ${rangeLabel(range)}.`,
          columns: PAYMENT_COLUMNS,
          rows: list.map(paymentRow),
          totals: { payer: "Net total", amount: collected - refunded },
        },
      ],
    };
  },
};

const collections: ReportDef = {
  slug: "collections",
  title: "Collections by method",
  subtitle: "Totals and counts per payment method for the period, and the payments behind each total.",
  defaultFrom: "current",
  async load(supabase, range) {
    const live = (await paymentsIn(supabase, range)).filter((p) => !p.voided_at);
    const methods = [...new Set(live.map((p) => p.method))].sort();
    const summary: ReportRow[] = methods.map((m) => {
      const mine = live.filter((p) => p.method === m);
      const paid = mine.filter((p) => p.kind === "payment");
      const refunds = mine.filter((p) => p.kind === "refund");
      return {
        method: m,
        count: paid.length,
        collected: sum(paid, (p) => p.amount),
        refunds: -sum(refunds, (p) => p.amount),
        net: sum(mine, (p) => p.amount),
      };
    });
    const detail = [...live].sort((a, b) => a.method.localeCompare(b.method) || a.paid_on.localeCompare(b.paid_on)).map(paymentRow);
    const net = sum(live, (p) => p.amount);
    return {
      kpis: [
        { label: "Net collected", value: won(net) },
        ...summary.slice(0, 3).map((s) => ({ label: String(s.method), value: won(Number(s.net)), detail: `${s.count} payments` })),
      ],
      tables: [
        {
          id: "methods",
          title: "Totals by method",
          empty: `No payment was recorded in ${rangeLabel(range)}.`,
          columns: [
            { key: "method", label: "Method", kind: "method", width: 16 },
            { key: "count", label: "Payments", kind: "int", width: 10 },
            { key: "collected", label: "Collected", kind: "won", width: 14 },
            { key: "refunds", label: "Refunded", kind: "won", width: 14 },
            { key: "net", label: "Net", kind: "won", width: 14 },
          ],
          rows: summary,
          totals: {
            method: "Total",
            count: sum(summary, (r) => Number(r.count)),
            collected: sum(summary, (r) => Number(r.collected)),
            refunds: sum(summary, (r) => Number(r.refunds)),
            net,
          },
        },
        {
          id: "detail",
          title: "Payments behind each total",
          description: "Sorted by method, then date. Voided payments are left out.",
          paged: true,
          empty: "No payments.",
          columns: [PAYMENT_COLUMNS[5], ...PAYMENT_COLUMNS.filter((c) => c.key !== "method")],
          rows: detail,
        },
      ],
    };
  },
};

const reconciliation: ReportDef = {
  slug: "reconciliation",
  title: "Reconciliation",
  subtitle: "Per family (or student without a family): what was expected for the months and what was paid.",
  defaultFrom: "current",
  async load(supabase, range) {
    const bills = await billsIn(supabase, range);
    const info = await studentsById(supabase, [...new Set(bills.map((b) => b.student_id))]);
    const groups = new Map<string, { name: string; family: boolean; students: Set<string>; expected: number; paid: number; href: string }>();
    for (const b of bills) {
      const s = info.get(b.student_id);
      const key = s?.family_id ? `f:${s.family_id}` : `s:${b.student_id}`;
      const g = groups.get(key) ?? {
        name: s?.family_id ? (s.family ?? "Family") : s ? `${s.first_name} ${s.last_name}` : "",
        family: Boolean(s?.family_id),
        students: new Set<string>(),
        expected: 0,
        paid: 0,
        href: s?.family_id ? `/billing/families/${s.family_id}` : studentHref(b.student_id),
      };
      g.students.add(b.student_id);
      g.expected += b.status === "waived" ? 0 : b.charges;
      g.paid += b.paid;
      groups.set(key, g);
    }
    const rows: ReportRow[] = [...groups.values()]
      .map((g) => {
        const diff = g.expected - g.paid;
        return {
          student: g.name,
          type: g.family ? "Family" : "Student",
          count: g.students.size,
          expected: g.expected,
          paid: g.paid,
          difference: diff,
          result: diff === 0 ? "Matches" : diff > 0 ? "Short" : "Overpaid",
          _href: g.href,
        };
      })
      .sort((a, b) => Number(b.difference) - Number(a.difference) || String(a.student).localeCompare(String(b.student)));
    const expected = sum(rows, (r) => Number(r.expected));
    const paid = sum(rows, (r) => Number(r.paid));
    return {
      kpis: [
        { label: "Expected", value: won(expected), detail: "Waived months excluded" },
        { label: "Paid", value: won(paid) },
        { label: "Difference", value: won(expected - paid), alert: expected - paid > 0 },
        { label: "Short", value: String(rows.filter((r) => r.result === "Short").length), detail: "families or students" },
      ],
      tables: [
        {
          id: "reconciliation",
          title: "Expected vs. paid",
          paged: true,
          empty: `No bills in ${rangeLabel(range)}.`,
          columns: [
            { key: "student", label: "Family / student", kind: "student", width: 26 },
            { key: "type", label: "Type", width: 9 },
            { key: "count", label: "Students", kind: "int", width: 9 },
            { key: "expected", label: "Expected", kind: "won", width: 14 },
            { key: "paid", label: "Paid", kind: "won", width: 14 },
            { key: "difference", label: "Difference", kind: "won", width: 14 },
            { key: "result", label: "Result", width: 10 },
          ],
          rows,
          totals: { student: "Total", expected, paid, difference: expected - paid },
        },
      ],
    };
  },
};

const outstanding: ReportDef = {
  slug: "outstanding",
  title: "Outstanding",
  subtitle: "Every unpaid month by student and family, with totals.",
  defaultFrom: "two_years",
  async load(supabase, range) {
    const bills = await billsIn(supabase, range, true);
    const info = await studentsById(supabase, [...new Set(bills.map((b) => b.student_id))]);
    const name = (id: string) => {
      const s = info.get(id);
      return s ? `${s.first_name} ${s.last_name}` : "";
    };
    const byStudent = new Map<string, ReportRow>();
    for (const b of bills) {
      const r = byStudent.get(b.student_id) ?? {
        no: info.get(b.student_id)?.student_no ?? null,
        student: name(b.student_id),
        family: info.get(b.student_id)?.family ?? null,
        guardian: info.get(b.student_id)?.guardian_name ?? null,
        months: 0,
        oldest: b.bill_month,
        owed: 0,
        _href: studentHref(b.student_id),
      };
      r.months = Number(r.months) + 1;
      r.owed = Number(r.owed) + b.balance;
      byStudent.set(b.student_id, r);
    }
    const summary = [...byStudent.values()].sort(
      (a, b) => String(a.family ?? "~").localeCompare(String(b.family ?? "~")) || Number(b.owed) - Number(a.owed),
    );
    const detail: ReportRow[] = bills
      .map((b) => ({
        month: b.bill_month,
        no: info.get(b.student_id)?.student_no ?? null,
        student: name(b.student_id),
        family: info.get(b.student_id)?.family ?? null,
        due: b.charges,
        paid: b.paid,
        balance: b.balance,
        status: b.status,
        _href: studentHref(b.student_id),
      }))
      .sort((a, b) => String(a.month).localeCompare(String(b.month)) || String(a.student).localeCompare(String(b.student)));
    const owed = sum(bills, (b) => b.balance);
    const families = new Set(summary.map((r) => r.family).filter(Boolean)).size;
    return {
      kpis: [
        { label: "Owed", value: won(owed), alert: owed > 0 },
        { label: "Unpaid months", value: String(bills.length) },
        { label: "Students who owe", value: String(summary.length) },
        { label: "Families who owe", value: String(families) },
      ],
      tables: [
        {
          id: "by-student",
          title: "By student",
          description: "Grouped by family; students without a family come last.",
          empty: `Nothing is owed for ${rangeLabel(range)}.`,
          columns: [
            { key: "no", label: "ID", kind: "int", width: 8 },
            { key: "student", label: "Student", kind: "student", width: 24 },
            { key: "family", label: "Family", width: 18 },
            { key: "guardian", label: "Guardian", width: 20 },
            { key: "months", label: "Months", kind: "int", width: 8 },
            { key: "oldest", label: "Oldest", kind: "month", width: 11 },
            { key: "owed", label: "Owed", kind: "won", width: 14 },
          ],
          rows: summary,
          totals: { student: "Total", months: bills.length, owed },
        },
        {
          id: "months",
          title: "Every unpaid month",
          paged: true,
          empty: "No unpaid months.",
          columns: [
            { key: "month", label: "Month", kind: "month", width: 11 },
            { key: "no", label: "ID", kind: "int", width: 8 },
            { key: "student", label: "Student", kind: "student", width: 24 },
            { key: "family", label: "Family", width: 18 },
            { key: "due", label: "Due", kind: "won", width: 13 },
            { key: "paid", label: "Paid", kind: "won", width: 13 },
            { key: "balance", label: "Balance", kind: "won", width: 13 },
            { key: "status", label: "Status", kind: "bill_status", width: 12 },
          ],
          rows: detail,
          totals: { student: "Total", balance: owed },
        },
      ],
    };
  },
};

const notSetUp: ReportDef = {
  slug: "not-set-up",
  title: "Not set up",
  subtitle: "Enrolled students who cannot be billed correctly yet: no course, no fee, no transport fee or no fund.",
  defaultFrom: "current",
  snapshot: true,
  async load(supabase, _range, current) {
    const [{ data }, noFund] = await Promise.all([
      supabase
        .from("student_billing")
        .select("id, student_no, full_name, courses_label, on_billing, needs_course, monthly_gross, transport_fee_not_set, status, stopped")
        .eq("status", "enrolled")
        .is("archived_at", null)
        .limit(5000),
      loadAgreedWithoutFund(supabase, current),
    ]);
    const rows: ReportRow[] = [];
    for (const s of data ?? []) {
      const base = { no: s.student_no, student: s.full_name, courses: s.courses_label };
      if (s.needs_course) rows.push({ ...base, problem: "Needs a course", fix: "Choose the course on the Courses tab.", _href: studentHref(s.id as string, "courses") });
      if (!s.on_billing && !s.needs_course && !s.stopped)
        rows.push({ ...base, problem: "No started course", fix: "Start the course on the Courses tab.", _href: studentHref(s.id as string, "courses") });
      if (s.on_billing && (s.monthly_gross ?? 0) === 0)
        rows.push({ ...base, problem: "No fee set", fix: "Set the course fee in Settings → Courses & Fees.", _href: "/settings/courses-fees" });
      if (s.transport_fee_not_set)
        rows.push({ ...base, problem: "Transport fee not set", fix: "Mark free transport or enter the monthly fee on the Overview tab.", _href: `/students/${s.id}` });
    }
    for (const n of noFund)
      rows.push({ no: n.studentNo, student: n.name, courses: n.course, problem: "Agreed fee has no fund", fix: "Choose Zakat or Special on the Courses tab.", _href: studentHref(n.studentId, "courses") });
    rows.sort((a, b) => String(a.student).localeCompare(String(b.student)));
    const count = (p: string) => rows.filter((r) => r.problem === p).length;
    return {
      kpis: [
        { label: "Problems", value: String(rows.length), alert: rows.length > 0 },
        { label: "Need a course", value: String(count("Needs a course") + count("No started course")) },
        { label: "Transport fee not set", value: String(count("Transport fee not set")) },
        { label: "Agreed fee without a fund", value: String(count("Agreed fee has no fund")) },
      ],
      tables: [
        {
          id: "not-set-up",
          title: "Students to set up",
          description: "As of today. Each row says what to fix and where.",
          paged: true,
          empty: "Every enrolled student is set up for billing.",
          columns: [
            { key: "no", label: "ID", kind: "int", width: 8 },
            { key: "student", label: "Student", kind: "student", width: 24 },
            { key: "courses", label: "Courses", width: 28 },
            { key: "problem", label: "Problem", width: 22 },
            { key: "fix", label: "How to fix", width: 44 },
          ],
          rows,
        },
      ],
    };
  },
};

const discounts: ReportDef = {
  slug: "discounts",
  title: "Discounts",
  subtitle: "Zakat and Special discount totals by month, from the discount ledger.",
  defaultFrom: "year",
  async load(supabase, range) {
    const ledger = await loadLedger(supabase, range, { q: "", fund: "", reason: "" });
    const t = ledgerTotals(ledger);
    const months = totalsByMonth(ledger);
    return {
      kpis: [
        { label: FUND_LABEL.zakat, value: won(t.zakat) },
        { label: FUND_LABEL.special, value: won(t.special) },
        { label: FUND_LABEL.not_set, value: won(t.notSet), alert: t.notSet > 0 },
        { label: "Students", value: String(t.students), detail: `${won(t.total)} in all` },
      ],
      tables: [
        {
          id: "discounts",
          title: "By month",
          empty: `No discounts were billed in ${rangeLabel(range)}.`,
          columns: [
            { key: "month", label: "Month", kind: "month", width: 11 },
            { key: "zakat", label: "Zakat", kind: "won", width: 14 },
            { key: "special", label: "Special", kind: "won", width: 14 },
            { key: "notSet", label: "No fund set", kind: "won", width: 14 },
            { key: "total", label: "Total", kind: "won", width: 14 },
            { key: "students", label: "Students", kind: "int", width: 10 },
          ],
          rows: months.map((m) => ({ ...m })),
          totals: { month: "Total", zakat: t.zakat, special: t.special, notSet: t.notSet, total: t.total, students: t.students },
        },
      ],
    };
  },
};

// ---------------------------------------------------------------------------
// Phase 4: enrollment, attendance and teachers (spec 10)
// ---------------------------------------------------------------------------
const seoulDay = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" });
const percent = (c: MarkCounts) => attendanceRate(c);
const countBy = <T>(rows: T[], key: (r: T) => string) => {
  const m = new Map<string, number>();
  for (const r of rows) m.set(key(r), (m.get(key(r)) ?? 0) + 1);
  return m;
};

const enrollment: ReportDef = {
  slug: "enrollment",
  title: "Enrollment",
  subtitle: "Registrations in the period by month, course, track and referral source, new students against existing ones.",
  defaultFrom: "year",
  async load(supabase, range) {
    const { data } = await supabase
      .from("enrollments")
      .select("id, student_id, created_at, created_via, courses(name, sort_order), tracks(name)")
      .gte("created_at", `${range.from}T00:00:00+09:00`)
      .lt("created_at", `${addMonths(range.to, 1)}T00:00:00+09:00`)
      .order("created_at")
      .limit(20000);
    const enrollments = (data ?? []).map((e) => ({
      ...e,
      course: (e.courses as unknown as { name: string; sort_order: number } | null) ?? null,
      track: (e.tracks as unknown as { name: string } | null)?.name ?? null,
    }));
    const ids = [...new Set(enrollments.map((e) => e.student_id))];
    const [info, { data: firsts }, { data: extra }] = await Promise.all([
      studentsById(supabase, ids),
      ids.length
        ? supabase.from("enrollments").select("id, student_id, created_at").in("student_id", ids).order("created_at").limit(20000)
        : Promise.resolve({ data: [] as { id: string; student_id: string; created_at: string }[] }),
      ids.length
        ? supabase.from("students").select("id, referral, existing_student").in("id", ids)
        : Promise.resolve({ data: [] as { id: string; referral: string | null; existing_student: boolean }[] }),
    ]);
    const firstOf = new Map<string, string>();
    for (const e of firsts ?? []) if (!firstOf.has(e.student_id)) firstOf.set(e.student_id, e.id);
    const more = new Map((extra ?? []).map((x) => [x.id, x]));
    const referralLabel = (k: string | null | undefined) => (k ? (REFERRALS[k as keyof typeof REFERRALS] ?? k) : "Not given");

    const rows = enrollments.map((e) => {
      const s = info.get(e.student_id);
      const x = more.get(e.student_id);
      const isNew = firstOf.get(e.student_id) === e.id && !x?.existing_student;
      return {
        date: seoulDay(e.created_at),
        no: s?.student_no ?? null,
        student: s ? `${s.first_name} ${s.last_name}` : "",
        course: e.course?.name ?? "No course",
        track: e.track,
        type: isNew ? "New student" : "Existing student",
        via: CREATED_VIA[e.created_via],
        referral: e.created_via === "website" ? referralLabel(x?.referral) : "",
        status: s ? statusLabel(s) : "",
        _href: studentHref(e.student_id, "courses"),
        _sort: e.course?.sort_order ?? 999,
      };
    });
    const isNew = (r: { type: string }) => r.type === "New student";
    const web = rows.filter((r) => r.via === CREATED_VIA.website);

    const byMonth: ReportRow[] = monthsIn(range).map((m) => {
      const inMonth = rows.filter((r) => r.date.slice(0, 7) === m.slice(0, 7));
      return {
        month: m,
        total: inMonth.length,
        new: inMonth.filter(isNew).length,
        existing: inMonth.filter((r) => !isNew(r)).length,
        website: inMonth.filter((r) => r.via === CREATED_VIA.website).length,
      };
    });
    const courseMap = new Map<string, { course: string; track: string; sort: number; total: number; new: number }>();
    for (const r of rows) {
      const key = `${r.course}|${r.track ?? ""}`;
      const c = courseMap.get(key) ?? { course: r.course, track: r.track ?? "No track", sort: r._sort, total: 0, new: 0 };
      c.total += 1;
      if (isNew(r)) c.new += 1;
      courseMap.set(key, c);
    }
    const byCourse: ReportRow[] = [...courseMap.values()]
      .sort((a, b) => a.sort - b.sort || a.course.localeCompare(b.course) || a.track.localeCompare(b.track))
      .map(({ course, track, total, new: n }) => ({ course, track, total, new: n, existing: total - n }));
    const byReferral: ReportRow[] = [...countBy(web, (r) => r.referral)]
      .map(([source, count]) => ({ source, count, share: web.length ? Math.round((count / web.length) * 100) : 0 }))
      .sort((a, b) => b.count - a.count || a.source.localeCompare(b.source));

    const newCount = rows.filter(isNew).length;
    return {
      kpis: [
        { label: "Registrations", value: String(rows.length), detail: `${ids.length} students` },
        { label: "New students", value: String(newCount) },
        { label: "Existing students", value: String(rows.length - newCount), detail: "Another course, re-enrolled, added or imported" },
        { label: "From the website", value: String(web.length) },
      ],
      tables: [
        {
          id: "by-month",
          title: "By month",
          empty: `No registrations in ${rangeLabel(range)}.`,
          columns: [
            { key: "month", label: "Month", kind: "month", width: 11 },
            { key: "total", label: "Registrations", kind: "int", width: 13 },
            { key: "new", label: "New students", kind: "int", width: 13 },
            { key: "existing", label: "Existing students", kind: "int", width: 16 },
            { key: "website", label: "From the website", kind: "int", width: 16 },
          ],
          rows: rows.length ? byMonth : [],
          totals: { month: "Total", total: rows.length, new: newCount, existing: rows.length - newCount, website: web.length },
        },
        {
          id: "by-course",
          title: "By course and track",
          empty: "No registrations.",
          columns: [
            { key: "course", label: "Course", width: 20 },
            { key: "track", label: "Track", width: 18 },
            { key: "total", label: "Registrations", kind: "int", width: 13 },
            { key: "new", label: "New students", kind: "int", width: 13 },
            { key: "existing", label: "Existing students", kind: "int", width: 16 },
          ],
          rows: byCourse,
          totals: { course: "Total", total: rows.length, new: newCount, existing: rows.length - newCount },
        },
        {
          id: "by-referral",
          title: "Where website applicants heard about us",
          description: "Only forms sent from the website ask this.",
          empty: "No form came in from the website.",
          columns: [
            { key: "source", label: "Source", width: 20 },
            { key: "count", label: "Registrations", kind: "int", width: 13 },
            { key: "share", label: "Share", kind: "percent", width: 9 },
          ],
          rows: byReferral,
          totals: { source: "Total", count: web.length },
        },
        {
          id: "registrations",
          title: "Every registration",
          description: "One row per course form or course added, oldest first.",
          paged: true,
          empty: `No registrations in ${rangeLabel(range)}.`,
          columns: [
            { key: "date", label: "Date", kind: "date", width: 11 },
            { key: "no", label: "ID", kind: "int", width: 8 },
            { key: "student", label: "Student", kind: "student", width: 24 },
            { key: "course", label: "Course", width: 18 },
            { key: "track", label: "Track", width: 16 },
            { key: "type", label: "New or existing", width: 16 },
            { key: "via", label: "Came in", width: 15 },
            { key: "referral", label: "Heard about us", width: 16 },
            { key: "status", label: "Status", width: 12 },
          ],
          rows: rows.map((r) => {
            const { _sort, ...row } = r;
            void _sort;
            return row;
          }),
        },
      ],
    };
  },
};

type AttendanceMarkRow = {
  session_id: string;
  session_date: string;
  class_id: string;
  class_name: string;
  course_name: string;
  student_id: string;
  student_no: number;
  student_name: string | null;
  mark: keyof MarkCounts;
};

function tally<K>(rows: AttendanceMarkRow[], key: (r: AttendanceMarkRow) => K) {
  const m = new Map<K, { counts: MarkCounts; sessions: Set<string>; first: AttendanceMarkRow; classes: Set<string> }>();
  for (const r of rows) {
    const k = key(r);
    const t = m.get(k) ?? { counts: emptyCounts(), sessions: new Set<string>(), first: r, classes: new Set<string>() };
    t.counts[r.mark] += 1;
    t.sessions.add(r.session_id);
    t.classes.add(r.class_name);
    m.set(k, t);
  }
  return m;
}

const markCols = (): ReportColumn[] => [
  { key: "present", label: "Present", kind: "int", width: 9 },
  { key: "absent", label: "Absent", kind: "int", width: 9 },
  { key: "late", label: "Late", kind: "int", width: 8 },
  { key: "excused", label: "Excused", kind: "int", width: 9 },
  { key: "rate", label: "Attendance %", kind: "percent", width: 13 },
];
const markCells = (c: MarkCounts) => ({ ...c, rate: percent(c) });

const attendance: ReportDef = {
  slug: "attendance",
  title: "Attendance",
  subtitle: "Present, absent, late and excused marks by class, student and month, with the attendance rate.",
  defaultFrom: "current",
  async load(supabase, range) {
    const { data } = await supabase
      .from("attendance_records")
      .select("session_id, session_date, class_id, class_name, course_name, student_id, student_no, student_name, mark")
      .gte("session_date", range.from)
      .lte("session_date", monthEnd(range.to))
      .order("session_date")
      .limit(50000);
    const marks = (data ?? []) as AttendanceMarkRow[];
    const all = emptyCounts();
    for (const r of marks) all[r.mark] += 1;
    const sessions = new Set(marks.map((r) => r.session_id)).size;

    const byClass: ReportRow[] = [...tally(marks, (r) => r.class_id)]
      .map(([, t]) => ({ class: t.first.class_name, course: t.first.course_name, sessions: t.sessions.size, ...markCells(t.counts) }))
      .sort((a, b) => a.class.localeCompare(b.class));
    const byMonth: ReportRow[] = [...tally(marks, (r) => r.session_date.slice(0, 7))]
      .map(([m, t]) => ({ month: `${m}-01`, sessions: t.sessions.size, ...markCells(t.counts) }))
      .sort((a, b) => a.month.localeCompare(b.month));
    const byStudent: ReportRow[] = [...tally(marks, (r) => r.student_id)]
      .map(([id, t]) => ({
        no: t.first.student_no,
        student: t.first.student_name ?? "",
        classes: [...t.classes].sort().join(", "),
        ...markCells(t.counts),
        _href: studentHref(id, "attendance"),
      }))
      .sort((a, b) => (a.rate ?? 101) - (b.rate ?? 101) || a.student.localeCompare(b.student));
    const rate = percent(all);
    const empty = `No attendance was taken in ${rangeLabel(range)}.`;
    const totals = { sessions, ...markCells(all) };
    return {
      kpis: [
        { label: "Attendance rate", value: rate === null ? "—" : `${rate}%`, detail: "(Present + Late) ÷ marks without Excused" },
        { label: "Classes taken", value: String(sessions), detail: `${marks.length} marks` },
        { label: "Absent marks", value: String(all.absent), alert: all.absent > 0 },
        { label: "Students marked", value: String(byStudent.length) },
      ],
      tables: [
        {
          id: "by-class",
          title: "By class",
          empty,
          columns: [
            { key: "class", label: "Class", width: 22 },
            { key: "course", label: "Course", width: 18 },
            { key: "sessions", label: "Classes taken", kind: "int", width: 13 },
            ...markCols(),
          ],
          rows: byClass,
          totals: { class: "Total", ...totals },
        },
        {
          id: "by-month",
          title: "By month",
          empty,
          columns: [{ key: "month", label: "Month", kind: "month", width: 11 }, { key: "sessions", label: "Classes taken", kind: "int", width: 13 }, ...markCols()],
          rows: byMonth,
          totals: { month: "Total", ...totals },
        },
        {
          id: "by-student",
          title: "By student",
          description: "Lowest attendance first.",
          paged: true,
          empty,
          columns: [
            { key: "no", label: "ID", kind: "int", width: 8 },
            { key: "student", label: "Student", kind: "student", width: 24 },
            { key: "classes", label: "Classes", width: 28 },
            ...markCols(),
          ],
          rows: byStudent,
          totals: { student: "Total", ...markCells(all) },
        },
      ],
    };
  },
};

const teachers: ReportDef = {
  slug: "teachers",
  title: "Teachers",
  subtitle: "Every teacher with joining date, length of service, classes and students. Salaries are shown to Super Admins only.",
  defaultFrom: "current",
  snapshot: true,
  async load(supabase) {
    const admin = await findCurrentAdmin();
    const showSalary = Boolean(admin?.isSuperAdmin);
    const [{ data: list }, { data: history }] = await Promise.all([
      supabase
        .from("teacher_list")
        .select("id, full_name, status, employment_type, courses_label, joined_on, left_on, class_count, student_count, salary, salary_since")
        .order("status")
        .order("first_name")
        .limit(1000),
      showSalary
        ? supabase.from("teacher_salaries").select("id, teacher_id, amount, effective_from, reason").order("effective_from").order("id").limit(5000)
        : Promise.resolve({ data: [] as { id: number; teacher_id: string; amount: number; effective_from: string; reason: string | null }[] }),
    ]);
    const today = seoulDay(new Date().toISOString());
    const teachersList = list ?? [];
    const name = new Map(teachersList.map((t) => [t.id, t.full_name ?? ""]));
    const active = teachersList.filter((t) => t.status === "active");

    const rows: ReportRow[] = teachersList.map((t) => ({
      teacher: t.full_name ?? "",
      status: t.status === "active" ? "Active" : "Inactive",
      type: EMPLOYMENT[t.employment_type],
      courses: t.courses_label,
      joined: t.joined_on,
      left: t.left_on,
      service: serviceLength(t.joined_on, t.left_on ?? today),
      classes: t.class_count ?? 0,
      students: t.student_count ?? 0,
      ...(showSalary ? { salary: t.salary, since: t.salary_since } : {}),
      _href: `/teachers/${t.id}`,
    }));

    const previous = new Map<string, number>();
    const changes: ReportRow[] = [];
    for (const h of history ?? []) {
      const before = previous.get(h.teacher_id);
      changes.push({
        teacher: name.get(h.teacher_id) ?? "",
        from: h.effective_from,
        amount: h.amount,
        before: before ?? null,
        change: before === undefined ? null : h.amount - before,
        reason: h.reason,
        _href: `/teachers/${h.teacher_id}`,
      });
      previous.set(h.teacher_id, h.amount);
    }
    changes.sort((a, b) => String(b.from).localeCompare(String(a.from)) || String(a.teacher).localeCompare(String(b.teacher)));

    const payroll = sum(active, (t) => t.salary ?? 0);
    const tables: ReportTable[] = [
      {
        id: "teachers",
        title: "Teachers",
        description: "Classes and students count active classes only.",
        paged: true,
        empty: "No teachers yet. Add them under Teachers.",
        columns: [
          { key: "teacher", label: "Teacher", kind: "student", width: 22 },
          { key: "status", label: "Status", width: 10 },
          { key: "type", label: "Type", width: 11 },
          { key: "courses", label: "Courses", width: 26 },
          { key: "joined", label: "Joined", kind: "date", width: 11 },
          { key: "left", label: "Left", kind: "date", width: 11 },
          { key: "service", label: "Service", width: 18 },
          { key: "classes", label: "Classes", kind: "int", width: 9 },
          { key: "students", label: "Students", kind: "int", width: 9 },
          ...(showSalary
            ? ([
                { key: "salary", label: "Monthly salary", kind: "won", width: 14 },
                { key: "since", label: "Since", kind: "date", width: 11 },
              ] satisfies ReportColumn[])
            : []),
        ],
        rows,
      },
    ];
    if (showSalary) {
      tables.push({
        id: "salary-changes",
        title: "Salary changes",
        description: "Newest first. The first row for each teacher is the starting salary.",
        empty: "No salary has been recorded.",
        columns: [
          { key: "teacher", label: "Teacher", kind: "student", width: 22 },
          { key: "from", label: "From", kind: "date", width: 11 },
          { key: "before", label: "Before", kind: "won", width: 13 },
          { key: "amount", label: "Salary", kind: "won", width: 13 },
          { key: "change", label: "Change", kind: "won", width: 13 },
          { key: "reason", label: "Reason", width: 30 },
        ],
        rows: changes,
      });
    }
    return {
      kpis: [
        { label: "Active teachers", value: String(active.length), detail: `${teachersList.length - active.length} inactive` },
        { label: "Classes taught", value: String(sum(active, (t) => t.class_count ?? 0)) },
        { label: "Students in classes", value: String(sum(active, (t) => t.student_count ?? 0)), detail: "Counted once per teacher" },
        showSalary
          ? { label: "Monthly salaries", value: won(payroll), detail: "Active teachers" }
          : { label: "Full-time teachers", value: String(active.filter((t) => t.employment_type === "full_time").length) },
      ],
      tables,
    };
  },
};

export const REPORTS: ReportDef[] = [
  students,
  admission,
  transport,
  payments,
  collections,
  reconciliation,
  outstanding,
  notSetUp,
  discounts,
  enrollment,
  attendance,
  teachers,
];

export function findReport(slug: string): ReportDef | undefined {
  return REPORTS.find((r) => r.slug === slug);
}

/** Plain text for a cell (exports and print). */
export function cellText(col: ReportColumn, v: CellValue): string | number | null {
  if (v === null || v === undefined || v === "") return null;
  if (col.kind === "bill_status") return billStatus(String(v)).label;
  if (col.kind === "percent" && typeof v === "number") return v;
  if (col.kind === "month" && typeof v === "string" && /^\d{4}-\d{2}/.test(v)) return v.slice(0, 7);
  return typeof v === "boolean" ? (v ? "Yes" : "No") : v;
}
