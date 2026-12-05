import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Weekday } from "@/lib/enrollment";
import type { SearchParams } from "@/lib/pagination";
import { currentMonth } from "@/lib/student-profile";
import type { Database } from "@/lib/supabase/database.types";
import { type ClassStatus, type Slot, UUID_PATTERN } from "@/lib/teaching";

type Client = SupabaseClient<Database>;

export type ClassRow = {
  id: string;
  name: string;
  course_id: string;
  course_name: string;
  track_id: string | null;
  track_name: string | null;
  teacher_id: string | null;
  teacher_name: string | null;
  teacher_gender: "male" | "female" | null;
  room_id: string | null;
  room_name: string | null;
  capacity: number | null;
  status: ClassStatus;
  note: string | null;
  members: number;
  slots: Slot[];
};

const CLASS_COLUMNS =
  "id, name, course_id, course_name, track_id, track_name, teacher_id, teacher_name, teacher_gender, room_id, room_name, capacity, status, note, members, slots";

export type ClassFilters = { q: string; course: string; teacher: string; status: ClassStatus | "" };

function one(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
}

const uuidOr = (v: string) => (UUID_PATTERN.test(v) ? v : "");

export function readClassFilters(params: SearchParams): ClassFilters {
  const status = one(params.status);
  return {
    q: one(params.q).slice(0, 80),
    course: uuidOr(one(params.course)),
    teacher: uuidOr(one(params.teacher)),
    status: status === "active" || status === "closed" ? status : "",
  };
}

