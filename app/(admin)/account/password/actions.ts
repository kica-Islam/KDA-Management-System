"use server";

import { z } from "zod";
import { type ActionResult, fail, ok } from "@/lib/action-result";
import { findCurrentAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const schema = z
  .object({
    password: z
      .string()
      .min(10, "Use at least 10 characters.")
      .max(72, "Use 72 characters or fewer."),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "The passwords do not match." });

export async function changePassword(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const admin = await findCurrentAdmin();
  if (!admin) return fail("Your session has ended. Sign in again.");

  const parsed = schema.safeParse({ password: formData.get("password"), confirm: formData.get("confirm") });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0])] ??= issue.message;
    return fail("Check the highlighted fields.", fieldErrors);
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === "same_password") {
      return fail("Choose a password different from the current one.", {
        password: "Choose a password different from the current one.",
      });
    }
    if (error.code === "weak_password") {
      return fail("That password is too weak. Try a longer one.", { password: "That password is too weak." });
    }
    return fail("The password could not be changed. Please try again.");
  }

  // Clear the first-login flag and refresh the session so the new token carries it.
  const adminClient = createAdminClient();
  const { data: authUser } = await adminClient.auth.admin.getUserById(admin.id);
  const appMetadata = { ...(authUser.user?.app_metadata ?? {}), must_change_password: false };
  await adminClient.auth.admin.updateUserById(admin.id, { app_metadata: appMetadata });
  await supabase.auth.refreshSession();

  await supabase.from("audit_log").insert({
    actor_id: admin.id,
    action: "account.password_change",
    entity_type: "profile",
    entity_id: admin.id,
  });

  return ok(undefined, "Password changed.");
}
