import type { NextRequest } from "next/server";
import { loadRecords, readRecordFilters } from "@/lib/attendance";
import { findCurrentAdmin } from "@/lib/auth";
import { type Cell, fileResponse, fileStamp, toCsv, toXlsx } from "@/lib/export";
import { createClient } from "@/lib/supabase/server";
import { markMeta } from "@/lib/teaching";

const HEADERS = ["Date", "Student ID", "Student", "Class", "Course", "Mark", "Note"];

/** Attendance records with the list's filters (spec 7.3). */
export async function GET(request: NextRequest) {
  if (!(await findCurrentAdmin())) return new Response("Not signed in.", { status: 401 });
  const sp = Object.fromEntries(request.nextUrl.searchParams.entries());
  const format = sp.format === "csv" ? "csv" : "xlsx";
  const records = await loadRecords(await createClient(), readRecordFilters(sp), 20000);
  const cells: Cell[][] = records.map((r) => [r.session_date, r.student_no, r.student_name, r.class_name, r.course_name, markMeta(r.mark).label, r.note]);
  const name = `attendance-${fileStamp()}`;
  if (format === "csv") return fileResponse(toCsv(HEADERS, cells), `${name}.csv`, "csv");
  return fileResponse(toXlsx([{ name: "Attendance", headers: HEADERS, rows: cells, widths: [11, 10, 24, 28, 16, 10, 40] }]), `${name}.xlsx`, "xlsx");
}
