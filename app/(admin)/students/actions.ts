"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { type ActionResult, dbErrorMessage, fail, ok } from "@/lib/action-result";
import { type CurrentAdmin, findCurrentAdmin } from "@/lib/auth";
import { parseWon } from "@/lib/billing";
import { loadCourses } from "@/lib/courses";
import { agreedFeeSchema, parseCourse, parseEnrollment, parseStudent, readForm } from "@/lib/enrollment";
import { STATUSES, type StudentStatus } from "@/lib/students";
import type { Json } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

type Gate = { ok: true; admin: CurrentAdmin } | { ok: false; result: ActionResult<never> };

async function requireAdmin(superOnly = false, what = "do this"): Promise<Gate> {
  const admin = await findCurrentAdmin();
  if (!admin) return { ok: false, result: fail("Your session has ended. Sign in again.") };
  if (superOnly && !admin.isSuperAdmin) return { ok: false, result: fail(`Only a Super Admin can ${what}.`) };
  return { ok: true, admin };
}

const uuid = z.uuid();
const isoDate = z.iso.date();
const monthStart = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])-01$/, "Choose a month.");
const reason = z.string().trim().max(500, "Use 500 characters or fewer.");

function refresh(studentId?: string) {
  revalidatePath("/students", "layout");
  if (studentId) revalidatePath(`/students/${studentId}`, "layout");
}

function badId(...ids: string[]) {
  return ids.some((id) => !uuid.safeParse(id).success);
}

// ---------------------------------------------------------------------------
// Status
// ---------------------------------------------------------------------------
export async function changeStatus(
  studentId: string,
  status: StudentStatus,
  note: string,
  leftOn: string | null,
): Promise<ActionResult> {
  const gate = await requireAdmin();
  if (!gate.ok) return gate.result;
  if (badId(studentId) || !STATUSES.some((s) => s.value === status)) return fail("Invalid request.");
  const parsedNote = reason.safeParse(note);
  if (!parsedNote.success) return fail(parsedNote.error.issues[0].message);
  if (status === "left" && !isoDate.safeParse(leftOn).success) return fail("Choose the date the student left.");

  const supabase = await createClient();
  const { error } = await supabase.rpc("set_student_status", {
    p_id: studentId,
    p_status: status,
    p_note: parsedNote.data || (null as unknown as string),
    p_left_on: (status === "left" ? leftOn : null) as string,
  });
  if (error) return fail(dbErrorMessage(error));
  refresh(studentId);
  return ok(undefined, `Status changed to ${STATUSES.find((s) => s.value === status)?.label}.`);
}

// ---------------------------------------------------------------------------
// Profile flags
// ---------------------------------------------------------------------------
export async function setExistingStudent(studentId: string, existing: boolean): Promise<ActionResult> {
  const gate = await requireAdmin();
  if (!gate.ok) return gate.result;
  if (badId(studentId)) return fail("Invalid request.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_existing_student", { p_id: studentId, p_existing: Boolean(existing) });
  if (error) return fail(dbErrorMessage(error));
  refresh(studentId);
  return ok(undefined, existing ? "Marked as an existing student." : "Marked as a new student.");
}

export async function setAdmissionKit(
  studentId: string,
  enrollmentId: string,
  books: string | null,
  bag: string | null,
): Promise<ActionResult> {
  const gate = await requireAdmin();
  if (!gate.ok) return gate.result;
  if (badId(studentId, enrollmentId)) return fail("Invalid request.");
  for (const d of [books, bag]) if (d !== null && !isoDate.safeParse(d).success) return fail("Choose a valid date.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_admission_kit", {
    p_enrollment_id: enrollmentId,
    p_books_given_on: books as string,
    p_bag_given_on: bag as string,
  });
  if (error) return fail(dbErrorMessage(error));
  refresh(studentId);
  return ok(undefined, "Admission kit updated.");
}

export async function setAdmissionCharge(studentId: string, enrollmentId: string, charge: boolean): Promise<ActionResult> {
  const gate = await requireAdmin();
  if (!gate.ok) return gate.result;
  if (badId(studentId, enrollmentId)) return fail("Invalid request.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_admission_charge", { p_enrollment_id: enrollmentId, p_charge: Boolean(charge) });
  if (error) return fail(dbErrorMessage(error));
  refresh(studentId);
  return ok(undefined, charge ? "The admission fee will be billed on the next bill." : "The admission fee is not charged.");
}

