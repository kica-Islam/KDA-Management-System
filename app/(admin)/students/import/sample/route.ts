import { findCurrentAdmin } from "@/lib/auth";
import { loadCourses } from "@/lib/courses";
import type { CourseOption } from "@/lib/enrollment";
import { type Cell, fileResponse, toXlsx } from "@/lib/export";
import { IMPORT_COLUMNS, IMPORT_MAX_ROWS } from "@/lib/import";
import { createClient } from "@/lib/supabase/server";

const DAY_NAMES = ["Sat", "Sun", "Mon", "Tue", "Wed", "Thu", "Fri"];

/** Two example rows that pass validation with the courses in Settings. */
function exampleRows(courses: CourseOption[]): Record<string, Cell>[] {
  const pick = (course: CourseOption | undefined, wanted: number) => {
    const track = course?.tracks.find((t) => !t.min_classes_per_week || t.min_classes_per_week <= wanted) ?? course?.tracks[0];
    const classes = Math.max(wanted, track?.min_classes_per_week ?? 1);
    return { course: course?.name ?? "", track: track?.name ?? "", classes, days: DAY_NAMES.slice(0, classes).join(", ") };
  };
  const a = pick(courses[0], 2);
  const b = pick(courses[1] ?? courses[0], 1);
  return [
    {
      first_name: "Amina",
      last_name: "Rahman",
      guardian_name: "Abdul Rahman",
      email: "rahman.family@example.com",
      phone: "010-1234-5678",
      gender: "Female",
      course: a.course,
      track: a.track,
      classes_per_week: a.classes,
      agreed_fee: "",
      zakat: "",
      date_of_birth: "2015-03-21",
      country_of_origin: "Bangladesh",
      quran_level: "Beginner",
      memorized: "Juz 'Amma",
      preferred_days: a.days,
      preferred_time: "16:00-17:30",
      languages: "Bengali, English",
      teacher_pref: "Female",
      referral: "Friend or family",
      address: "",
      note: "",
    },
    {
      first_name: "Yusuf",
      last_name: "Rahman",
      guardian_name: "Abdul Rahman",
      email: "rahman.family@example.com",
      phone: "010-1234-5678",
      gender: "Male",
      course: b.course,
      track: b.track,
      classes_per_week: b.classes,
      agreed_fee: 50000,
      zakat: "Yes",
      date_of_birth: "2017-09-02",
      country_of_origin: "Bangladesh",
      quran_level: "",
      memorized: "",
      preferred_days: b.days,
      preferred_time: "",
      languages: "Bengali, Korean",
      teacher_pref: "No preference",
      referral: "",
      address: "Yangju-si, Gyeonggi-do",
      note: "Brother of Amina.",
    },
  ];
}

export async function GET() {
  if (!(await findCurrentAdmin())) return new Response("Sign in again.", { status: 401 });
  const courses = await loadCourses(await createClient());
  const examples = exampleRows(courses);

  const file = toXlsx([
    {
      name: "Students",
      headers: IMPORT_COLUMNS.map((c) => c.header),
      rows: examples.map((row) => IMPORT_COLUMNS.map((c) => row[c.key])),
      widths: IMPORT_COLUMNS.map((c) => Math.max(12, c.header.length + 2)),
    },
    {
      name: "Columns",
      headers: ["Column", "Required", "What to enter"],
      rows: [
        ...IMPORT_COLUMNS.map((c) => [c.header, c.required ? "Yes" : "No", c.help]),
        [],
        ["Before importing", "", "Delete the two example rows. Keep the header row. The first sheet is read."],
        ["Limits", "", `CSV (UTF-8) or Excel .xlsx, up to 1 MB and ${IMPORT_MAX_ROWS} students per file.`],
        ["Courses", "", `Courses in Settings: ${courses.map((c) => (c.tracks.length ? `${c.name} (${c.tracks.map((t) => t.name).join(", ")})` : c.name)).join("; ")}.`],
        ["Duplicates", "", "A row with the same name and email as an existing student is skipped."],
        ["Imported students", "", "Saved as Enrolled existing students: no admission fee, courses start this month."],
      ],
      widths: [22, 10, 100],
    },
  ]);
  return fileResponse(file, "student-import-sample.xlsx", "xlsx");
}
