"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { type ActionResult, dbErrorMessage, fail, ok, zodFieldErrors } from "@/lib/action-result";
import { findCurrentAdmin } from "@/lib/auth";
import { ENROLL_FORM_TAG } from "@/lib/courses";
import { organizationSchema } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";

export async function saveOrganization(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const admin = await findCurrentAdmin();
  if (!admin) return fail("Your session has ended. Sign in again.");
  if (!admin.isSuperAdmin) return fail("Only a Super Admin can change the organization details.");

  const raw = Object.fromEntries(
    Object.keys(organizationSchema.shape).map((key) => [key, String(formData.get(key) ?? "")]),
  );
  const parsed = organizationSchema.safeParse(raw);
  if (!parsed.success) return fail("Check the highlighted fields.", zodFieldErrors(parsed.error));

  const supabase = await createClient();
  const { error } = await supabase.rpc("update_organization", { p_value: parsed.data });
  if (error) return fail(dbErrorMessage(error));

  revalidatePath("/settings/organization");
  revalidateTag(ENROLL_FORM_TAG, "max");
  return ok(undefined, "Organization details saved.");
}
