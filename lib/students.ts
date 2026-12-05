import type { BadgeTone } from "@/components/ui/badge";
import type { SearchParams } from "@/lib/pagination";
import type { Database } from "@/lib/supabase/database.types";

export type StudentStatus = Database["public"]["Enums"]["student_status"];

export const STATUSES: { value: StudentStatus; label: string; tone: BadgeTone }[] = [
  { value: "pending", label: "Pending", tone: "info" },
  { value: "pending_review", label: "Pending review", tone: "warning" },
  { value: "contacted", label: "Contacted", tone: "violet" },
  { value: "enrolled", label: "Enrolled", tone: "success" },
  { value: "left", label: "Left", tone: "neutral" },
  { value: "cancelled", label: "Cancelled", tone: "neutral" },
];

export function statusMeta(status: StudentStatus) {
  return STATUSES.find((s) => s.value === status) ?? STATUSES[0];
}

export function studentNo(n: number): string {
  return `#${n}`;
}

export const CREATED_VIA = { website: "Website form", admin: "Added by admin", import: "Imported" } as const;

export type StudentView = "all" | "new" | "archived";

export type StudentFilters = {
  q: string;
  status: StudentStatus | "";
  course: string;
  track: string;
  existing: "yes" | "no" | "";
  /** Students now in this teacher's active classes (resolved with studentIdsForTeacher). */
  teacher: string;
};

function one(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function readStudentFilters(params: SearchParams): StudentFilters {
  const status = one(params.status);
  const existing = one(params.existing);
  const course = one(params.course);
  const track = one(params.track);
  const teacher = one(params.teacher);
  return {
    q: one(params.q).slice(0, 80),
    status: STATUSES.some((s) => s.value === status) ? (status as StudentStatus) : "",
    course: UUID.test(course) ? course : "",
    track: UUID.test(track) ? track : "",
    existing: existing === "yes" || existing === "no" ? existing : "",
    teacher: UUID.test(teacher) ? teacher : "",
  };
}

/** Search text safe for a PostgREST ilike filter; phone-like input becomes digits. */
export function searchTerm(q: string): string | null {
  const cleaned = q.replace(/[%*,()"\\]/g, " ").trim().toLowerCase();
  if (!cleaned) return null;
  if (/^[\d\s\-+.()]+$/.test(q.trim())) {
    const digits = q.replace(/\D/g, "").replace(/^0+/, "");
    return digits || null;
  }
  return cleaned.replace(/^#/, "");
}

type Query = {
  eq(column: string, value: unknown): Query;
  is(column: string, value: null): Query;
  not(column: string, op: string, value: unknown): Query;
  or(filters: string): Query;
  contains(column: string, value: unknown): Query;
  ilike(column: string, pattern: string): Query;
  in(column: string, values: unknown[]): Query;
};

/**
 * Apply the list view and filters to a student_list query. `teacherStudents` is
 * the result of studentIdsForTeacher when the teacher filter is set.
 */
export function applyStudentFilters<Q>(query: Q, view: StudentView, f: StudentFilters, teacherStudents?: string[] | null): Q {
  let q = query as unknown as Query;
  if (f.teacher && teacherStudents) q = q.in("id", teacherStudents.length ? teacherStudents : ["00000000-0000-0000-0000-000000000000"]);
  if (view === "archived") q = q.not("archived_at", "is", null);
  else q = q.is("archived_at", null);
  if (view === "new") q = q.or("status.in.(pending,pending_review),has_unstarted.is.true");
  if (f.status) q = q.eq("status", f.status);
  if (f.course) q = q.contains("course_ids", [f.course]);
  if (f.track) q = q.contains("track_ids", [f.track]);
  if (f.existing) q = q.eq("existing_student", f.existing === "yes");
  const term = searchTerm(f.q);
  if (term) q = q.ilike("search_text", `%${term}%`);
  return q as unknown as Q;
}

/** The list URL to return to from a profile or receipt: an in-app list only. */
export function safeReturnPath(value: string | null | undefined, fallback = "/students"): string {
  if (!value) return fallback;
  const allowed = ["/students", "/notifications", "/billing", "/scholarships", "/teachers", "/classes", "/attendance", "/dashboard", "/search"].some((p) => value.startsWith(p));
  if (!allowed || value.startsWith("//") || value.includes("\\")) return fallback;
  return value.slice(0, 500);
}
