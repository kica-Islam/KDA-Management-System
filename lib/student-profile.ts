import "server-only";
import { cache } from "react";
import { seoulToday } from "@/lib/age";
import type { Database } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

export type StudentRow = Database["public"]["Tables"]["students"]["Row"];
type EnrollmentRow = Database["public"]["Tables"]["enrollments"]["Row"];
type Fund = Database["public"]["Enums"]["discount_fund"];

export type EnrollmentView = EnrollmentRow & {
  course_name: string | null;
  track_name: string | null;
  /** not_started: no start month yet; active: running; ended: last month is in the past (or it never started and was closed). */
  state: "not_started" | "active" | "ended";
  fee: { standard_fee: number; discount: number; net: number; source: string | null; fund: Fund | null; coupon_code: string | null };
  coupon: { code: string; discount_amount: number; zakat_declared: boolean; redeemed_at: string } | null;
};

export function currentMonth(): string {
  const { y, m } = seoulToday();
  return `${y}-${String(m).padStart(2, "0")}-01`;
}

function stateOf(e: EnrollmentRow, month: string): EnrollmentView["state"] {
  if (e.end_month && e.end_month < month) return "ended";
  if (!e.start_month) return e.end_month ? "ended" : "not_started";
  return "active";
}

/** One student with their courses, fees and coupons. Cached per request. */
export const loadStudentProfile = cache(async (id: string) => {
  const supabase = await createClient();
  const { data: student } = await supabase.from("students").select("*").eq("id", id).maybeSingle();
  if (!student) return null;

  const month = currentMonth();
  const [{ data: enrollments }, { data: redemptions }] = await Promise.all([
    supabase
      .from("enrollments")
      .select("*, courses(name, sort_order), tracks(name)")
      .eq("student_id", id)
      .order("created_at", { ascending: false }),
    supabase
      .from("coupon_redemptions")
      .select("enrollment_id, discount_amount, zakat_declared, redeemed_at, coupons(code)")
      .eq("student_id", id)
      .is("removed_at", null),
  ]);

  const fees = await Promise.all(
    (enrollments ?? []).map((e) => supabase.rpc("enrollment_fee", { p_enrollment_id: e.id }).single()),
  );

  const views: EnrollmentView[] = (enrollments ?? []).map((e, i) => {
    const { courses, tracks, ...row } = e as typeof e & { courses: { name: string } | null; tracks: { name: string } | null };
    const r = (redemptions ?? []).find((x) => x.enrollment_id === e.id);
    const f = fees[i].data;
    return {
      ...row,
      course_name: courses?.name ?? null,
      track_name: tracks?.name ?? null,
      state: stateOf(row, month),
      fee: {
        standard_fee: f?.standard_fee ?? 0,
        discount: f?.discount ?? 0,
        net: f?.net ?? 0,
        source: f?.source ?? null,
        fund: f?.fund ?? null,
        coupon_code: f?.coupon_code ?? null,
      },
      coupon: r
        ? {
            code: (r.coupons as { code: string } | null)?.code ?? "",
            discount_amount: r.discount_amount,
            zakat_declared: r.zakat_declared,
            redeemed_at: r.redeemed_at,
          }
        : null,
    };
  });

  const order = { active: 0, not_started: 1, ended: 2 } as const;
  views.sort((a, b) => order[a.state] - order[b.state]);

  return { student: student as StudentRow, enrollments: views, month };
});

export type StudentProfile = NonNullable<Awaited<ReturnType<typeof loadStudentProfile>>>;
