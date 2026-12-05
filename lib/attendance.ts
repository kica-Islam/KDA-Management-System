import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { parseIsoDate, seoulToday, toIsoDate } from "@/lib/age";
import type { ClassRow } from "@/lib/classes";
import type { SearchParams } from "@/lib/pagination";
import type { Database } from "@/lib/supabase/database.types";
import { type AttendanceMark, emptyCounts, type MarkCounts, type Slot, UUID_PATTERN, weekdayOf } from "@/lib/teaching";

type Client = SupabaseClient<Database>;

function one(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
}

export function todaySeoul(): string {
  return toIsoDate(seoulToday());
}

/** ?date= when it is a real date, otherwise today (Asia/Seoul). */
export function readDate(params: SearchParams): string {
  const raw = one(params.date);
  return parseIsoDate(raw) ? raw : todaySeoul();
}

export function countMarks(marks: { mark: AttendanceMark }[]): MarkCounts {
  const c = emptyCounts();
  for (const m of marks) c[m.mark] += 1;
  return c;
}

// ---------------------------------------------------------------------------
// Take Attendance: the classes that meet on a date
// ---------------------------------------------------------------------------
export type DayClass = {
  id: string;
  name: string;
  course_name: string;
  track_name: string | null;
  teacher_name: string | null;
  room_name: string | null;
  /** That day's slots. Empty for a class picked although it does not meet that day. */
  slots: Slot[];
  taken: boolean;
  counts: MarkCounts;
};

export async function loadDayClasses(supabase: Client, date: string): Promise<{ meeting: DayClass[]; others: { id: string; name: string }[] }> {
  const day = weekdayOf(date);
  const [{ data: classes }, { data: records }] = await Promise.all([
    supabase.from("class_list").select("id, name, course_name, track_name, teacher_name, room_name, slots, status").order("name"),
    supabase.from("attendance_records").select("class_id, mark").eq("session_date", date),
  ]);
  const byClass = new Map<string, { mark: AttendanceMark }[]>();
  for (const r of records ?? []) byClass.set(r.class_id, [...(byClass.get(r.class_id) ?? []), { mark: r.mark }]);
  const { data: sessions } = await supabase.from("attendance_sessions").select("class_id").eq("session_date", date);
  const taken = new Set((sessions ?? []).map((s) => s.class_id));

  const meeting: DayClass[] = [];
  const others: { id: string; name: string }[] = [];
  for (const c of classes ?? []) {
    const slots = ((c.slots as Slot[] | null) ?? []).filter((s) => s.day === day);
    const isTaken = taken.has(c.id);
    if (c.status !== "active" && !isTaken) continue;
    if (slots.length || isTaken) {
      meeting.push({
        id: c.id,
        name: c.name,
        course_name: c.course_name,
        track_name: c.track_name,
        teacher_name: c.teacher_name,
        room_name: c.room_name,
        slots,
        taken: isTaken,
        counts: countMarks(byClass.get(c.id) ?? []),
      });
    } else {
      others.push({ id: c.id, name: c.name });
    }
  }
  meeting.sort((a, b) => (a.slots[0]?.starts_at ?? "99").localeCompare(b.slots[0]?.starts_at ?? "99") || a.name.localeCompare(b.name));
  return { meeting, others };
}

// ---------------------------------------------------------------------------
// One class on one date: who was in the class and their marks
// ---------------------------------------------------------------------------
export type SheetRow = {
  student_id: string;
  student_no: number;
  student_name: string;
  mark: AttendanceMark | null;
  note: string;
};

export async function loadSheet(supabase: Client, cls: Pick<ClassRow, "id">, date: string): Promise<{ rows: SheetRow[]; taken: boolean; takenAt: string | null }> {
  const [{ data: members }, { data: session }] = await Promise.all([
    supabase
      .from("class_roster")
      .select("student_id, student_no, student_name, joined_on, left_on")
      .eq("class_id", cls.id)
      .lte("joined_on", date)
      .or(`left_on.is.null,left_on.gte.${date}`)
      .order("student_name"),
    supabase.from("attendance_sessions").select("id, updated_at").eq("class_id", cls.id).eq("session_date", date).maybeSingle(),
  ]);
  const { data: marks } = session
    ? await supabase.from("attendance_marks").select("student_id, mark, note").eq("session_id", session.id)
    : { data: [] as { student_id: string; mark: AttendanceMark; note: string | null }[] };
  const byStudent = new Map((marks ?? []).map((m) => [m.student_id, m]));
  const seen = new Set<string>();
  const rows: SheetRow[] = [];
  for (const m of members ?? []) {
    if (!m.student_id || seen.has(m.student_id)) continue;
    seen.add(m.student_id);
    const mark = byStudent.get(m.student_id);
    rows.push({
      student_id: m.student_id,
      student_no: m.student_no ?? 0,
      student_name: m.student_name ?? "",
      mark: mark?.mark ?? null,
      note: mark?.note ?? "",
    });
  }
  return { rows, taken: Boolean(session), takenAt: session?.updated_at ?? null };
}

