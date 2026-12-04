"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { type ActionResult, dbErrorMessage, fail, ok } from "@/lib/action-result";
import { findCurrentAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const ids = z.array(z.uuid()).max(200);

/** Mark notifications read for the current admin; `null` marks every notification. */
export async function markNotificationsRead(list: string[] | null): Promise<ActionResult> {
  if (!(await findCurrentAdmin())) return fail("Your session has ended. Sign in again.");
  if (list !== null && !ids.safeParse(list).success) return fail("Notification not found.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("mark_notifications_read", { p_ids: list as string[] });
  if (error) return fail(dbErrorMessage(error));
  revalidatePath("/", "layout");
  return ok(undefined, list === null ? "All notifications marked as read." : "Marked as read.");
}

/** "Close the previous course?" (spec 5.4): close ends the earlier course this month; keep leaves both open. */
export async function resolveSecondCourse(notificationId: string, choice: "close" | "keep"): Promise<ActionResult> {
  if (!(await findCurrentAdmin())) return fail("Your session has ended. Sign in again.");
  if (!z.uuid().safeParse(notificationId).success || (choice !== "close" && choice !== "keep")) {
    return fail("Notification not found.");
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("resolve_second_course", { p_notification_id: notificationId, p_choice: choice });
  if (error) return fail(dbErrorMessage(error));
  revalidatePath("/", "layout");
  return ok(
    undefined,
    choice === "close" ? "Previous course closed. It is billed until the end of this month." : "Both courses kept.",
  );
}
