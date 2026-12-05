"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { type ActionResult, dbErrorMessage, fail, ok, zodFieldErrors } from "@/lib/action-result";
import { findCurrentAdmin } from "@/lib/auth";
import { serverEnv } from "@/lib/env.server";
import { createClient } from "@/lib/supabase/server";

const schema = z.object({
  sheet_url: z
    .string()
    .trim()
    .max(300, "Use 300 characters or fewer.")
    .refine((v) => v === "" || /^https:\/\/docs\.google\.com\/spreadsheets\/d\/[A-Za-z0-9_-]+/.test(v), {
      message: "Paste the Google Sheet link (https://docs.google.com/spreadsheets/d/…).",
    }),
});

async function superAdmin(what: string) {
  const admin = await findCurrentAdmin();
  if (!admin) return fail("Your session has ended. Sign in again.");
  if (!admin.isSuperAdmin) return fail(`Only a Super Admin can ${what}.`);
  return null;
}

/** Settings → Backup: the link to the private Sheet (spec 13). Audited. */
export async function saveBackupSheet(input: { sheet_url: string }): Promise<ActionResult> {
  const denied = await superAdmin("change the backup settings");
  if (denied) return denied;
  const parsed = schema.safeParse(input);
  if (!parsed.success) return fail("Check the highlighted field.", zodFieldErrors(parsed.error));
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_backup_settings", { p: parsed.data });
  if (error) return fail(dbErrorMessage(error));
  revalidatePath("/settings/backup");
  return ok(undefined, parsed.data.sheet_url ? "Sheet link saved." : "Sheet link removed.");
}

/**
 * "Back up now": asks the Apps Script web app (BACKUP_TRIGGER_URL) to run the
 * backup and waits for it. The script reports the result to /api/backup/report
 * itself, so the page shows it after a refresh.
 */
export async function backUpNow(): Promise<ActionResult> {
  const denied = await superAdmin("start a backup");
  if (denied) return denied;
  const { BACKUP_TRIGGER_URL, BACKUP_TOKEN } = serverEnv();
  if (!BACKUP_TRIGGER_URL || !BACKUP_TOKEN) {
    return fail("“Back up now” is not set up yet. Add BACKUP_TRIGGER_URL in Vercel (scripts/backup/README.md, “Back up now”).");
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("log_backup_request");
  if (error) return fail(dbErrorMessage(error));

  const answer = await askScript(BACKUP_TRIGGER_URL, BACKUP_TOKEN);
  revalidatePath("/settings/backup");
  if (answer === "timeout") {
    return fail("The backup script did not answer in time. Check the _log tab in the Sheet, then refresh this page.");
  }
  if (answer?.ok) return ok(undefined, "Backup finished. Every table was copied to the Sheet.");
  if (answer?.error === "unauthorized") return fail("The backup script refused the request: BACKUP_TOKEN does not match its Script Property.");
  if (answer?.error === "busy") return fail("A backup is already running. Try again in a minute.");
  if (answer?.error === "not_configured") return fail("The backup script is missing its Script Properties (BACKUP_URL, BACKUP_TOKEN).");
  if (answer?.error === "failed") return fail(`The backup failed: ${answer.message ?? "see the _log tab in the Sheet."}`);
  return fail("The backup script sent an unexpected answer. Check BACKUP_TRIGGER_URL (it ends in /exec).");
}

type ScriptAnswer = { ok?: boolean; error?: string; message?: string } | null;

async function askScript(url: string, token: string): Promise<ScriptAnswer | "timeout"> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
      redirect: "follow",
      cache: "no-store",
      signal: AbortSignal.timeout(240_000),
    });
    return (await res.json().catch(() => null)) as ScriptAnswer;
  } catch (e) {
    console.error("[backup:now]", e instanceof Error ? e.name : "error");
    return "timeout";
  }
}
