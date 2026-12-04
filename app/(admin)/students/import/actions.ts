"use server";

import { revalidatePath } from "next/cache";
import { type ActionResult, dbErrorMessage, fail, ok } from "@/lib/action-result";
import { findCurrentAdmin } from "@/lib/auth";
import { loadCourses } from "@/lib/courses";
import { type AnalyzedFile, analyzeImport, type ExistingStudent, IMPORT_MAX_BYTES, type ImportPreview } from "@/lib/import";
import type { Json } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

export type ImportResult = { imported: number; skipped: number; notImported: number };

/** Reads the uploaded file and checks every row. Nothing is saved. */
async function analyze(formData: FormData): Promise<AnalyzedFile> {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choose a CSV or Excel file first." };
  if (file.size > IMPORT_MAX_BYTES) return { ok: false, error: "The file is larger than 1 MB. Split it into smaller files." };
  const supabase = await createClient();
  const [courses, existing] = await Promise.all([
    loadCourses(supabase),
    supabase.from("students").select("name_key, email, student_no").limit(50_000),
  ]);
  if (existing.error) return { ok: false, error: dbErrorMessage(existing.error) };
  const known: ExistingStudent[] = existing.data
    .filter((s) => s.name_key)
    .map((s) => ({ name_key: s.name_key as string, email: s.email, student_no: s.student_no }));
  const bytes = new Uint8Array(await file.arrayBuffer());
  return analyzeImport(bytes, file.name, courses, known);
}

export async function previewImport(formData: FormData): Promise<ActionResult<ImportPreview>> {
  if (!(await findCurrentAdmin())) return fail("Your session has ended. Sign in again.");
  const result = await analyze(formData);
  return result.ok ? ok(result.preview) : fail(result.error);
}

/** Confirm: the file is read and checked again on the server, then the ready rows are saved in one transaction. */
export async function runImport(formData: FormData): Promise<ActionResult<ImportResult>> {
  if (!(await findCurrentAdmin())) return fail("Your session has ended. Sign in again.");
  const result = await analyze(formData);
  if (!result.ok) return fail(result.error);
  const { payloads, preview } = result;
  if (payloads.length === 0) return fail("No rows are ready to import. Fix the errors in the file and upload it again.");

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("import_students", { p_rows: payloads as unknown as Json });
  if (error) return fail(dbErrorMessage(error));
  const summary = data as { imported: number; skipped: unknown[] };

  revalidatePath("/students", "layout");
  revalidatePath("/notifications");
  return ok(
    {
      imported: summary.imported,
      skipped: preview.counts.duplicates + summary.skipped.length,
      notImported: preview.counts.withErrors,
    },
    `${summary.imported} student${summary.imported === 1 ? "" : "s"} imported.`,
  );
}
