import type { Metadata } from "next";
import { Suspense } from "react";
import { SectionHeader } from "@/components/shell/section-header";
import { NotificationSettingsContent } from "../../settings/notifications/notification-settings-content";

export const metadata: Metadata = { title: "Settings · Notifications" };

/** The same settings as Settings → Notifications (spec 12.2 lists both). */
export default function NotificationsSettingsTab() {
  return (
    <div className="flex flex-col gap-6">
      <SectionHeader
        sectionSlug="notifications"
        title="Notification settings"
        subtitle="Which events show in-app and send email, the absence alert and the birthday messages. Also under Settings → Notifications."
      />
      <Suspense fallback={<div className="h-[640px] animate-pulse rounded-md bg-gray-100" />}>
        <NotificationSettingsContent />
      </Suspense>
    </div>
  );
}
