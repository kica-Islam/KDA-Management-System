"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { type ActionResult, dbErrorMessage, fail, ok, zodFieldErrors } from "@/lib/action-result";
import { findCurrentAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { ClassWarning } from "@/lib/teaching";

// save_class and assign_to_class return warnings first ("needs_confirmation");
// the admin confirms with "Save anyway" / "Assign anyway", which sends force = true.

export type Checked = { status: "saved"; id: string } | { status: "needs_confirmation"; warnings: ClassWarning[] };

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a time like 10:00.");
const weekday = z.enum(["sat", "sun", "mon", "tue", "wed", "thu", "fri"], { error: "Choose the day." });
const optionalUuid = z.union([z.literal(""), z.uuid()]);

const classSchema = z.object({
  name: z.string().trim().min(1, "Enter a class name.").max(120, "Use 120 characters or fewer."),
  course_id: z.uuid({ error: "Choose the course." }),
  track_id: optionalUuid,
  teacher_id: optionalUuid,
  room_id: optionalUuid,
  capacity: z
    .string()
    .trim()
    .refine((v) => v === "" || (/^\d{1,3}$/.test(v) && Number(v) >= 1 && Number(v) <= 200), "Enter a number from 1 to 200, or leave it empty."),
  status: z.enum(["active", "closed"]),
  note: z.string().trim().max(1000, "Use 1,000 characters or fewer."),
  slots: z
    .array(
      z
        .object({ day: weekday, starts_at: time, ends_at: time })
        .refine((s) => s.ends_at > s.starts_at, { message: "The end time must be after the start time.", path: ["ends_at"] }),
    )
    .max(14, "A class can have at most 14 weekly time slots."),
});

export type ClassInput = z.input<typeof classSchema>;

function refresh(classId?: string) {
  revalidatePath("/classes", "layout");
  revalidatePath("/teachers", "layout");
  revalidatePath("/attendance", "layout");
  if (classId) revalidatePath(`/classes/${classId}`);
}

const gate = async () => ((await findCurrentAdmin()) ? null : fail("Your session has ended. Sign in again."));

function toChecked(data: unknown): Checked | null {
  const d = data as { status?: string; id?: string; warnings?: ClassWarning[] } | null;
  if (d?.status === "saved" && d.id) return { status: "saved", id: d.id };
  if (d?.status === "needs_confirmation") return { status: "needs_confirmation", warnings: d.warnings ?? [] };
  return null;
}

export async function saveClass(classId: string | null, input: ClassInput, force: boolean): Promise<ActionResult<Checked>> {
  const denied = await gate();
  if (denied) return denied;
  if (classId !== null && !z.uuid().safeParse(classId).success) return fail("Invalid request.");
  const parsed = classSchema.safeParse(input);
  if (!parsed.success) return fail("Check the highlighted fields.", zodFieldErrors(parsed.error));
  const v = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_class", {
    p_id: classId as string,
    p: { ...v, capacity: v.capacity },
    p_force: force,
  });
  if (error) return fail(dbErrorMessage(error));
  const checked = toChecked(data);
  if (!checked) return fail("Something went wrong. Please try again.");
  if (checked.status === "saved") refresh(checked.id);
  return ok(checked, checked.status === "saved" ? (classId ? "Class saved." : `Class "${v.name}" created.`) : undefined);
}

export async function assignToClass(classId: string, enrollmentId: string, force: boolean): Promise<ActionResult<Checked>> {
  const denied = await gate();
  if (denied) return denied;
  if (!z.uuid().safeParse(classId).success || !z.uuid().safeParse(enrollmentId).success) return fail("Invalid request.");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("assign_to_class", { p_class_id: classId, p_enrollment_id: enrollmentId, p_force: force });
  if (error) return fail(dbErrorMessage(error));
  const checked = toChecked(data);
  if (!checked) return fail("Something went wrong. Please try again.");
  if (checked.status === "saved") {
    refresh(classId);
    revalidatePath("/students", "layout");
  }
  return ok(checked, checked.status === "saved" ? "Added to the class." : undefined);
}

export async function removeFromClass(membershipId: string, reason: string): Promise<ActionResult> {
  const denied = await gate();
  if (denied) return denied;
  if (!z.uuid().safeParse(membershipId).success) return fail("Invalid request.");
  const why = z.string().trim().max(500, "Use 500 characters or fewer.").safeParse(reason);
  if (!why.success) return fail(why.error.issues[0].message, { reason: why.error.issues[0].message });
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_from_class", { p_membership_id: membershipId, p_reason: why.data || (null as unknown as string) });
  if (error) return fail(dbErrorMessage(error));
  refresh();
  revalidatePath("/students", "layout");
  return ok(undefined, "Removed from the class. Past attendance is kept.");
}

// ---------------------------------------------------------------------------
// Rooms (Classes → Rooms)
// ---------------------------------------------------------------------------
const roomSchema = z.object({
  name: z.string().trim().min(1, "Enter the room name.").max(60, "Use 60 characters or fewer."),
  capacity: z
    .string()
    .trim()
    .refine((v) => v === "" || (/^\d{1,3}$/.test(v) && Number(v) >= 1 && Number(v) <= 500), "Enter a number from 1 to 500, or leave it empty."),
  note: z.string().trim().max(300, "Use 300 characters or fewer."),
  active: z.boolean(),
});

export type RoomInput = z.input<typeof roomSchema>;

export async function saveRoom(roomId: string | null, input: RoomInput): Promise<ActionResult> {
  const denied = await gate();
  if (denied) return denied;
  if (roomId !== null && !z.uuid().safeParse(roomId).success) return fail("Invalid request.");
  const parsed = roomSchema.safeParse(input);
  if (!parsed.success) return fail("Check the highlighted fields.", zodFieldErrors(parsed.error));
  const v = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_room", {
    p_id: roomId as string,
    p_name: v.name,
    p_capacity: (v.capacity === "" ? null : Number(v.capacity)) as number,
    p_note: v.note,
    p_active: v.active,
  });
  if (error) return fail(dbErrorMessage(error), error.message?.includes("name") ? { name: dbErrorMessage(error) } : undefined);
  refresh();
  return ok(undefined, roomId ? "Room saved." : `Room "${v.name}" added.`);
}

export async function deleteRoom(roomId: string): Promise<ActionResult> {
  const denied = await gate();
  if (denied) return denied;
  if (!z.uuid().safeParse(roomId).success) return fail("Invalid request.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_room", { p_id: roomId });
  if (error) return fail(dbErrorMessage(error));
  refresh();
  return ok(undefined, "Room deleted.");
}
