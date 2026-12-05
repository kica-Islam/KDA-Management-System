"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { type ActionResult, dbErrorMessage, fail, ok, zodFieldErrors } from "@/lib/action-result";
import { findCurrentAdmin } from "@/lib/auth";
import { EVENTS, type EventKey } from "@/lib/notification-settings";
import { createClient } from "@/lib/supabase/server";

const channels = z.object({ in_app: z.boolean(), email: z.boolean() });
const message = (what: string) =>
  z.string().trim().min(1, `Write the ${what} message.`).max(600, "Use 600 characters or fewer.");

const schema = z.object({
  absence_threshold: z.coerce
    .number({ error: "Enter a number from 2 to 20." })
    .int("Enter a whole number.")
    .min(2, "Enter a number from 2 to 20.")
    .max(20, "Enter a number from 2 to 20."),
  unpaid_family_email: z.boolean(),
  birthday_adult: message("adult birthday"),
  birthday_child: message("under-18 birthday"),
  events: z.object(Object.fromEntries(EVENTS.map((e) => [e.key, channels])) as Record<EventKey, typeof channels>),
});

export type NotificationSettingsInput = z.input<typeof schema>;

/** Settings → Notifications (spec 13). Super Admin only; audited in the database. */
export async function saveNotificationSettings(input: NotificationSettingsInput): Promise<ActionResult> {
  const admin = await findCurrentAdmin();
  if (!admin) return fail("Your session has ended. Sign in again.");
  if (!admin.isSuperAdmin) return fail("Only a Super Admin can change notification settings.");
  const parsed = schema.safeParse(input);
  if (!parsed.success) return fail("Check the highlighted fields.", zodFieldErrors(parsed.error));

  const supabase = await createClient();
  const { error } = await supabase.rpc("update_notification_settings", { p: parsed.data });
  if (error) return fail(dbErrorMessage(error));
  revalidatePath("/settings/notifications");
  revalidatePath("/notifications/settings");
  revalidatePath("/attendance/alerts");
  return ok(undefined, "Notification settings saved.");
}
