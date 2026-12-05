import { ReadOnlyNote } from "@/components/ui/read-only-note";
import { getCurrentAdmin } from "@/lib/auth";
import { toNotificationSettings } from "@/lib/notification-settings";
import { toOrganization } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";
import { NotificationSettingsForm } from "./notification-settings-form";

/** Shared by Settings → Notifications and Notifications → Settings. */
export async function NotificationSettingsContent() {
  const [admin, supabase] = await Promise.all([getCurrentAdmin(), createClient()]);
  const { data } = await supabase.from("settings").select("key, value").in("key", ["notifications", "organization"]);
  const byKey = new Map((data ?? []).map((r) => [r.key, r.value]));
  const org = toOrganization(byKey.get("organization"));
  return (
    <div className="flex flex-col gap-4">
      {admin.isSuperAdmin ? null : <ReadOnlyNote />}
      <NotificationSettingsForm
        initial={toNotificationSettings(byKey.get("notifications"))}
        readOnly={!admin.isSuperAdmin}
        schoolName={org.name || "Darul-Arqam"}
      />
    </div>
  );
}