export async function waiveAdmission(studentId: string, enrollmentId: string, why: string): Promise<ActionResult> {
  const gate = await requireAdmin(true, "waive the admission fee");
  if (!gate.ok) return gate.result;
  if (badId(studentId, enrollmentId)) return fail("Invalid request.");
  const parsed = reason.min(3, "Give a reason (at least 3 characters).").safeParse(why);
  if (!parsed.success) return fail(parsed.error.issues[0].message, { reason: parsed.error.issues[0].message });
  const supabase = await createClient();
  const { error } = await supabase.rpc("waive_admission", { p_enrollment_id: enrollmentId, p_reason: parsed.data });
  if (error) return fail(dbErrorMessage(error));
  refresh(studentId);
  revalidatePath("/billing", "layout");
  return ok(undefined, "Admission fee waived.");
}

const transportSchema = z
  .object({
    uses: z.boolean(),
    pickup_note: reason,
    free: z.boolean(),
    condition: z.string().trim().max(120),
    fee: z.string().trim(),
    note: reason,
  })
  .superRefine((v, ctx) => {
    if (v.uses && v.free && !v.condition) {
      ctx.addIssue({ code: "custom", path: ["condition"], message: "Choose the condition for free transport." });
    }
    if (v.uses && !v.free && v.fee !== "") {
      const n = parseWon(v.fee);
      if (n === null || n > 10_000_000) {
        ctx.addIssue({ code: "custom", path: ["fee"], message: "Enter a whole number of won between 0 and 10,000,000." });
      }
    }
  });

export async function setTransport(
  studentId: string,
  input: { uses: boolean; pickup_note: string; free: boolean; condition: string; fee: string; note: string },
): Promise<ActionResult> {
  const gate = await requireAdmin();
  if (!gate.ok) return gate.result;
  if (badId(studentId)) return fail("Invalid request.");
  const parsed = transportSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return fail(issue.message, { [String(issue.path[0])]: issue.message });
  }
  const v = parsed.data;
  const free = v.uses && v.free;
  const fee = v.uses && !free && v.fee !== "" ? parseWon(v.fee) : null;
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_transport", {
    p_id: studentId,
    p_uses: v.uses,
    p_pickup_note: (v.uses ? v.pickup_note || null : null) as string,
    p_free: free,
    p_condition: (free ? v.condition : null) as string,
    p_fee: fee as number,
    p_note: (v.uses ? v.note || null : null) as string,
  });
  if (error) return fail(dbErrorMessage(error));
  refresh(studentId);
  return ok(undefined, "Transport updated.");
}

