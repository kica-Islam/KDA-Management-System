import "server-only";
import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { serverEnv } from "@/lib/env.server";
import type { Json } from "@/lib/supabase/database.types";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Public-form protections (spec 4.3): double-submit guard and rate limits.
 * Only HMAC hashes of IPs, emails and submit ids are stored, never raw values.
 */

export type GuardKind = "submit" | "rate_ip" | "rate_email" | "coupon_ip";

export const LIMITS = {
  /** Accepted submissions per hour from one connection. */
  submitPerIp: 10,
  /** Accepted submissions per hour for one email (a large family fits). */
  submitPerEmail: 6,
  /** Coupon checks per hour from one connection. */
  couponPerIp: 30,
} as const;

const SUBMIT_TTL_MINUTES = 30;

export function guardReady(): boolean {
  const env = serverEnv();
  return Boolean(env.SUBMISSION_HASH_SECRET && env.TURNSTILE_SECRET_KEY);
}

export function hmac(value: string): string {
  const secret = serverEnv().SUBMISSION_HASH_SECRET;
  if (!secret) throw new Error("SUBMISSION_HASH_SECRET is not set");
  return createHmac("sha256", secret).update(value).digest("hex");
}

/** The caller's IP as Vercel reports it (first x-forwarded-for entry). Used only to hash. */
export async function clientIp(): Promise<string> {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || h.get("x-real-ip") || "unknown";
}

function sinceMinutes(minutes: number) {
  return new Date(Date.now() - minutes * 60_000).toISOString();
}

export async function countRecent(kind: GuardKind, keyHash: string, minutes = 60): Promise<number> {
  const { count } = await createAdminClient()
    .from("submission_guard")
    .select("id", { count: "exact", head: true })
    .eq("kind", kind)
    .eq("key_hash", keyHash)
    .gte("created_at", sinceMinutes(minutes));
  return count ?? 0;
}

export async function recordHit(kind: GuardKind, keyHash: string): Promise<void> {
  await createAdminClient().from("submission_guard").insert({ kind, key_hash: keyHash });
}

export type Claim =
  | { state: "claimed" }
  | { state: "done"; response: Json }
  | { state: "in_progress" };

/**
 * Claim a submit id. A second request with the same id within 30 minutes gets
 * the first answer back (or "in progress" while the first is still running).
 */
export async function claimSubmit(keyHash: string): Promise<Claim> {
  const db = createAdminClient();
  const { data: existing } = await db
    .from("submission_guard")
    .select("id, response, created_at")
    .eq("kind", "submit")
    .eq("key_hash", keyHash)
    .maybeSingle();

  if (existing) {
    const fresh = new Date(existing.created_at).getTime() > Date.now() - SUBMIT_TTL_MINUTES * 60_000;
    if (fresh) {
      return existing.response === null ? { state: "in_progress" } : { state: "done", response: existing.response };
    }
    await db.from("submission_guard").delete().eq("id", existing.id);
  }

  const { error } = await db.from("submission_guard").insert({ kind: "submit", key_hash: keyHash });
  if (error) {
    // Unique violation: another request claimed it a moment ago.
    return { state: "in_progress" };
  }
  return { state: "claimed" };
}

export async function finishSubmit(keyHash: string, response: Json): Promise<void> {
  await createAdminClient()
    .from("submission_guard")
    .update({ response })
    .eq("kind", "submit")
    .eq("key_hash", keyHash);
}

/** Free a claimed id after a failure, so the family can fix the form and send again. */
export async function releaseSubmit(keyHash: string): Promise<void> {
  await createAdminClient()
    .from("submission_guard")
    .delete()
    .eq("kind", "submit")
    .eq("key_hash", keyHash)
    .is("response", null);
}

/** Drop rows older than a day (called by the keep-alive job). */
export async function cleanupGuard(): Promise<void> {
  await createAdminClient().from("submission_guard").delete().lt("created_at", sinceMinutes(24 * 60));
}
