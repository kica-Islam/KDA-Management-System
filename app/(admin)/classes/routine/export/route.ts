import type { NextRequest } from "next/server";
import { findCurrentAdmin } from "@/lib/auth";
import { loadRoutine, readRoutineFilters, routineFlags } from "@/lib/classes";
import { type Cell, fileResponse, fileStamp, toCsv, toXlsx } from "@/lib/export";
import { createClient } from "@/lib/supabase/server";
import { DAY_ORDER, dayLong } from "@/lib/teaching";

/**
 * The weekly routine (spec 7.2). Excel: a timetable sheet (time × day) and a
 * list of every slot. CSV: the list.
 */
export async function GET(request: NextRequest) {
  if (!(await findCurrentAdmin())) return new Response("Not signed in.", { status: 401 });
  const sp = Object.fromEntries(request.nextUrl.searchParams.entries());
  const format = sp.format === "csv" ? "csv" : "xlsx";
  const slots = await loadRoutine(await createClient(), readRoutineFilters(sp));
  slots.sort((a, b) => DAY_ORDER.indexOf(a.day) - DAY_ORDER.indexOf(b.day) || a.starts_at.localeCompare(b.starts_at) || a.class_name.localeCompare(b.class_name));

  const listHeaders = ["Day", "Starts", "Ends", "Class", "Course", "Track", "Teacher", "Room", "Students", "Capacity", "Clash"];
  const list: Cell[][] = slots.map((s) => [
    dayLong(s.day),
    s.starts_at,
    s.ends_at,
    s.class_name,
    s.course_name,
    s.track_name,
    s.teacher_name,
    s.room_name,
    s.members,
    s.capacity,
    routineFlags(s).join(", ") || null,
  ]);

  const name = `routine-${fileStamp()}`;
  if (format === "csv") return fileResponse(toCsv(listHeaders, list), `${name}.csv`, "csv");

  const days = DAY_ORDER.filter((d) => slots.some((s) => s.day === d));
  const ranges = Array.from(new Set(slots.map((s) => `${s.starts_at}–${s.ends_at}`))).sort();
  const grid: Cell[][] = ranges.map((range) => [
    range,
    ...days.map((d) =>
      slots
        .filter((s) => s.day === d && `${s.starts_at}–${s.ends_at}` === range)
        .map((s) => `${s.class_name} (${[s.teacher_name, s.room_name].filter(Boolean).join(", ") || "no teacher or room"})${routineFlags(s).length ? " [clash]" : ""}`)
        .join("\n") || null,
    ),
  ]);

  return fileResponse(
    toXlsx([
      { name: "Timetable", headers: ["Time", ...days.map(dayLong)], rows: grid, widths: [13, ...days.map(() => 34)] },
      { name: "All slots", headers: listHeaders, rows: list, widths: [11, 8, 8, 28, 16, 14, 20, 14, 9, 9, 22] },
    ]),
    `${name}.xlsx`,
    "xlsx",
  );
}
