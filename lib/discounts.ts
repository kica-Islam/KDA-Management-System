import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ageOn } from "@/lib/age";
import type { SearchParams } from "@/lib/pagination";
import type { MonthRange } from "@/lib/period";
import type { Database } from "@/lib/supabase/database.types";

type Client = SupabaseClient<Database>;

export type Fund = "zakat" | "special" | "not_set";
export const FUND_LABEL: Record<Fund, string> = { zakat: "Zakat", special: "Special", not_set: "No fund set" };
export const REASON_LABEL: Record<string, string> = { coupon: "Coupon", agreed_fee: "Agreed fee" };

export type LedgerRow = {
  id: number;
  month: string;
  student_id: string;
  student_no: number;
  full_name: string;
  guardian_name: string | null;
  date_of_birth: string | null;
  phone: string;
  status: string;
  archived_at: string | null;
  enrollment_id: string;
  course_name: string;
  track_name: string | null;
  fund: Fund;
  reason: string;
  coupon_code: string | null;
  standard_amount: number;
  charged_amount: number;
  amount: number;
};

export type LedgerFilters = { q: string; fund: "" | Fund; reason: "" | "coupon" | "agreed_fee" };

function one(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
}

export function readLedgerFilters(params: SearchParams): LedgerFilters {
  const fund = one(params.fund);
  const reason = one(params.reason);
  return {
    q: one(params.q).slice(0, 80),
    fund: fund === "zakat" || fund === "special" || fund === "not_set" ? fund : "",
    reason: reason === "coupon" || reason === "agreed_fee" ? reason : "",
  };
}

const LEDGER_COLUMNS =
  "id, month, student_id, student_no, full_name, guardian_name, date_of_birth, phone, status, archived_at, enrollment_id, course_name, track_name, fund, reason, coupon_code, standard_amount, charged_amount, amount";

/** Ledger rows for a month range (spec 9.3), newest month first. Never recalculated. */
export async function loadLedger(supabase: Client, range: MonthRange | null, f: LedgerFilters): Promise<LedgerRow[]> {
  let query = supabase.from("discount_ledger_list").select(LEDGER_COLUMNS);
  if (range) query = query.gte("month", range.from).lte("month", range.to);
  if (f.fund) query = query.eq("fund", f.fund);
  if (f.reason) query = query.eq("reason", f.reason);
  const q = f.q.toLowerCase().replace(/^#/, "").replace(/[%_,()]/g, " ").trim();
  if (q) query = query.ilike("search_text", `%${q}%`);
  const { data } = await query.order("month", { ascending: false }).order("full_name").limit(10000);
  return (data ?? []) as LedgerRow[];
}

export type DiscountTotals = { zakat: number; special: number; notSet: number; total: number; students: number; lines: number };

export function ledgerTotals(rows: LedgerRow[]): DiscountTotals {
  const sum = (fund: Fund) => rows.filter((r) => r.fund === fund).reduce((s, r) => s + r.amount, 0);
  const zakat = sum("zakat");
  const special = sum("special");
  const notSet = sum("not_set");
  return { zakat, special, notSet, total: zakat + special + notSet, students: new Set(rows.map((r) => r.student_id)).size, lines: rows.length };
}

/** One row per student, course, fund and discount kind (the Zakat & Discount students list). */
export type DiscountStudent = {
  key: string;
  studentId: string;
  studentNo: number;
  name: string;
  guardian: string | null;
  age: number | null;
  phone: string;
  course: string;
  kind: string;
  fund: Fund;
  monthly: number;
  firstMonth: string;
  lastMonth: string;
  months: number;
  total: number;
  status: string;
  archived: boolean;
};

export function groupStudents(rows: LedgerRow[]): DiscountStudent[] {
  const map = new Map<string, DiscountStudent>();
  // Rows come newest first, so the first row of a group sets the current monthly amount.
  for (const r of rows) {
    const kind = r.reason === "coupon" ? `Coupon ${r.coupon_code ?? ""}`.trim() : "Agreed fee";
    const key = `${r.student_id}|${r.enrollment_id}|${r.fund}|${kind}`;
    const g = map.get(key);
    if (g) {
      g.firstMonth = r.month < g.firstMonth ? r.month : g.firstMonth;
      g.lastMonth = r.month > g.lastMonth ? r.month : g.lastMonth;
      g.months += 1;
      g.total += r.amount;
    } else {
      map.set(key, {
        key,
        studentId: r.student_id,
        studentNo: r.student_no,
        name: r.full_name,
        guardian: r.guardian_name,
        age: r.date_of_birth ? ageOn(r.date_of_birth) : null,
        phone: r.phone,
        course: r.course_name + (r.track_name ? ` · ${r.track_name}` : ""),
        kind,
        fund: r.fund,
        monthly: r.amount,
        firstMonth: r.month,
        lastMonth: r.month,
        months: 1,
        total: r.amount,
        status: r.archived_at ? "archived" : r.status,
        archived: Boolean(r.archived_at),
      });
    }
  }
  return [...map.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
}

/** Discount totals by month and fund (the Discounts report). */
export function totalsByMonth(rows: LedgerRow[]) {
  const map = new Map<string, { month: string; zakat: number; special: number; notSet: number; students: Set<string> }>();
  for (const r of rows) {
    const m = map.get(r.month) ?? { month: r.month, zakat: 0, special: 0, notSet: 0, students: new Set<string>() };
    if (r.fund === "zakat") m.zakat += r.amount;
    else if (r.fund === "special") m.special += r.amount;
    else m.notSet += r.amount;
    m.students.add(r.student_id);
    map.set(r.month, m);
  }
  return [...map.values()]
    .sort((a, b) => a.month.localeCompare(b.month))
    .map((m) => ({ month: m.month, zakat: m.zakat, special: m.special, notSet: m.notSet, total: m.zakat + m.special + m.notSet, students: m.students.size }));
}

export type NoFundRow = {
  enrollmentId: string;
  studentId: string;
  studentNo: number;
  name: string;
  course: string;
  agreedFee: number;
};

/** Open enrollments with a reduced agreed fee but no fund, so an admin can fix them (spec 9.3). */
export async function loadAgreedWithoutFund(supabase: Client, current: string): Promise<NoFundRow[]> {
  const { data } = await supabase
    .from("enrollments")
    .select("id, student_id, agreed_fee, end_month, courses(name), tracks(name), students!inner(student_no, first_name, last_name, archived_at)")
    .not("agreed_fee", "is", null)
    .eq("agreed_fee_fund", "not_set")
    .or(`end_month.is.null,end_month.gte.${current}`)
    .is("students.archived_at", null)
    .limit(500);
  return (data ?? []).map((e) => {
    const s = e.students as unknown as { student_no: number; first_name: string; last_name: string };
    const c = e.courses as unknown as { name: string } | null;
    const t = e.tracks as unknown as { name: string } | null;
    return {
      enrollmentId: e.id,
      studentId: e.student_id,
      studentNo: s.student_no,
      name: `${s.first_name} ${s.last_name}`,
      course: [c?.name ?? "No course", t?.name].filter(Boolean).join(" · "),
      agreedFee: e.agreed_fee ?? 0,
    };
  });
}
