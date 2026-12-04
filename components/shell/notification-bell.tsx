import { Bell } from "lucide-react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

const linkClass =
  "relative inline-flex size-11 items-center justify-center rounded-sm text-gray-600 hover:bg-gray-100 hover:text-gray-900";

/** Bell without a count: the Suspense fallback, and the view when the count cannot be read. */
export function PlainBell() {
  return (
    <Link href="/notifications" aria-label="Notifications" className={linkClass}>
      <Bell aria-hidden="true" className="size-5" />
    </Link>
  );
}

/** Bell with this admin's unread count (read marks are per admin). */
export async function NotificationBell() {
  const supabase = await createClient();
  const { data: unread, error } = await supabase.rpc("unread_notification_count");
  if (error || !unread) return <PlainBell />;
  const shown = unread > 99 ? "99+" : String(unread);
  return (
    <Link href="/notifications?show=unread" aria-label={`Notifications, ${unread} unread`} className={linkClass}>
      <Bell aria-hidden="true" className="size-5" />
      <span
        aria-hidden="true"
        className="absolute top-1.5 right-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-danger-solid px-1 text-caption leading-none text-white tabular"
      >
        {shown}
      </span>
    </Link>
  );
}