// ---------------------------------------------------------------------------
// Archive, restore, delete
// ---------------------------------------------------------------------------
export async function archiveStudent(studentId: string): Promise<ActionResult> {
  const gate = await requireAdmin();
  if (!gate.ok) return gate.result;
  if (badId(studentId)) return fail("Invalid request.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("archive_student", { p_id: studentId });
  if (error) return fail(dbErrorMessage(error));
  refresh(studentId);
  return ok(undefined, "Student archived.");
}

export async function restoreStudent(studentId: string): Promise<ActionResult> {
  const gate = await requireAdmin();
  if (!gate.ok) return gate.result;
  if (badId(studentId)) return fail("Invalid request.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("restore_student", { p_id: studentId });
  if (error) return fail(dbErrorMessage(error));
  refresh(studentId);
  return ok(undefined, "Student restored.");
}

export async function deleteStudent(studentId: string, typedName: string): Promise<ActionResult> {
  const gate = await requireAdmin(true, "delete a student");
  if (!gate.ok) return gate.result;
  if (badId(studentId) || typeof typedName !== "string" || typedName.length > 200) return fail("Invalid request.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_student", { p_id: studentId, p_typed_name: typedName });
  if (error) return fail(dbErrorMessage(error));
  revalidatePath("/students", "layout");
  return ok(undefined, "Student deleted.");
}

// ---------------------------------------------------------------------------
// Notes and details
// ---------------------------------------------------------------------------
const noteSchema = z.string().trim().min(1, "Write the note first.").max(2000, "Use 2,000 characters or fewer.");

export async function addNote(studentId: string, body: string): Promise<ActionResult> {
  const gate = await requireAdmin();
  if (!gate.ok) return gate.result;
  if (badId(studentId)) return fail("Invalid request.");
  const parsed = noteSchema.safeParse(body);
  if (!parsed.success) return fail(parsed.error.issues[0].message, { body: parsed.error.issues[0].message });
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_student_note", { p_id: studentId, p_body: parsed.data });
  if (error) return fail(dbErrorMessage(error));
  refresh(studentId);
  return ok(undefined, "Note added.");
}

export async function updateDetails(
  studentId: string,
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const gate = await requireAdmin();
  if (!gate.ok) return gate.result;
  if (badId(studentId)) return fail("Invalid request.");
  const parsed = parseStudent(readForm(formData), "admin");
  if (!parsed.ok) return fail("Check the highlighted fields.", parsed.fieldErrors);

  const supabase = await createClient();
  const { error } = await supabase.rpc("update_student_details", {
    p_id: studentId,
    p: parsed.data as unknown as Json,
  });
  if (error) return fail(dbErrorMessage(error));
  refresh(studentId);
  return ok(undefined, "Details saved.");
}

// ---------------------------------------------------------------------------
// Courses (enrollments)
// ---------------------------------------------------------------------------
export async function addCourse(studentId: string, _prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const gate = await requireAdmin();
  if (!gate.ok) return gate.result;
  if (badId(studentId)) return fail("Invalid request.");
  const supabase = await createClient();
  const courses = await loadCourses(supabase);
  const parsed = parseCourse(readForm(formData), "admin", courses);
  if (!parsed.ok) return fail("Check the highlighted fields.", parsed.fieldErrors);
  const { error } = await supabase.rpc("add_enrollment", {
    p_student_id: studentId,
    p: { ...parsed.data, charge_admission: formData.get("charge_admission") === "on" } as unknown as Json,
    p_start: formData.get("start_now") === "on",
  });
  if (error) return fail(dbErrorMessage(error));
  refresh(studentId);
  return ok(undefined, "Course added.");
}

export async function updateCourse(
  enrollmentId: string,
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const gate = await requireAdmin();
  if (!gate.ok) return gate.result;
  if (badId(enrollmentId)) return fail("Invalid request.");
  const supabase = await createClient();
  const courses = await loadCourses(supabase, { includeInactive: true });
  const parsed = parseCourse(readForm(formData), "admin", courses);
  if (!parsed.ok) return fail("Check the highlighted fields.", parsed.fieldErrors);
  const { data, error } = await supabase.rpc("update_enrollment", {
    p_id: enrollmentId,
    p: parsed.data as unknown as Json,
  });
  if (error) return fail(dbErrorMessage(error));
  refresh(data?.student_id);
  return ok(undefined, "Schedule saved.");
}

export async function startCourse(enrollmentId: string, month: string): Promise<ActionResult> {
  const gate = await requireAdmin();
  if (!gate.ok) return gate.result;
  if (badId(enrollmentId) || !monthStart.safeParse(month).success) return fail("Choose the first month.");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("start_enrollment", { p_id: enrollmentId, p_month: month });
  if (error) return fail(dbErrorMessage(error));
  refresh(data?.student_id);
  return ok(undefined, "Course started.");
}

export async function endCourse(enrollmentId: string, lastMonth: string, why: string): Promise<ActionResult> {
  const gate = await requireAdmin();
  if (!gate.ok) return gate.result;
  if (badId(enrollmentId) || !monthStart.safeParse(lastMonth).success) return fail("Choose the last month.");
  const parsedReason = reason.safeParse(why);
  if (!parsedReason.success) return fail(parsedReason.error.issues[0].message);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("end_enrollment", {
    p_id: enrollmentId,
    p_last_month: lastMonth,
    p_reason: parsedReason.data || (null as unknown as string),
  });
  if (error) return fail(dbErrorMessage(error));
  refresh(data?.student_id);
  return ok(undefined, "Course ended.");
}

export async function setAgreedFee(enrollmentId: string, amount: string, fund: string): Promise<ActionResult> {
  const gate = await requireAdmin();
  if (!gate.ok) return gate.result;
  if (badId(enrollmentId) || typeof fund !== "string") return fail("Invalid request.");
  const parsed = agreedFeeSchema.safeParse(amount ?? "");
  if (!parsed.success) return fail(parsed.error.issues[0].message, { amount: parsed.error.issues[0].message });
  if (parsed.data !== null && fund !== "zakat" && fund !== "special") {
    return fail("Choose which fund covers the discount.", { fund: "Choose which fund covers the discount." });
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("set_agreed_fee", {
    p_enrollment_id: enrollmentId,
    p_amount: parsed.data as number,
    p_fund: (parsed.data === null ? null : fund) as "zakat" | "special",
  });
  if (error) return fail(dbErrorMessage(error));
  refresh(data?.student_id);
  return ok(undefined, parsed.data === null ? "Agreed fee removed." : "Agreed fee saved.");
}

export async function applyCoupon(enrollmentId: string, code: string): Promise<ActionResult> {
  const gate = await requireAdmin();
  if (!gate.ok) return gate.result;
  const clean = String(code ?? "").trim();
  if (badId(enrollmentId) || !clean || clean.length > 40) return fail("Enter a coupon code.", { code: "Enter a coupon code." });
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("apply_coupon", { p_enrollment_id: enrollmentId, p_code: clean });
  if (error) {
    const message = dbErrorMessage(error);
    return fail(message, { code: message });
  }
  refresh(data?.student_id);
  return ok(undefined, "Coupon applied.");
}

export async function removeCoupon(enrollmentId: string, studentId: string, why: string): Promise<ActionResult> {
  const gate = await requireAdmin();
  if (!gate.ok) return gate.result;
  if (badId(enrollmentId, studentId)) return fail("Invalid request.");
  const parsedReason = z.string().trim().min(1, "Give a reason.").max(500).safeParse(why);
  if (!parsedReason.success) return fail(parsedReason.error.issues[0].message);
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_coupon", { p_enrollment_id: enrollmentId, p_reason: parsedReason.data });
  if (error) return fail(dbErrorMessage(error));
  refresh(studentId);
  return ok(undefined, "Coupon removed.");
}

// ---------------------------------------------------------------------------
// Add student (spec 5.6)
// ---------------------------------------------------------------------------
export type AddedStudent = { id: string; studentNo: number; name: string };

const addExtrasSchema = z.object({
  status: z.enum(["pending", "contacted", "enrolled"], { message: "Choose a status." }),
  agreed_fee: agreedFeeSchema,
  agreed_fee_fund: z.union([z.literal(""), z.enum(["zakat", "special", "not_set"])]),
  note: z.string().trim().max(2000, "Use 2,000 characters or fewer."),
});

export async function addStudent(_prev: ActionResult<AddedStudent> | null, formData: FormData): Promise<ActionResult<AddedStudent>> {
  const gate = await requireAdmin();
  if (!gate.ok) return gate.result;
  const raw = readForm(formData);
  const supabase = await createClient();
  const courses = await loadCourses(supabase);
  const parsed = parseEnrollment(raw, "admin", courses);
  const extras = addExtrasSchema.safeParse({
    status: raw.status,
    agreed_fee: raw.agreed_fee ?? "",
    agreed_fee_fund: raw.agreed_fee_fund ?? "",
    note: raw.note ?? "",
  });
  const fieldErrors: Record<string, string> = parsed.ok ? {} : { ...parsed.fieldErrors };
  if (!extras.success) {
    for (const issue of extras.error.issues) fieldErrors[String(issue.path[0])] ??= issue.message;
  } else if (extras.data.agreed_fee !== null && (!extras.data.agreed_fee_fund || extras.data.agreed_fee_fund === "not_set")) {
    fieldErrors.agreed_fee_fund = "Choose which fund covers the discount.";
  }
  if (!parsed.ok || !extras.success || Object.keys(fieldErrors).length > 0) {
    return fail("Check the highlighted fields.", fieldErrors);
  }

  const payload = {
    ...parsed.data.student,
    ...parsed.data.course,
    status: extras.data.status,
    agreed_fee: extras.data.agreed_fee,
    agreed_fee_fund: extras.data.agreed_fee === null ? null : extras.data.agreed_fee_fund,
    note: extras.data.note || null,
    charge_admission: formData.get("charge_admission") === "on",
  };
  const { data, error } = await supabase.rpc("admin_add_student", { p: payload as unknown as Json });
  if (error) {
    if (error.code === "23505") {
      return fail(error.message, { first_name: "A student with this name and email already exists." });
    }
    return fail(dbErrorMessage(error));
  }
  refresh();
  return ok(
    { id: data.id, studentNo: data.student_no, name: `${data.first_name} ${data.last_name}` },
    "Student added.",
  );
}
