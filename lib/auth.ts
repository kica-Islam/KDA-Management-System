import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";

export type AppRole = Database["public"]["Enums"]["app_role"];

export type CurrentAdmin = {
  id: string;
  email: string;
  fullName: string;
  role: AppRole;
  isSuperAdmin: boolean;
};

/**
 * Data access layer: the signed-in admin, or null. Verifies the JWT and
 * requires an active profile row. Cached per request.
 */
export const findCurrentAdmin = cache(async (): Promise<CurrentAdmin | null> => {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (!userId) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, email, full_name, role, status")
    .eq("id", userId)
    .maybeSingle();

  if (!profile || profile.status !== "active") return null;

  return {
    id: profile.id,
    email: profile.email,
    fullName: profile.full_name,
    role: profile.role,
    isSuperAdmin: profile.role === "super_admin",
  };
});

/** For pages: the signed-in admin, or a redirect to the login page. */
export async function getCurrentAdmin(): Promise<CurrentAdmin> {
  const admin = await findCurrentAdmin();
  if (!admin) redirect("/auth/signout?reason=no-access");
  return admin;
}
