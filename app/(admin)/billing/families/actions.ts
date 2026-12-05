"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { type ActionResult, dbErrorMessage, fail, ok, zodFieldErrors } from "@/lib/action-result";
import { findCurrentAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

// The database functions check the role, the size limit (Settings → Billing)
// and that a student is in one family at most; these give field messages.

const uuid = z.uuid();

const detailsSchema = z.object({
  name: z.string().trim().min(1, "Give the family a name.").max(120, "Use 120 characters or fewer."),
  email: z.union([z.literal(""), z.email("Enter a valid email or leave it empty.").trim().toLowerCase()]),
  phone: z.string().trim().max(30, "Use 30 characters or fewer."),
  note: z.string().trim().max(2000, "Use 2,000 characters or fewer."),
});

export type FamilyDetailsInput = z.input<typeof detailsSchema>;

async function gate(superOnly = false) {
  const admin = await findCurrentAdmin();
  if (!admin) return fail("Your session has ended. Sign in again.");
  if (superOnly && !admin.isSuperAdmin) return fail("Only a Super Admin can delete a family.");
  return null;
}

function refresh(familyId?: string, studentIds: string[] = []) {
  revalidatePath("/billing", "layout");
  revalidatePath("/reports", "layout");
  if (familyId) revalidatePath(`/billing/families/${familyId}`);
  for (const id of studentIds) revalidatePath(`/students/${id}`, "layout");
}

const empty = (v: string) => (v || null) as string;

export async function createFamily(
  input: FamilyDetailsInput & { student_ids: string[] },
): Promise<ActionResult<{ id: string }>> {
  const denied = await gate();
  if (denied) return denied;
  const parsed = detailsSchema.safeParse(input);
  if (!parsed.success) return fail("Check the highlighted fields.", zodFieldErrors(parsed.error));
  const ids = z.array(uuid).min(1, "Choose at least one student.").max(12).safeParse(input.student_ids);
  if (!ids.success) return fail(ids.error.issues[0].message, { student_ids: ids.error.issues[0].message });
  const v = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_family", {
    p_name: v.name,
    p_email: empty(v.email),
    p_phone: empty(v.phone),
    p_note: empty(v.note),
    p_student_ids: ids.data,
  });
  if (error || !data) return fail(dbErrorMessage(error));
  refresh(data.id, ids.data);
  return ok({ id: data.id }, `Family "${data.name}" created.`);
}

export async function updateFamily(familyId: string, input: FamilyDetailsInput): Promise<ActionResult> {
  const denied = await gate();
  if (denied) return denied;
  if (!uuid.safeParse(familyId).success) return fail("Invalid request.");
  const parsed = detailsSchema.safeParse(input);
  if (!parsed.success) return fail("Check the highlighted fields.", zodFieldErrors(parsed.error));
  const v = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_family", {
    p_id: familyId,
    p_name: v.name,
    p_email: empty(v.email),
    p_phone: empty(v.phone),
    p_note: empty(v.note),
  });
  if (error) return fail(dbErrorMessage(error));
  refresh(familyId);
  return ok(undefined, "Family details saved.");
}

export async function addToFamily(familyId: string, studentId: string): Promise<ActionResult> {
  const denied = await gate();
  if (denied) return denied;
  if (!uuid.safeParse(familyId).success || !uuid.safeParse(studentId).success) return fail("Choose a student.");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("add_to_family", { p_family_id: familyId, p_student_id: studentId });
  if (error) return fail(dbErrorMessage(error));
  refresh(familyId, [studentId]);
  return ok(undefined, `Added to the family "${data?.name ?? ""}".`);
}

export async function removeFromFamily(studentId: string, familyId: string, why: string): Promise<ActionResult> {
  const denied = await gate();
  if (denied) return denied;
  if (!uuid.safeParse(studentId).success) return fail("Invalid request.");
  const reason = z.string().trim().max(500, "Use 500 characters or fewer.").safeParse(why);
  if (!reason.success) return fail(reason.error.issues[0].message, { reason: reason.error.issues[0].message });
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_from_family", {
    p_student_id: studentId,
    p_reason: empty(reason.data),
  });
  if (error) return fail(dbErrorMessage(error));
  refresh(uuid.safeParse(familyId).success ? familyId : undefined, [studentId]);
  return ok(undefined, "Removed from the family. Their bills and past payments are unchanged.");
}

export async function deleteFamily(familyId: string): Promise<ActionResult> {
  const denied = await gate(true);
  if (denied) return denied;
  if (!uuid.safeParse(familyId).success) return fail("Invalid request.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_family", { p_id: familyId });
  if (error) return fail(dbErrorMessage(error));
  refresh();
  return ok(undefined, "Family deleted.");
}
