import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { REFERRALS } from "@/lib/enrollment";
import { CREATED_VIA, STATUSES, type StudentStatus } from "@/lib/students";
import type { Database } from "@/lib/supabase/database.types";
import type { MarkCounts } from "@/lib/teaching";

type Client = SupabaseClient<Database>;

export type DashboardStats = {
  today: string;
  active_students: number;
  pending: number;
  review: number;
  teachers: number;
  collected_month: number;
  payments_month: number;
  outstanding: number;
  owing_students: number;
  marks: MarkCounts;
  kits: number;
  transport_not_set: number;
  statuses: Partial<Record<StudentStatus, number>>;
  courses: { course: string; track: string | null; count: number }[];
  weeks: { week: string; count: number }[];
  referrals: Record<string, number>;
  created_via: Record<string, number>;
};

const EMPTY: DashboardStats = {
  today: "",
  active_students: 0,
  pending: 0,
  review: 0,
  teachers: 0,
  collected_month: 0,
  payments_month: 0,
  outstanding: 0,
  owing_students: 0,
  marks: { present: 0, absent: 0, late: 0, excused: 0 },
  kits: 0,
  transport_not_set: 0,
  statuses: {},
  courses: [],
  weeks: [],
  referrals: {},
  created_via: {},
};

/** Every dashboard figure in one call (public.dashboard_stats; RLS applies). */
export async function loadDashboardStats(supabase: Client): Promise<DashboardStats> {
  const { data, error } = await supabase.rpc("dashboard_stats");
  if (error || !data) return EMPTY;
  return { ...EMPTY, ...(data as unknown as Partial<DashboardStats>) };
}

export async function loadCollectedByCourse(supabase: Client, from: string, to: string) {
  const { data } = await supabase.rpc("collected_by_course", { p_from: from, p_to: to });
  return (data ?? []).map((r) => ({ label: r.label, amount: Number(r.amount) }));
}

/** Status overview rows in the spec's order (12.3), with the share of all students. */
export function statusRows(stats: DashboardStats) {
  const order: StudentStatus[] = ["pending", "pending_review", "contacted", "enrolled", "left", "cancelled"];
  const total = order.reduce((s, k) => s + (stats.statuses[k] ?? 0), 0);
  return order.map((k) => {
    const count = stats.statuses[k] ?? 0;
    return {
      status: k,
      label: STATUSES.find((x) => x.value === k)?.label ?? k,
      count,
      percent: total ? Math.round((count / total) * 100) : 0,
    };
  });
}

/** Courses with their tracks, biggest course first within the database order. */
export function courseRows(stats: DashboardStats) {
  const byCourse = new Map<string, { course: string; count: number; tracks: { track: string; count: number }[] }>();
  for (const r of stats.courses) {
    const c = byCourse.get(r.course) ?? { course: r.course, count: 0, tracks: [] };
    c.count += r.count;
    c.tracks.push({ track: r.track ?? "No track", count: r.count });
    byCourse.set(r.course, c);
  }
  return [...byCourse.values()];
}

export function referralRows(stats: DashboardStats) {
  const labels: Record<string, string> = { ...REFERRALS, not_given: "Not given" };
  return Object.entries(stats.referrals)
    .map(([key, count]) => ({ label: labels[key] ?? key, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

export function createdViaRows(stats: DashboardStats) {
  return (Object.keys(CREATED_VIA) as (keyof typeof CREATED_VIA)[]).map((k) => ({
    label: k === "website" ? "From the website" : CREATED_VIA[k],
    count: stats.created_via[k] ?? 0,
  }));
}
