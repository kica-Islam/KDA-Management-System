import type { z } from "zod";

export type ActionResult<T = undefined> =
  | { ok: true; data: T; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

export function ok<T>(data: T, message?: string): ActionResult<T> {
  return { ok: true, data, message };
}

export function fail(error: string, fieldErrors?: Record<string, string>): ActionResult<never> {
  return { ok: false, error, fieldErrors };
}

/** First Zod message per field, keyed by the field path. */
export function zodFieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_form";
    out[key] ??= issue.message;
  }
  return out;
}

/** Turn a Postgres/PostgREST error into a message safe to show an admin. */
export function dbErrorMessage(error: { code?: string; message?: string } | null): string {
  if (!error) return "Something went wrong. Please try again.";
  // Our own raised exceptions (22023 invalid input, P0001/P0002, 42501 permission) carry readable text.
  if (error.code && ["22023", "P0001", "P0002", "42501"].includes(error.code) && error.message) {
    return error.message;
  }
  return "Something went wrong. Please try again.";
}