export async function loadClasses(supabase: Client, f: ClassFilters = { q: "", course: "", teacher: "", status: "" }): Promise<ClassRow[]> {
  let query = supabase.from("class_list").select(CLASS_COLUMNS).order("status").order("name").limit(1000);
  if (f.course) query = query.eq("course_id", f.course);
  if (f.teacher) query = query.eq("teacher_id", f.teacher);
  if (f.status) query = query.eq("status", f.status);
  const q = f.q.toLowerCase().replace(/[%_,()"\\*]/g, " ").trim();
  if (q) query = query.ilike("search_text", `%${q}%`);
  const { data } = await query;
  return (data ?? []).map(toClassRow);
}

function toClassRow(r: Record<string, unknown>): ClassRow {
  return { ...(r as unknown as ClassRow), members: Number(r.members ?? 0), slots: (r.slots as Slot[] | null) ?? [] };
}

export async function loadClass(supabase: Client, id: string): Promise<ClassRow | null> {
  if (!UUID_PATTERN.test(id)) return null;
  const { data } = await supabase.from("class_list").select(CLASS_COLUMNS).eq("id", id).maybeSingle();
  return data ? toClassRow(data) : null;
}

export type RosterRow = {
  id: string;
  enrollment_id: string;
  student_id: string;
  student_no: number;
  student_name: string;
  gender: "male" | "female" | null;
  student_status: string;
  archived_at: string | null;
  joined_on: string;
  left_on: string | null;
  preferred_days: Weekday[];
  teacher_pref: "male" | "female" | "none";
  track_name: string | null;
};

export async function loadRoster(supabase: Client, classId: string): Promise<RosterRow[]> {
  const { data } = await supabase
    .from("class_roster")
    .select("id, enrollment_id, student_id, student_no, student_name, gender, student_status, archived_at, joined_on, left_on, preferred_days, teacher_pref, track_name")
    .eq("class_id", classId)
    .order("student_name");
  return (data ?? []) as unknown as RosterRow[];
}

export type EligibleEnrollment = {
  enrollment_id: string;
  student_id: string;
  student_no: number;
  student_name: string;
  gender: "male" | "female" | null;
  track_name: string | null;
  preferred_days: Weekday[];
  teacher_pref: "male" | "female" | "none";
  other_classes: string[];
};

/**
 * Open enrollments for the class's course whose student is current, minus the
 * ones already in this class: the people who can be added (spec 7.1).
 */
export async function loadEligible(supabase: Client, cls: Pick<ClassRow, "id" | "course_id">): Promise<EligibleEnrollment[]> {
  const month = currentMonth();
  const { data } = await supabase
    .from("enrollments")
    .select(
      "id, student_id, start_month, end_month, preferred_days, teacher_pref, tracks(name), students!inner(first_name, last_name, student_no, gender, status, archived_at)",
    )
    .eq("course_id", cls.course_id)
    .is("students.archived_at", null)
    .not("students.status", "in", "(left,cancelled)")
    .limit(2000);
  const open = (data ?? []).filter(
    (e) => !(e.start_month === null && e.end_month !== null) && (e.end_month === null || e.end_month >= month),
  );
  if (open.length === 0) return [];
  const { data: memberships } = await supabase
    .from("class_students")
    .select("enrollment_id, class_id, classes(name)")
    .in("enrollment_id", open.map((e) => e.id))
    .is("left_on", null);
  const inThis = new Set((memberships ?? []).filter((m) => m.class_id === cls.id).map((m) => m.enrollment_id));
  const others = new Map<string, string[]>();
  for (const m of memberships ?? []) {
    if (m.class_id === cls.id) continue;
    others.set(m.enrollment_id, [...(others.get(m.enrollment_id) ?? []), m.classes?.name ?? ""]);
  }
  return open
    .filter((e) => !inThis.has(e.id))
    .map((e) => ({
      enrollment_id: e.id,
      student_id: e.student_id,
      student_no: e.students.student_no,
      student_name: `${e.students.first_name} ${e.students.last_name}`,
      gender: e.students.gender,
      track_name: e.tracks?.name ?? null,
      preferred_days: (e.preferred_days ?? []) as Weekday[],
      teacher_pref: e.teacher_pref,
      other_classes: others.get(e.id) ?? [],
    }))
    .sort((a, b) => a.student_name.localeCompare(b.student_name));
}

export type RoomRow = {
  id: string;
  name: string;
  capacity: number | null;
  note: string | null;
  active: boolean;
  classes: number;
};

export async function loadRooms(supabase: Client, { activeOnly = false } = {}): Promise<RoomRow[]> {
  let query = supabase.from("rooms").select("id, name, capacity, note, active, classes(count)").order("name");
  if (activeOnly) query = query.eq("active", true);
  const { data } = await query;
  return (data ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    capacity: r.capacity,
    note: r.note,
    active: r.active,
    classes: (r.classes as unknown as { count: number }[] | null)?.[0]?.count ?? 0,
  }));
}

export type RoutineSlot = {
  id: string;
  class_id: string;
  class_name: string;
  day: Weekday;
  starts_at: string;
  ends_at: string;
  course_id: string;
  course_name: string;
  track_name: string | null;
  teacher_id: string | null;
  teacher_name: string | null;
  room_id: string | null;
  room_name: string | null;
  members: number;
  capacity: number | null;
  teacher_clash: boolean;
  room_clash: boolean;
};

export type RoutineFilters = { teacher: string; room: string; course: string };

export function readRoutineFilters(params: SearchParams): RoutineFilters {
  return { teacher: uuidOr(one(params.teacher)), room: uuidOr(one(params.room)), course: uuidOr(one(params.course)) };
}

export async function loadRoutine(supabase: Client, f: RoutineFilters): Promise<RoutineSlot[]> {
  let query = supabase.from("routine_slots").select("*").order("starts_at").limit(2000);
  if (f.teacher) query = query.eq("teacher_id", f.teacher);
  if (f.room) query = query.eq("room_id", f.room);
  if (f.course) query = query.eq("course_id", f.course);
  const { data } = await query;
  return (data ?? []) as unknown as RoutineSlot[];
}

export function routineFlags(s: Pick<RoutineSlot, "teacher_clash" | "room_clash">): string[] {
  return [s.teacher_clash ? "Teacher booked twice" : "", s.room_clash ? "Room booked twice" : ""].filter(Boolean);
}
