"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { type ActionResult, dbErrorMessage, fail, ok, zodFieldErrors } from "@/lib/action-result";
import { findCurrentAdmin } from "@/lib/auth";
import { ENROLL_FORM_TAG } from "@/lib/courses";
import { createClient } from "@/lib/supabase/server";

const schema = z
  .object({
    fee_type: z.enum(["tuition", "admission", "transport"]),
    course_id: z.union([z.uuid(), z.literal("")]).transform((v) => (v === "" ? null : v)),
    amount: z
      .string()
      .transform((v) => v.replace(/[\s,₩]/g, ""))
      .refine((v) => /^\d{1,8}$/.test(v), "Enter a whole number of won, e.g. 100000.")
      .transform(Number)
      .refine((n) => n <= 10_000_000, "The fee cannot be more than ₩10,000,000."),
    reason: z.string().trim().min(3, "Give a short reason (at least 3 characters).").max(500, "Use 500 characters or fewer."),
  })
  .refine((v) => (v.fee_type === "tuition") === (v.course_id !== null), {
    path: ["course_id"],
    message: "Choose a course.",
  });

export async function changeFee(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const admin = await findCurrentAdmin();
  if (!admin) return fail("Your session has ended. Sign in again.");
  if (!admin.isSuperAdmin) return fail("Only a Super Admin can change fees.");

  const parsed = schema.safeParse({
    fee_type: formData.get("fee_type"),
    course_id: formData.get("course_id") ?? "",
    amount: String(formData.get("amount") ?? ""),
    reason: String(formData.get("reason") ?? ""),
  });
  if (!parsed.success) return fail("Check the highlighted fields.", zodFieldErrors(parsed.error));

  const supabase = await createClient();
  const { error } = await supabase.rpc("change_fee", {
    p_fee_type: parsed.data.fee_type,
    // The generated type marks this non-null; the function accepts null for admission/transport.
    p_course_id: parsed.data.course_id as string,
    p_new_amount: parsed.data.amount,
    p_reason: parsed.data.reason,
  });
  if (error) {
    const message = dbErrorMessage(error);
    if (message.includes("same as the current")) return fail(message, { amount: message });
    return fail(message);
  }

  revalidatePath("/settings/courses-fees");
  revalidateTag(ENROLL_FORM_TAG, "max");
  return ok(undefined, "Fee changed.");
}
