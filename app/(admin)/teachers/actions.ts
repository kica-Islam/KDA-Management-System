"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { type ActionResult, dbErrorMessage, fail, ok, zodFieldErrors } from "@/lib/action-result";
import { parseIsoDate } from "@/lib/age";
import { findCurrentAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

// The database functions check the role again (salary: Super Admin only) and
// keep the salary history insert-only; these schemas give field messages.

const isoDate = (message: string) =>
  z
    .string()
    .trim()
    .refine((v) => parseIsoDate(v) !== null, message);

const optionalText = (max: number) => z.string().trim().max(max, `Use ${max.toLocaleString("en-US")} characters or fewer.`);

const teacherSchema = z
  .object({
    first_name: z.string().trim().min(1, "Enter the first name.").max(60, "Use 60 characters or fewer."),
    last_name: z.string().trim().min(1, "Enter the last name.").max(60, "Use 60 characters or fewer."),
    gender: z.enum(["male", "female"], { error: "Choose the gender." }),
    phone: optionalText(30),
    email: z.union([z.literal(""), z.email("Enter a valid email or leave it empty.").trim().toLowerCase()]),
    address: optionalText(300),
    languages: optionalText(300),
    joined_on: isoDate("Enter the joining date."),
    employment_type: z.enum(["full_time", "part_time", "volunteer"], { error: "Choose the employment type." }),
    status: z.enum(["active", "inactive"]),
    left_on: z.string().trim(),
    notes: optionalText(2000),
    courses: z
      .array(z.object({ course_id: z.uuid(), track_id: z.uuid().nullable() }))
      .max(20, "Choose at most 20 courses and tracks."),
  })
  .superRefine((v, ctx) => {
    if (v.status === "inactive") {
      if (!parseIsoDate(v.left_on)) ctx.addIssue({ code: "custom", path: ["left_on"], message: "Enter the leaving date." });
      else if (v.left_on < v.joined_on)
        ctx.addIssue({ code: "custom", path: ["left_on"], message: "The leaving date is before the joining date." });
    }
  });

const salarySchema = z.object({
  amount: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s,₩]/g, ""))
    .refine((v) => /^\d{1,9}$/.test(v) && Number(v) <= 100_000_000, "Enter whole won between 0 and 100,000,000.")
    .transform(Number),
  effective_from: isoDate("Enter the date the salary takes effect."),
  reason: optionalText(500),
});

export type SavedTeacher = { id: string; name: string };

function str(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v : "";
}

/** "course:<uuid>" = every track of the course; "track:<course uuid>:<track uuid>" = one track. */
function readCourses(formData: FormData) {
  const all = new Set<string>();
  const tracks = new Map<string, string[]>();
  for (const raw of formData.getAll("teaches")) {
    if (typeof raw !== "string") continue;
    const [kind, courseId, trackId] = raw.split(":");
    if (kind === "course" && courseId) all.add(courseId);
    if (kind === "track" && courseId && trackId) tracks.set(courseId, [...(tracks.get(courseId) ?? []), trackId]);
  }
  const out: { course_id: string; track_id: string | null }[] = [];
  for (const id of all) out.push({ course_id: id, track_id: null });
  for (const [courseId, ids] of tracks) {
    if (all.has(courseId)) continue;
    for (const t of ids) out.push({ course_id: courseId, track_id: t });
  }
  return out;
}

function refresh(id?: string) {
  revalidatePath("/teachers", "layout");
  revalidatePath("/classes", "layout");
  if (id) revalidatePath(`/teachers/${id}`, "layout");
}

export async function saveTeacher(
  teacherId: string | null,
  _prev: ActionResult<SavedTeacher> | null,
  formData: FormData,
): Promise<ActionResult<SavedTeacher>> {
  const admin = await findCurrentAdmin();
  if (!admin) return fail("Your session has ended. Sign in again.");
  if (teacherId !== null && !z.uuid().safeParse(teacherId).success) return fail("Invalid request.");

  const parsed = teacherSchema.safeParse({
    first_name: str(formData, "first_name"),
    last_name: str(formData, "last_name"),
    gender: str(formData, "gender") || undefined,
    phone: str(formData, "phone"),
    email: str(formData, "email"),
    address: str(formData, "address"),
    languages: str(formData, "languages"),
    joined_on: str(formData, "joined_on"),
    employment_type: str(formData, "employment_type") || undefined,
    status: str(formData, "status") === "inactive" ? "inactive" : "active",
    left_on: str(formData, "left_on"),
    notes: str(formData, "notes"),
    courses: readCourses(formData),
  });

  // Starting salary, Super Admin only, when adding a teacher.
  const wantsSalary = teacherId === null && admin.isSuperAdmin && str(formData, "salary").trim() !== "";
  const salary = wantsSalary
    ? salarySchema.safeParse({
        amount: str(formData, "salary"),
        effective_from: str(formData, "salary_from") || str(formData, "joined_on"),
        reason: "",
      })
    : null;

  if (!parsed.success || (salary && !salary.success)) {
    const errors = {
      ...(parsed.success ? {} : zodFieldErrors(parsed.error)),
      ...(salary && !salary.success
        ? Object.fromEntries(
            Object.entries(zodFieldErrors(salary.error)).map(([k, v]) => [k === "amount" ? "salary" : "salary_from", v]),
          )
        : {}),
    };
    return fail("Check the highlighted fields.", errors);
  }

  const v = parsed.data;
  const languages = v.languages
    .split(/[,;]/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 12);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_teacher", {
    p_id: teacherId as string,
    p: {
      first_name: v.first_name,
      last_name: v.last_name,
      gender: v.gender,
      phone: v.phone,
      email: v.email,
      address: v.address,
      languages,
      joined_on: v.joined_on,
      employment_type: v.employment_type,
      status: v.status,
      left_on: v.status === "inactive" ? v.left_on : "",
      notes: v.notes,
      courses: v.courses,
    },
  });
  if (error || !data) return fail(dbErrorMessage(error));

  let message = teacherId ? "Teacher details saved." : `${data.first_name} ${data.last_name} added.`;
  if (salary?.success) {
    const res = await supabase.rpc("set_teacher_salary", {
      p_teacher_id: data.id,
      p_amount: salary.data.amount,
      p_effective_from: salary.data.effective_from,
      p_reason: "Starting salary",
    });
    if (res.error) message = `${message} The salary was not saved: ${dbErrorMessage(res.error)}`;
  }
  refresh(data.id);
  return ok({ id: data.id, name: `${data.first_name} ${data.last_name}` }, message);
}

export type SalaryInput = { amount: string; effective_from: string; reason: string };

export async function setTeacherSalary(teacherId: string, input: SalaryInput): Promise<ActionResult> {
  const admin = await findCurrentAdmin();
  if (!admin) return fail("Your session has ended. Sign in again.");
  if (!admin.isSuperAdmin) return fail("Only a Super Admin can see or change teacher salaries.");
  if (!z.uuid().safeParse(teacherId).success) return fail("Invalid request.");
  const parsed = salarySchema.safeParse(input);
  if (!parsed.success) return fail("Check the highlighted fields.", zodFieldErrors(parsed.error));
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_teacher_salary", {
    p_teacher_id: teacherId,
    p_amount: parsed.data.amount,
    p_effective_from: parsed.data.effective_from,
    p_reason: parsed.data.reason,
  });
  if (error) return fail(dbErrorMessage(error));
  refresh(teacherId);
  return ok(undefined, "Salary saved. Earlier entries stay in the history.");
}
