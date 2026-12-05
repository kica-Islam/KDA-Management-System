import type { Metadata } from "next";
import { Suspense } from "react";
import { SectionHeader } from "@/components/shell/section-header";
import { NotificationSettingsContent } from "./notification-settings-content";

export const metadata: Metadata = { title: "Notifications · Settings" };

export default function NotificationSettingsPage() {
  return (
    <div className="flex flex-col gap-6">
      <SectionHeader
        sectionSlug="settings"
        title="Notifications"
        subtitle="Which events show in-app and send email, the absence alert and the birthday messages."
      />
      <Suspense fallback={<div className="h-[640px] animate-pulse rounded-md bg-gray-100" />}>
        <NotificationSettingsContent />
      </Suspense>
    </div>
  );
}
