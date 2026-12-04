"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { type ActionResult, dbErrorMessage, fail, ok, zodFieldErrors } from "@/lib/action-result";
import { type CurrentAdmin, findCurrentAdmin } from "@/lib/auth";
import { generateTemporaryPassword } from "@/lib/password";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const BAN_FOREVER = "876000h"; // 100 years

type Gate = { ok: true; admin: CurrentAdmin } | { ok: false; result: ActionResult<never> };

async function requireSuperAdmin(): Promise<Gate> {
  const admin = await findCurrentAdmin();
  if (!admin) return { ok: false, result: fail("Your session has ended. Sign in again.") };
  if (!admin.isSuperAdmin) return { ok: false, result: fail("Only a Super Admin can manage users.") };
  return { ok: true, admin };
}

const addSchema = z.object({
  full_name: z.string().trim().min(1, "Enter the person's name.").max(120, "Use 120 characters or fewer."),
  email: z
    .email("Enter a valid email address.")
    .max(254)
    .transform((v) => v.trim().toLowerCase()),
  role: z.enum(["admin", "super_admin"], { message: "Choose a role." }),
});

export type TempPassword = { name: string; email: string; password: string };

export async function addAdmin(_prev: ActionResult<TempPassword> | null, formData: FormData): Promise<ActionResult<TempPassword>> {
  const gate = await requireSuperAdmin();
  if (!gate.ok) return gate.result;

  const parsed = addSchema.safeParse({
    full_name: formData.get("full_name"),
    email: String(formData.get("email") ?? "").trim(),
    role: formData.get("role"),
  });
  if (!parsed.success) return fail("Check the highlighted fields.", zodFieldErrors(parsed.error));
  const { full_name, email, role } = parsed.data;

  const adminClient = createAdminClient();
  const password = generateTemporaryPassword();
  const { data: created, error: createError } = await adminClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { must_change_password: true },
    user_metadata: { full_name },
  });
  if (createError || !created.user) {
    if (createError?.code === "email_exists" || createError?.status === 422) {
      return fail("Someone with this email already has an account.", {
        email: "Someone with this email already has an account.",
      });
    }
    return fail("The account could not be created. Please try again.");
  }

  const { error: profileError } = await adminClient.from("profiles").insert({
    id: created.user.id,
    full_name,
    email,
    role,
    created_by: gate.admin.id,
  });
  if (profileError) {
    // Roll back the login so a half-made account cannot sign in.
    await adminClient.auth.admin.deleteUser(created.user.id);
    return fail("The account could not be created. Please try again.");
  }

  await adminClient.from("audit_log").insert({
    actor_id: gate.admin.id,
    action: "user.create",
    entity_type: "profile",
    entity_id: created.user.id,
    details: { email, full_name, role },
  });

  revalidatePath("/settings/users");
  return ok({ name: full_name, email, password }, "Admin added.");
}

const idSchema = z.uuid();

export async function changeRole(profileId: string, role: "admin" | "super_admin"): Promise<ActionResult> {
  const gate = await requireSuperAdmin();
  if (!gate.ok) return gate.result;
  if (!idSchema.safeParse(profileId).success || !["admin", "super_admin"].includes(role)) {
    return fail("Invalid request.");
  }
  if (profileId === gate.admin.id) return fail("You cannot change your own role. Ask another Super Admin.");

  const supabase = await createClient();
  const { error } = await supabase.rpc("set_admin_role", { p_profile_id: profileId, p_role: role });
  if (error) return fail(dbErrorMessage(error));

  revalidatePath("/settings/users");
  return ok(undefined, role === "super_admin" ? "Now a Super Admin." : "Now an Admin.");
}

export async function setStatus(profileId: string, status: "active" | "inactive"): Promise<ActionResult> {
  const gate = await requireSuperAdmin();
  if (!gate.ok) return gate.result;
  if (!idSchema.safeParse(profileId).success || !["active", "inactive"].includes(status)) {
    return fail("Invalid request.");
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("set_admin_status", { p_profile_id: profileId, p_status: status });
  if (error) return fail(dbErrorMessage(error));

  // Stop (or restore) sign-in at the auth level too, so open sessions cannot refresh.
  const adminClient = createAdminClient();
  const { error: banError } = await adminClient.auth.admin.updateUserById(profileId, {
    ban_duration: status === "inactive" ? BAN_FOREVER : "none",
  });
  if (banError) {
    return fail("Access was updated, but the login could not be changed. Try again.");
  }

  revalidatePath("/settings/users");
  return ok(undefined, status === "inactive" ? "Access removed." : "Access restored.");
}

export async function resetPassword(profileId: string): Promise<ActionResult<TempPassword>> {
  const gate = await requireSuperAdmin();
  if (!gate.ok) return gate.result;
  if (!idSchema.safeParse(profileId).success) return fail("Invalid request.");
  if (profileId === gate.admin.id) return fail("Use “Change password” in your account menu instead.");

  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, email, status")
    .eq("id", profileId)
    .maybeSingle();
  if (!profile) return fail("User not found.");
  if (profile.status !== "active") return fail("Reactivate this account before resetting its password.");

  const adminClient = createAdminClient();
  const { data: authUser } = await adminClient.auth.admin.getUserById(profileId);
  const password = generateTemporaryPassword();
  const { error } = await adminClient.auth.admin.updateUserById(profileId, {
    password,
    app_metadata: { ...(authUser.user?.app_metadata ?? {}), must_change_password: true },
  });
  if (error) return fail("The password could not be reset. Please try again.");

  await supabase.from("audit_log").insert({
    actor_id: gate.admin.id,
    action: "user.password_reset",
    entity_type: "profile",
    entity_id: profileId,
    details: { email: profile.email },
  });

  revalidatePath("/settings/users");
  return ok({ name: profile.full_name, email: profile.email, password }, "Password reset.");
}
