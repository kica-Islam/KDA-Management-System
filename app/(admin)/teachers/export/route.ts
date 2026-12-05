import type { NextRequest } from "next/server";
import { seoulToday, toIsoDate } from "@/lib/age";
import { findCurrentAdmin } from "@/lib/auth";
import { type Cell, fileResponse, fileStamp, toCsv, toXlsx } from "@/lib/export";
import { formatPhone } from "@/lib/phone";
import { createClient } from "@/lib/supabase/server";
import { EMPLOYMENT, serviceLength } from "@/lib/teaching";
import { loadTeachers, readTeacherFilters } from "@/lib/teachers";

/** The teacher list with its filters (spec 6). Salary columns for Super Admins only. */
export async function GET(request: NextRequest) {
  const admin = await findCurrentAdmin();
  if (!admin) return new Response("Not signed in.", { status: 401 });
  const sp = Object.fromEntries(request.nextUrl.searchParams.entries());
  const format = sp.format === "csv" ? "csv" : "xlsx";
  const supabase = await createClient();
  const teachers = await loadTeachers(supabase, readTeacherFilters(sp));
  const today = toIsoDate(seoulToday());

  const headers = [
    "First name",
    "Last name",
    "Gender",
    "Phone / WhatsApp",
    "Email",
    "Courses",
    "Languages",
    "Joined",
    "Service",
    "Employment",
    "Status",
    "Left",
    "Classes",
    "Students",
    ...(admin.isSuperAdmin ? ["Monthly salary (KRW)", "Salary since"] : []),
  ];
  const cells: Cell[][] = teachers.map((t) => [
    t.first_name,
    t.last_name,
    t.gender === "male" ? "Male" : "Female",
    t.phone ? formatPhone(t.phone) : null,
    t.email,
    t.courses_label,
    t.languages.join(", "),
    t.joined_on,
    serviceLength(t.joined_on, t.left_on ?? today),
    EMPLOYMENT[t.employment_type],
    t.status === "active" ? "Active" : "Inactive",
    t.left_on,
    t.class_count,
    t.student_count,
    ...(admin.isSuperAdmin ? [t.salary, t.salary_since] : []),
  ]);

  const name = `teachers-${fileStamp()}`;
  if (format === "csv") return fileResponse(toCsv(headers, cells), `${name}.csv`, "csv");
  return fileResponse(
    toXlsx([
      {
        name: "Teachers",
        headers,
        rows: cells,
        widths: [14, 14, 8, 18, 26, 32, 22, 11, 18, 11, 9, 11, 8, 9, ...(admin.isSuperAdmin ? [18, 12] : [])],
      },
    ]),
    `${name}.xlsx`,
    "xlsx",
  );
}