// ---------------------------------------------------------------------------
// Attendance Records
// ---------------------------------------------------------------------------
export type RecordFilters = { class: string; q: string; month: string; mark: AttendanceMark | "" };

const MARK_VALUES = ["present", "absent", "late", "excused"] as const;

export function readRecordFilters(params: SearchParams): RecordFilters {
  const cls = one(params.class);
  const month = one(params.month);
  const mark = one(params.mark);
  return {
    class: UUID_PATTERN.test(cls) ? cls : "",
    q: one(params.q).slice(0, 80),
    month: /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : "",
    mark: (MARK_VALUES as readonly string[]).includes(mark) ? (mark as AttendanceMark) : "",
  };
}

export type RecordRow = {
  session_id: string;
  session_date: string;
  class_id: string;
  class_name: string;
  course_name: string;
  student_id: string;
  student_no: number;
  student_name: string;
  mark: AttendanceMark;
  note: string | null;
};

function monthEnd(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}

export async function loadRecords(supabase: Client, f: RecordFilters, limit = 5000): Promise<RecordRow[]> {
  let query = supabase
    .from("attendance_records")
    .select("session_id, session_date, class_id, class_name, course_name, student_id, student_no, student_name, mark, note")
    .order("session_date", { ascending: false })
    .order("class_name")
    .order("student_name")
    .limit(limit);
  if (f.class) query = query.eq("class_id", f.class);
  if (f.mark) query = query.eq("mark", f.mark);
  if (f.month) query = query.gte("session_date", `${f.month}-01`).lte("session_date", monthEnd(f.month));
  const q = f.q.replace(/[%_,()"\\*]/g, " ").trim();
  if (q) query = /^#?\d+$/.test(q) ? query.eq("student_no", Number(q.replace("#", ""))) : query.ilike("student_name", `%${q}%`);
  const { data } = await query;
  return (data ?? []) as RecordRow[];
}

/** The last 12 months, newest first, as YYYY-MM. */
export function recentMonths(count = 12): string[] {
  const { y, m } = seoulToday();
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    return d.toISOString().slice(0, 7);
  });
}

// ---------------------------------------------------------------------------
// Alerts: absent N times in a row (spec 7.3)
// ---------------------------------------------------------------------------
export async function absenceThreshold(supabase: Client): Promise<number> {
  const { data } = await supabase.from("settings").select("value").eq("key", "notifications").maybeSingle();
  const n = Number((data?.value as { absence_threshold?: unknown } | null)?.absence_threshold);
  return Number.isInteger(n) && n >= 1 && n <= 30 ? n : 3;
}

export type StreakRow = {
  class_id: string;
  class_name: string;
  student_id: string;
  student_no: number;
  student_name: string;
  phone: string;
  guardian_name: string | null;
  absences_in_a_row: number;
  since: string;
  last_absent: string;
};

export async function loadStreaks(supabase: Client, threshold: number): Promise<StreakRow[]> {
  const { data } = await supabase
    .from("absence_streaks")
    .select("*")
    .gte("absences_in_a_row", threshold)
    .order("absences_in_a_row", { ascending: false })
    .order("student_name");
  return (data ?? []) as StreakRow[];
}

// ---------------------------------------------------------------------------
// Student profile: rate per month and course
// ---------------------------------------------------------------------------
export type StudentAttendance = {
  courses: {
    course_id: string;
    course_name: string;
    total: MarkCounts;
    months: { month: string; counts: MarkCounts }[];
  }[];
  recent: { session_date: string; class_id: string; class_name: string; mark: AttendanceMark; note: string | null }[];
};

export async function loadStudentAttendance(supabase: Client, studentId: string): Promise<StudentAttendance> {
  const { data } = await supabase
    .from("attendance_records")
    .select("session_date, class_id, class_name, course_id, course_name, mark, note")
    .eq("student_id", studentId)
    .order("session_date", { ascending: false })
    .limit(5000);
  const rows = data ?? [];
  const courses = new Map<string, StudentAttendance["courses"][number]>();
  for (const r of rows) {
    const c = courses.get(r.course_id) ?? { course_id: r.course_id, course_name: r.course_name, total: emptyCounts(), months: [] };
    c.total[r.mark] += 1;
    const month = r.session_date.slice(0, 7);
    let m = c.months.find((x) => x.month === month);
    if (!m) {
      m = { month, counts: emptyCounts() };
      c.months.push(m);
    }
    m.counts[r.mark] += 1;
    courses.set(r.course_id, c);
  }
  return {
    courses: Array.from(courses.values()).sort((a, b) => a.course_name.localeCompare(b.course_name)),
    recent: rows.slice(0, 20).map((r) => ({ session_date: r.session_date, class_id: r.class_id, class_name: r.class_name, mark: r.mark, note: r.note })),
  };
}
