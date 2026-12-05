import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { SearchParams } from "@/lib/pagination";
import type { Database } from "@/lib/supabase/database.types";
import { type EmploymentType, type Slot, type TeacherStatus, UUID_PATTERN } from "@/lib/teaching";

type Client = SupabaseClient<Database>;

export type TeacherRow = {
  id: string;
  first_name: string;
  last_name: string;
  full_name: string;
  gender: "male" | "female";
  phone: string | null;
  email: string | null;
  languages: string[];
  joined_on: string;
  employment_type: EmploymentType;
  status: TeacherStatus;
  left_on: string | null;
  course_ids: string[];
  courses_label: string | null;
  class_count: number;
  student_count: number;
  /** Null for plain admins: the database returns no salary to them (RLS). */
  salary: number | null;
  salary_since: string | null;
};

const TEACHER_COLUMNS =
  "id, first_name, last_name, full_name, gender, phone, email, languages, joined_on, employment_type, status, left_on, course_ids, courses_label, class_count, student_count, salary, salary_since";

export type TeacherFilters = { q: string; course: string; status: TeacherStatus | "" };

function one(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
}

export function readTeacherFilters(params: SearchParams): TeacherFilters {
  const course = one(params.course);
  const status = one(params.status);
  return {
    q: one(params.q).slice(0, 80),
    course: UUID_PATTERN.test(course) ? course : "",
    status: status === "active" || status === "inactive" ? status : "",
  };
}

export async function loadTeachers(supabase: Client, f: TeacherFilters = { q: "", course: "", status: "" }): Promise<TeacherRow[]> {
  let query = supabase.from("teacher_list").select(TEACHER_COLUMNS).order("status").order("first_name").order("last_name").limit(1000);
  if (f.course) query = query.contains("course_ids", [f.course]);
  if (f.status) query = query.eq("status", f.status);
  const q = f.q.toLowerCase().replace(/[%_,()"\\*]/g, " ").trim();
  if (q) {
    const digits = q.replace(/\D/g, "");
    const parts = [`search_text.ilike.%${q}%`];
    if (digits.length >= 4 && digits.length === q.replace(/[\s\-+.]/g, "").length) parts.push(`search_text.ilike.%${digits}%`);
    query = query.or(parts.join(","));
  }
  const { data } = await query;
  return (data ?? []) as TeacherRow[];
}

/** Active teachers for pickers (class form, routine and student filters). */
export async function loadTeacherOptions(supabase: Client, { includeInactive = false } = {}) {
  let query = supabase.from("teachers").select("id, first_name, last_name, gender, status").order("first_name").order("last_name");
  if (!includeInactive) query = query.eq("status", "active");
  const { data } = await query;
  return (data ?? []).map((t) => ({
    id: t.id,
    name: `${t.first_name} ${t.last_name}`,
    gender: t.gender,
    active: t.status === "active",
  }));
}

export type TeacherRecord = Database["public"]["Tables"]["teachers"]["Row"] & {
  courses: { course_id: string; track_id: string | null }[];
};

export async function loadTeacher(supabase: Client, id: string): Promise<TeacherRecord | null> {
  if (!UUID_PATTERN.test(id)) return null;
  const { data } = await supabase.from("teachers").select("*, teacher_courses(course_id, track_id)").eq("id", id).maybeSingle();
  if (!data) return null;
  const { teacher_courses, ...rest } = data;
  return { ...rest, courses: teacher_courses ?? [] };
}

export type SalaryEntry = {
  id: number;
  amount: number;
  effective_from: string;
  reason: string | null;
  created_at: string;
  created_by_name: string | null;
};

/** Salary history, newest first. Super Admins only: callers check, and RLS returns nothing to others. */
export async function loadSalaryHistory(supabase: Client, teacherId: string): Promise<SalaryEntry[]> {
  const { data } = await supabase
    .from("teacher_salaries")
    .select("id, amount, effective_from, reason, created_at, created_by")
    .eq("teacher_id", teacherId)
    .order("effective_from", { ascending: false })
    .order("id", { ascending: false });
  const rows = data ?? [];
  const ids = Array.from(new Set(rows.map((r) => r.created_by).filter((v): v is string => Boolean(v))));
  const { data: people } = ids.length
    ? await supabase.from("profiles").select("id, full_name").in("id", ids)
    : { data: [] as { id: string; full_name: string }[] };
  const names = new Map((people ?? []).map((p) => [p.id, p.full_name]));
  return rows.map((r) => ({
    id: r.id,
    amount: r.amount,
    effective_from: r.effective_from,
    reason: r.reason,
    created_at: r.created_at,
    created_by_name: r.created_by ? (names.get(r.created_by) ?? null) : null,
  }));
}

export type TeacherClass = {
  id: string;
  name: string;
  course_name: string;
  track_name: string | null;
  room_name: string | null;
  members: number;
  capacity: number | null;
  status: "active" | "closed";
  slots: Slot[];
};

export async function loadTeacherClasses(supabase: Client, teacherId: string): Promise<TeacherClass[]> {
  const { data } = await supabase
    .from("class_list")
    .select("id, name, course_name, track_name, room_name, members, capacity, status, slots")
    .eq("teacher_id", teacherId)
    .order("status")
    .order("name");
  return (data ?? []) as unknown as TeacherClass[];
}

export type TeacherStudent = {
  student_id: string;
  student_no: number;
  student_name: string;
  gender: "male" | "female" | null;
  classes: { id: string; name: string; joined_on: string }[];
};

/** Ids of the students now in a teacher's active classes (student list filter). */
export async function studentIdsForTeacher(supabase: Client, teacherId: string): Promise<string[] | null> {
  if (!teacherId) return null;
  const { data } = await supabase
    .from("class_students")
    .select("student_id, classes!inner(teacher_id, status)")
    .is("left_on", null)
    .eq("classes.teacher_id", teacherId)
    .eq("classes.status", "active");
  return Array.from(new Set((data ?? []).map((r) => r.student_id)));
}

/** Students now in the teacher's active classes, one row per student. */
export async function loadTeacherStudents(supabase: Client, teacherId: string): Promise<TeacherStudent[]> {
  const { data: classes } = await supabase.from("classes").select("id, name").eq("teacher_id", teacherId).eq("status", "active");
  if (!classes?.length) return [];
  const names = new Map(classes.map((c) => [c.id, c.name]));
  const { data } = await supabase
    .from("class_roster")
    .select("class_id, student_id, student_no, student_name, gender, joined_on")
    .in("class_id", classes.map((c) => c.id))
    .is("left_on", null)
    .is("archived_at", null)
    .order("student_name");
  const byStudent = new Map<string, TeacherStudent>();
  for (const r of data ?? []) {
    if (!r.student_id || !r.class_id) continue;
    const row = byStudent.get(r.student_id) ?? {
      student_id: r.student_id,
      student_no: r.student_no ?? 0,
      student_name: r.student_name ?? "",
      gender: r.gender,
      classes: [],
    };
    row.classes.push({ id: r.class_id, name: names.get(r.class_id) ?? "", joined_on: r.joined_on ?? "" });
    byStudent.set(r.student_id, row);
  }
  return Array.from(byStudent.values());
}
