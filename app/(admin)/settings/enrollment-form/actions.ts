"use server";

import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { type ActionResult, dbErrorMessage, fail, ok, zodFieldErrors } from "@/lib/action-result";
import { findCurrentAdmin } from "@/lib/auth";
import { ENROLL_FORM_TAG } from "@/lib/courses";
import { createClient } from "@/lib/supabase/server";

const schema = z.object({
  open: z.boolean(),
  intro: z.string().trim().min(1, "Write the introduction.").max(1500, "Use 1,500 characters or fewer."),
  scholarship_callout: z.string().trim().max(800, "Use 800 characters or fewer."),
  success_message: z.string().trim().min(1, "Write the success message.").max(600, "Use 600 characters or fewer."),
});

export type EnrollmentFormInput = z.input<typeof schema>;

/** Settings → Enrollment Form (spec 13). Super Admin only; audited in the database. */
export async function saveEnrollmentForm(input: EnrollmentFormInput): Promise<ActionResult> {
  const admin = await findCurrentAdmin();
  if (!admin) return fail("Your session has ended. Sign in again.");
  if (!admin.isSuperAdmin) return fail("Only a Super Admin can change the enrollment form.");
  const parsed = schema.safeParse(input);
  if (!parsed.success) return fail("Check the highlighted fields.", zodFieldErrors(parsed.error));

  const supabase = await createClient();
  const { error } = await supabase.rpc("update_enrollment_form_settings", { p: parsed.data });
  if (error) return fail(dbErrorMessage(error));
  revalidatePath("/settings/enrollment-form");
  updateTag(ENROLL_FORM_TAG);
  return ok(undefined, parsed.data.open ? "Enrollment form saved. It is open." : "Enrollment form saved. It is closed.");
}
