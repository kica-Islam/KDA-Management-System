import "server-only";
import type { SchoolInfo } from "@/lib/email/templates";
import { serverEnv } from "@/lib/env.server";
import { toOrganization } from "@/lib/settings";
import { createAdminClient } from "@/lib/supabase/admin";

/** Email addresses of active admins (Super Admins only when asked). Server key. */
export async function adminEmails(onlySuper = false): Promise<string[]> {
  let q = createAdminClient().from("profiles").select("email").eq("status", "active");
  if (onlySuper) q = q.eq("role", "super_admin");
  const { data } = await q;
  return (data ?? []).map((p) => p.email).filter((e): e is string => Boolean(e));
}

export async function schoolInfo(): Promise<SchoolInfo> {
  const { data } = await createAdminClient().from("settings").select("value").eq("key", "organization").maybeSingle();
  const org = toOrganization(data?.value);
  return { name: org.name || "Darul-Arqam", phone: org.phone, email: org.email, website: org.website };
}

/** An absolute link into the app for emails, or null when APP_URL is not set. */
export function appLink(path: string): string | null {
  const base = serverEnv().APP_URL;
  return base ? `${base.replace(/\/$/, "")}${path}` : null;
}
