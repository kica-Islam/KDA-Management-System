import type { NextRequest } from "next/server";
import { findCurrentAdmin } from "@/lib/auth";
import { GENDERS, REFERRALS } from "@/lib/enrollment";
import { type Cell, fileResponse, fileStamp, toCsv, toXlsx } from "@/lib/export";
import { formatPhone } from "@/lib/phone";
import { applyStudentFilters, CREATED_VIA, readStudentFilters, statusMeta, type StudentView } from "@/lib/students";
import { createClient } from "@/lib/supabase/server";
import { studentIdsForTeacher } from "@/lib/teachers";

const VIEWS: Record<string, { view: StudentView; name: string }> = {
  all: { view: "all", name: "students" },
  new: { view: "new", name: "new-applications" },
  archived: { view: "archived", name: "archived-students" },
};

const HEADERS = [
  "Student ID",
  "First name",
  "Last name",
  "Status",
  "Guardian",
  "Email",
  "Phone / WhatsApp",
  "Date of birth",
  "Gender",
  "Courses",
  "Classes per week",
  "Monthly fee (KRW)",
  "Existing student",
  "Transport",
  "Referral",
  "Created via",
  "Registered (Korea time)",
  "Archived",
];

/** CSV or Excel of the whole filtered student list (spec 5.1). Admins only. */
export async function GET(request: NextRequest) {
  const admin = await findCurrentAdmin();
  if (!admin) return new Response("Not signed in.", { status: 401 });

  const sp = request.nextUrl.searchParams;
  const format = sp.get("format") === "csv" ? "csv" : "xlsx";
  const { view, name } = VIEWS[sp.get("view") ?? "all"] ?? VIEWS.all;
  const filters = readStudentFilters(Object.fromEntries(sp.entries()));

  const supabase = await createClient();
  const teacherStudents = await studentIdsForTeacher(supabase, filters.teacher);
  const query = applyStudentFilters(
    supabase
      .from("student_list")
      .select(
        "student_no, first_name, last_name, status, guardian_name, email, phone, date_of_birth, gender, courses_label, classes_per_week, monthly_fee, existing_student, uses_transport, free_transport, referral, referral_other, created_via, registered_at, archived_at",
      ),
    view,
    filters,
    teacherStudents,
  )
    .order("student_no", { ascending: false })
    .limit(5000);
  const { data, error } = await query;
  if (error) return new Response("The export could not be created.", { status: 500 });

  const seoul = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

  const rows: Cell[][] = (data ?? []).map((s) => [
    s.student_no,
    s.first_name,
    s.last_name,
    statusMeta(s.status).label,
    s.guardian_name,
    s.email,
    s.phone ? formatPhone(s.phone) : "",
    s.date_of_birth,
    s.gender ? GENDERS[s.gender] : "",
    s.courses_label ?? "",
    s.classes_per_week,
    s.monthly_fee,
    s.existing_student,
    s.uses_transport ? (s.free_transport ? "Free" : "Paid") : "No",
    s.referral ? (s.referral === "other" && s.referral_other ? `Other: ${s.referral_other}` : REFERRALS[s.referral]) : "",
    CREATED_VIA[s.created_via],
    s.registered_at ? seoul.format(new Date(s.registered_at)) : "",
    s.archived_at ? seoul.format(new Date(s.archived_at)) : "",
  ]);

  const filename = `kda-${name}-${fileStamp()}.${format}`;
  if (format === "csv") return fileResponse(toCsv(HEADERS, rows), filename, "csv");
  return fileResponse(
    toXlsx([{ name: "Students", headers: HEADERS, rows, widths: [10, 14, 14, 14, 20, 28, 18, 12, 8, 32, 8, 12, 8, 9, 18, 14, 18, 18] }]),
    filename,
    "xlsx",
  );
}
