// Shared by server and client code: labels and small helpers for teachers,
// classes, the routine and attendance (spec 6, 7).
import type { BadgeTone } from "@/components/ui/badge";
import { WEEKDAYS, type Weekday } from "@/lib/enrollment";
import { formatDate } from "@/lib/format";
import type { Database } from "@/lib/supabase/database.types";

type Enums = Database["public"]["Enums"];
export type EmploymentType = Enums["employment_type"];
export type TeacherStatus = Enums["teacher_status"];
export type ClassStatus = Enums["class_status"];
export type AttendanceMark = Enums["attendance_mark"];

export const EMPLOYMENT: Record<EmploymentType, string> = {
  full_time: "Full time",
  part_time: "Part time",
  volunteer: "Volunteer",
};

export const MARKS: { value: AttendanceMark; label: string; short: string; tone: BadgeTone }[] = [
  { value: "present", label: "Present", short: "P", tone: "success" },
  { value: "absent", label: "Absent", short: "A", tone: "danger" },
  { value: "late", label: "Late", short: "L", tone: "warning" },
  { value: "excused", label: "Excused", short: "E", tone: "info" },
];

export function markMeta(mark: AttendanceMark) {
  return MARKS.find((m) => m.value === mark) ?? MARKS[0];
}

export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** "2026-03-01" (a date with no time) → "1 Mar 2026". */
export function formatDay(iso: string | null | undefined): string {
  return iso ? formatDate(`${iso.slice(0, 10)}T12:00:00+09:00`) : "—";
}

/** Service length between two ISO dates: "2 years 3 months", "4 months", "Less than a month". */
export function serviceLength(fromIso: string, toIso: string): string {
  const [fy, fm, fd] = fromIso.slice(0, 10).split("-").map(Number);
  const [ty, tm, td] = toIso.slice(0, 10).split("-").map(Number);
  let months = (ty - fy) * 12 + (tm - fm) - (td < fd ? 1 : 0);
  if (!Number.isFinite(months) || months < 1) return "Less than a month";
  const years = Math.floor(months / 12);
  months -= years * 12;
  const parts = [];
  if (years) parts.push(`${years} ${years === 1 ? "year" : "years"}`);
  if (months) parts.push(`${months} ${months === 1 ? "month" : "months"}`);
  return parts.join(" ");
}

// ---------------------------------------------------------------------------
// Weekly slots
// ---------------------------------------------------------------------------
export type Slot = { day: Weekday; starts_at: string; ends_at: string };

export const DAY_ORDER: Weekday[] = WEEKDAYS.map((d) => d.value);

export function dayShort(day: string): string {
  return WEEKDAYS.find((d) => d.value === day)?.short ?? day;
}

export function dayLong(day: string): string {
  return WEEKDAYS.find((d) => d.value === day)?.label ?? day;
}

/** "Sat 10:00–11:30, Sun 10:00–11:30". */
export function slotsLabel(slots: readonly Slot[] | null | undefined): string {
  if (!slots || slots.length === 0) return "No times set";
  return [...slots]
    .sort((a, b) => DAY_ORDER.indexOf(a.day) - DAY_ORDER.indexOf(b.day) || a.starts_at.localeCompare(b.starts_at))
    .map((s) => `${dayShort(s.day)} ${s.starts_at.slice(0, 5)}–${s.ends_at.slice(0, 5)}`)
    .join(", ");
}

/** The weekday of an ISO date (YYYY-MM-DD). */
export function weekdayOf(iso: string): Weekday {
  const [y, m, d] = iso.split("-").map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday
  return (["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const)[dow];
}

/** Add days to an ISO date. */
export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** "Saturday 5 December 2026". */
export function formatLongDay(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${iso}T00:00:00Z`));
}

// ---------------------------------------------------------------------------
// Warnings returned by save_class and assign_to_class ("Save anyway", "Assign anyway")
// ---------------------------------------------------------------------------
export type ClassWarning = { code: string } & Record<string, unknown>;

const s = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));

export function warningText(w: ClassWarning): string {
  switch (w.code) {
    case "clash_teacher":
      return `The teacher already teaches ${s(w.other_class)} on ${dayLong(s(w.day))} ${s(w.other_starts_at)}–${s(w.other_ends_at)}, which overlaps ${s(w.starts_at)}–${s(w.ends_at)}.`;
    case "clash_room":
      return `The room is already used by ${s(w.other_class)} on ${dayLong(s(w.day))} ${s(w.other_starts_at)}–${s(w.other_ends_at)}, which overlaps ${s(w.starts_at)}–${s(w.ends_at)}.`;
    case "clash_student":
      return `The student is already in ${s(w.other_class)} on ${dayLong(s(w.day))} ${s(w.other_starts_at)}–${s(w.other_ends_at)}, which overlaps ${s(w.starts_at)}–${s(w.ends_at)}.`;
    case "teacher_course":
      return `${s(w.teacher)} is not recorded as teaching this course or track.`;
    case "over_capacity":
      return `The class has ${s(w.members)} students, more than the capacity of ${s(w.capacity)}.`;
    case "full":
      return `The class is full: ${s(w.members)} of ${s(w.capacity)} places are taken.`;
    case "days": {
      const pref = Array.isArray(w.preferred) ? (w.preferred as string[]).map(dayShort).join(", ") : "";
      const days = Array.isArray(w.class_days) ? (w.class_days as string[]).map(dayShort).join(", ") : "";
      return `The student prefers ${pref}, but the class meets on ${days}.`;
    }
    case "gender":
      return `The student asked for a ${s(w.preference)} teacher; ${s(w.teacher)} is ${s(w.teacher_gender)}.`;
    case "track":
      return `The class is for ${s(w.class_track)}; the student enrolled for ${s(w.enrollment_track) || "no track"}.`;
    default:
      return "Something needs a look before saving.";
  }
}

// ---------------------------------------------------------------------------
// Attendance rate: (Present + Late) ÷ (all marks − Excused). Owner decision.
// ---------------------------------------------------------------------------
export type MarkCounts = { present: number; absent: number; late: number; excused: number };

export function emptyCounts(): MarkCounts {
  return { present: 0, absent: 0, late: 0, excused: 0 };
}

/** Percentage 0–100, or null when there is nothing to count. */
export function attendanceRate(c: MarkCounts): number | null {
  const counted = c.present + c.absent + c.late;
  if (counted === 0) return null;
  return Math.round(((c.present + c.late) / counted) * 100);
}
