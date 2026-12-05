import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { SearchParams } from "@/lib/pagination";
import type { Database } from "@/lib/supabase/database.types";

type Client = SupabaseClient<Database>;

export type UnpaidFilters = { q: string; month: string; scope: "" | "earlier" | "current" };

export type UnpaidRow = {
  billId: string;
  studentId: string;
  studentNo: number;
  name: string;
  guardian: string | null;
  phone: string;
  month: string;
  charges: number;
  paid: number;
  balance: number;
  status: string;
  archived: boolean;
};

function one(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
}

export function readUnpaidFilters(params: SearchParams): UnpaidFilters {
  const scope = one(params.scope);
  const month = one(params.month);
  return {
    q: one(params.q).slice(0, 80),
    month: /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? `${month}-01` : "",
    scope: scope === "earlier" || scope === "current" ? scope : "",
  };
}

const norm = (s: string) => s.toLowerCase().replace(/[\s'’\-.]/g, "");

/**
 * Every month with money still owed (spec 8.4), oldest first. A school of
 * this size has at most a few hundred, so they are filtered in memory.
 */
export async function loadUnpaid(supabase: Client, f: UnpaidFilters, current: string): Promise<UnpaidRow[]> {
  const { data: bills } = await supabase
    .from("bill_summary")
    .select("id, student_id, bill_month, charges, paid, balance, status")
    .gt("balance", 0)
    .order("bill_month")
    .limit(5000);
  const ids = [...new Set((bills ?? []).map((b) => b.student_id).filter((x): x is string => Boolean(x)))];
  const { data: students } = ids.length
    ? await supabase.from("students").select("id, student_no, first_name, last_name, guardian_name, phone, archived_at").in("id", ids)
    : { data: [] as never[] };
  const byId = new Map((students ?? []).map((s) => [s.id, s]));

  const q = norm(f.q.replace(/^#/, ""));
  return (bills ?? [])
    .map((b): UnpaidRow | null => {
      const s = b.student_id ? byId.get(b.student_id) : undefined;
      if (!s || !b.id || !b.bill_month) return null;
      return {
        billId: b.id,
        studentId: s.id,
        studentNo: s.student_no,
        name: `${s.first_name} ${s.last_name}`,
        guardian: s.guardian_name,
        phone: s.phone,
        month: b.bill_month,
        charges: b.charges ?? 0,
        paid: b.paid ?? 0,
        balance: b.balance ?? 0,
        status: b.status ?? "unpaid",
        archived: Boolean(s.archived_at),
      };
    })
    .filter((r): r is UnpaidRow => r !== null)
    .filter((r) => {
      if (f.month && r.month !== f.month) return false;
      if (f.scope === "earlier" && r.month >= current) return false;
      if (f.scope === "current" && r.month !== current) return false;
      if (!q) return true;
      return [r.name, r.guardian ?? "", String(r.studentNo), r.phone.replace(/\D/g, "")].some((v) => norm(v).includes(q));
    })
    .sort((a, b) => a.month.localeCompare(b.month) || a.name.localeCompare(b.name));
}
