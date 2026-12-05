"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { type ActionResult, dbErrorMessage, fail, ok } from "@/lib/action-result";
import { parseIsoDate } from "@/lib/age";
import { findCurrentAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

// The database refuses future dates and students who were not in the class on
// that date; the first save is logged as taken, later changes as corrections.

const marksSchema = z
  .array(
    z.object({
      student_id: z.uuid(),
      mark: z.enum(["present", "absent", "late", "excused"]),
      note: z.string().trim().max(300, "Use 300 characters or fewer for a note."),
    }),
  )
  .min(1, "Mark at least one student.")
  .max(300);

export type MarkInput = z.input<typeof marksSchema>[number];

export async function saveAttendance(
  classId: string,
  date: string,
  marks: MarkInput[],
): Promise<ActionResult<{ firstTime: boolean; changed: number }>> {
  if (!(await findCurrentAdmin())) return fail("Your session has ended. Sign in again.");
  if (!z.uuid().safeParse(classId).success || !parseIsoDate(date)) return fail("Invalid request.");
  const parsed = marksSchema.safeParse(marks);
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_attendance", { p_class_id: classId, p_date: date, p_marks: parsed.data });
  if (error) return fail(dbErrorMessage(error));
  const result = data as { first_time?: boolean; changed?: number } | null;
  const firstTime = Boolean(result?.first_time);
  const changed = Number(result?.changed ?? 0);
  revalidatePath("/attendance", "layout");
  revalidatePath("/students", "layout");
  revalidatePath(`/classes/${classId}`);
  return ok(
    { firstTime, changed },
    firstTime ? "Attendance saved." : changed ? `${changed} ${changed === 1 ? "correction" : "corrections"} saved and logged.` : "No changes to save.",
  );
}
