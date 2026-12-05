import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { FamilyOption, StudentOption } from "@/components/billing/family-controls";
import type { SearchParams } from "@/lib/pagination";
import type { Database } from "@/lib/supabase/database.types";

type Client = SupabaseClient<Database>;

export type FamilyRow = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  note: string | null;
  children: number;
  child_names: string[];
  monthly_fee: number;
  due_this_month: number;
  paid_this_month: number;
  balance_this_month: number;
  owed_earlier: number;
  owed_months: number;
};

export const FAMILY_COLUMNS =
  "id, name, email, phone, note, children, child_names, monthly_fee, due_this_month, paid_this_month, balance_this_month, owed_earlier, owed_months";

export type FamilyFilters = { q: string; state: "" | "owes" | "clear" | "empty" };

function one(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
}

export function readFamilyFilters(params: SearchParams): FamilyFilters {
  const state = one(params.state);
  return {
    q: one(params.q).slice(0, 80),
    state: state === "owes" || state === "clear" || state === "empty" ? state : "",
  };
}

export async function loadFamilies(supabase: Client, f: FamilyFilters = { q: "", state: "" }): Promise<FamilyRow[]> {
  let query = supabase.from("family_list").select(FAMILY_COLUMNS).order("name").limit(2000);
  const q = f.q.toLowerCase().replace(/[%_,()]/g, " ").trim();
  if (q) {
    const digits = q.replace(/\D/g, "");
    query = query.or(
      [`search_text.ilike.%${q}%`, digits.length >= 4 ? `search_text.ilike.%${digits}%` : ""].filter(Boolean).join(","),
    );
  }
  const { data } = await query;
  const rows = (data ?? []) as FamilyRow[];
  return rows.filter((r) => {
    if (f.state === "owes") return r.balance_this_month + r.owed_earlier > 0;
    if (f.state === "clear") return r.children > 0 && r.balance_this_month + r.owed_earlier === 0;
    if (f.state === "empty") return r.children === 0;
    return true;
  });
}

export function toFamilyOption(r: FamilyRow, matchedOn?: string): FamilyOption {
  return { id: r.id, name: r.name, monthlyFee: r.monthly_fee, children: r.children, matchedOn };
}

/** A student's current monthly fee (courses after discounts plus paid transport). */
export async function monthlyFees(supabase: Client, ids: string[]): Promise<Map<string, number>> {
  if (ids.length === 0) return new Map();
  const { data } = await supabase.from("student_billing").select("id, monthly_fee, on_billing").in("id", ids);
  return new Map((data ?? []).map((r) => [r.id as string, r.on_billing ? (r.monthly_fee ?? 0) : 0]));
}

type Suggestion = { kind: string; family_id: string | null; student_id: string | null; name: string; matched_on: string };

/** Everything the student profile needs to join or start a family (spec 8.6). */
export async function loadFamilyChoices(supabase: Client, studentId: string) {
  const [sugg, families] = await Promise.all([
    supabase.rpc("family_suggestions", { p_student_id: studentId }),
    loadFamilies(supabase),
  ]);
  const suggestions = (sugg.data ?? []) as Suggestion[];
  const matchedFamilies = new Map(suggestions.filter((s) => s.kind === "family" && s.family_id).map((s) => [s.family_id as string, s.matched_on]));
  const siblingRows = suggestions.filter((s) => s.kind === "student" && s.student_id);
  const fees = await monthlyFees(supabase, [studentId, ...siblingRows.map((s) => s.student_id as string)]);
  const { data: sibStudents } = siblingRows.length
    ? await supabase.from("students").select("id, student_no").in("id", siblingRows.map((s) => s.student_id as string))
    : { data: [] as { id: string; student_no: number }[] };
  const numbers = new Map((sibStudents ?? []).map((s) => [s.id, s.student_no]));

  const suggestedFamilies: FamilyOption[] = families.filter((f) => matchedFamilies.has(f.id)).map((f) => toFamilyOption(f, matchedFamilies.get(f.id)));
  const otherFamilies: FamilyOption[] = families.filter((f) => !matchedFamilies.has(f.id)).map((f) => toFamilyOption(f));
  const siblings: StudentOption[] = siblingRows.map((s) => ({
    id: s.student_id as string,
    name: s.name,
    studentNo: numbers.get(s.student_id as string) ?? 0,
    monthlyFee: fees.get(s.student_id as string) ?? 0,
    matchedOn: s.matched_on,
  }));
  return { suggestedFamilies, otherFamilies, siblings, ownFee: fees.get(studentId) ?? 0 };
}
