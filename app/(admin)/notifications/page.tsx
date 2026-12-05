import {
  Bell,
  BookCopy,
  CalendarX,
  CircleDollarSign,
  ClipboardList,
  DatabaseBackup,
  FileUp,
  type LucideIcon,
  Newspaper,
  Receipt,
  RotateCcw,
  TriangleAlert,
  UserPlus,
  UserX,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SectionHeader } from "@/components/shell/section-header";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Pager } from "@/components/ui/pager";
import { cn } from "@/lib/cn";
import { formatDateTime, formatMonthLong } from "@/lib/format";
import { readPage, type SearchParams, withParams } from "@/lib/pagination";
import { currentMonth } from "@/lib/student-profile";
import { createClient } from "@/lib/supabase/server";
import { MarkAllReadButton, MarkReadButton, SecondCourseActions } from "./notification-controls";

export const metadata: Metadata = { title: "Notifications" };

type Filter = "all" | "unread" | "action";

/** Icon, label and the screen to open for each kind (the student profile wins when the note has a student). */
const KIND_META: Record<string, { icon: LucideIcon; label: string; tone: string; href?: string; linkLabel?: string }> = {
  new_enrollment: { icon: UserPlus, label: "New application", tone: "bg-primary-50 text-primary-700" },
  reenrollment: { icon: RotateCcw, label: "Re-enrollment", tone: "bg-info-bg text-info-text" },
  second_course: { icon: BookCopy, label: "Second course", tone: "bg-warning-bg text-warning-text" },
  needs_review: { icon: TriangleAlert, label: "Needs review", tone: "bg-warning-bg text-warning-text" },
  import_done: { icon: FileUp, label: "Import", tone: "bg-gray-100 text-gray-700", href: "/students", linkLabel: "View students" },
  bills_created: { icon: Receipt, label: "Monthly bills", tone: "bg-gray-100 text-gray-700", href: "/billing", linkLabel: "Student billing" },
  billing_stopped: { icon: CircleDollarSign, label: "Billing stopped", tone: "bg-gray-100 text-gray-700" },
  scholarship_ended: { icon: CircleDollarSign, label: "Scholarship ended", tone: "bg-gray-100 text-gray-700" },
  month_waived: { icon: CircleDollarSign, label: "Month waived", tone: "bg-gray-100 text-gray-700" },
  refund: { icon: CircleDollarSign, label: "Refund", tone: "bg-gray-100 text-gray-700" },
  unpaid_month: { icon: CircleDollarSign, label: "Unpaid months", tone: "bg-danger-bg text-danger-text", href: "/billing/unpaid-months", linkLabel: "Unpaid months" },
  absence_streak: { icon: UserX, label: "Absences", tone: "bg-danger-bg text-danger-text", href: "/attendance/alerts", linkLabel: "Attendance alerts" },
  attendance_missing: { icon: CalendarX, label: "Attendance", tone: "bg-warning-bg text-warning-text", href: "/attendance", linkLabel: "Take attendance" },
  daily_summary: { icon: Newspaper, label: "Daily summary", tone: "bg-primary-50 text-primary-700", href: "/dashboard", linkLabel: "Dashboard" },
  backup: { icon: DatabaseBackup, label: "Backup", tone: "bg-gray-100 text-gray-700", href: "/settings/backup", linkLabel: "Backup settings" },
};
/** The profile tab a student link opens. */
const STUDENT_TAB: Record<string, string> = {
  absence_streak: "attendance",
  billing_stopped: "billing",
  scholarship_ended: "billing",
  month_waived: "billing",
  refund: "billing",
};
const FALLBACK_META = { icon: ClipboardList, label: "Notice", tone: "bg-gray-100 text-gray-700" };

export default function NotificationsPage({ searchParams }: PageProps<"/notifications">) {
  return (
    <div className="flex flex-col gap-5">
      <Suspense fallback={<SectionHeader sectionSlug="notifications" title="Notifications" />}>
        <NotificationsHeader />
      </Suspense>
      <Suspense
        fallback={<div className="h-96 animate-pulse rounded-md bg-gray-100" aria-busy="true" aria-label="Loading notifications" />}
      >
        <NotificationList searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function NotificationsHeader() {
  const supabase = await createClient();
  const { data: unread } = await supabase.rpc("unread_notification_count");
  return (
    <SectionHeader
      sectionSlug="notifications"
      title="Notifications"
      subtitle="Applications, decisions waiting for an admin, money actions and the evening checks. Read marks are your own."
      actions={<MarkAllReadButton disabled={!unread} />}
    />
  );
}

type Row = {
  id: string;
  kind: string;
  title: string;
  body: string | null;
  student_id: string | null;
  data: { previous?: { course?: string }[]; new_course?: string; date?: string } | null;
  action_state: string | null;
  resolved_at: string | null;
  created_at: string;
  notification_reads: { read_at: string }[];
  resolver: { full_name: string } | null;
};

async function NotificationList({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [params, supabase] = await Promise.all([searchParams, createClient()]);
  const raw = Array.isArray(params.show) ? params.show[0] : params.show;
  const filter: Filter = raw === "unread" || raw === "action" ? raw : "all";
  const page = readPage(params);

  // Read marks are limited to the current admin by RLS, so an empty list means unread for me.
  let query = supabase
    .from("notifications")
    .select(
      "id, kind, title, body, student_id, data, action_state, resolved_at, created_at, notification_reads(read_at), resolver:profiles!notifications_resolved_by_fkey(full_name)",
      { count: "exact" },
    );
  if (filter === "unread") query = query.is("notification_reads", null);
  if (filter === "action") query = query.eq("action_state", "open");
  const [{ data, count, error }, open, unread] = await Promise.all([
    query.order("created_at", { ascending: false }).range(page.from, page.to),
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("action_state", "open"),
    supabase.rpc("unread_notification_count"),
  ]);
  const rows = (data ?? []) as unknown as Row[];
  const month = formatMonthLong(currentMonth());
  const here = `/notifications${withParams(params, {}).replace(/^\?$/, "")}`;

  const tabs: { value: Filter; label: string; count?: number }[] = [
    { value: "all", label: "All" },
    { value: "unread", label: "Unread", count: unread.data ?? 0 },
    { value: "action", label: "Needs action", count: open.count ?? 0 },
  ];

  return (
    <div className="flex flex-col gap-4">
      <nav aria-label="Show" className="flex flex-wrap gap-1.5">
        {tabs.map((t) => {
          const active = t.value === filter;
          return (
            <Link
              key={t.value}
              href={`/notifications${withParams(params, { show: t.value === "all" ? null : t.value, page: null }).replace(/^\?$/, "")}`}
              aria-current={active ? "page" : undefined}
              className={cn(
                "inline-flex h-11 items-center gap-1.5 rounded-sm border px-3 text-body md:h-9",
                active ? "border-primary-600 bg-primary-50 font-medium text-primary-700" : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50",
              )}
            >
              {t.label}
              {t.count ? (
                <span className="rounded-full bg-white px-1.5 text-caption text-gray-700 tabular ring-1 ring-gray-200">{t.count}</span>
              ) : null}
            </Link>
          );
        })}
      </nav>

      <div className="overflow-hidden rounded-md border border-gray-200 bg-white shadow-sm">
        {error ? (
          <p role="alert" className="px-4 py-8 text-center text-body text-danger-text">
            Notifications could not be loaded. Refresh the page to try again.
          </p>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={Bell}
            title={
              filter === "unread"
                ? "You have read every notification."
                : filter === "action"
                  ? "Nothing is waiting for a decision."
                  : "No notifications yet. New applications and the evening checks appear here."
            }
            action={
              filter !== "all" ? (
                <ButtonLink href="/notifications" variant="secondary" size="sm">
                  Show all
                </ButtonLink>
              ) : undefined
            }
          />
        ) : (
          <ol className="divide-y divide-gray-200">
            {rows.map((n) => {
              const meta: { icon: LucideIcon; label: string; tone: string; href?: string; linkLabel?: string } = KIND_META[n.kind] ?? FALLBACK_META;
              const Icon = meta.icon;
              const isUnread = n.notification_reads.length === 0;
              const previous = (n.data?.previous ?? []).map((p) => p.course ?? "").filter(Boolean);
              return (
                <li key={n.id} className={cn("flex gap-3 px-4 py-3.5 md:px-5", isUnread && "bg-primary-50/40")}>
                  <span className={cn("mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-full", meta.tone)}>
                    <Icon aria-hidden="true" className="size-4" />
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
                      <p className={cn("text-body text-gray-900", isUnread && "font-medium")}>
                        {isUnread ? <span className="sr-only">Unread: </span> : null}
                        {n.title}
                      </p>
                      <span className="flex shrink-0 items-center gap-2 text-small whitespace-nowrap text-gray-500 tabular">
                        {isUnread ? <span aria-hidden="true" className="size-2 rounded-full bg-primary-600" /> : null}
                        {formatDateTime(n.created_at)}
                      </span>
                    </div>
                    {n.body ? <p className="text-small text-gray-600">{n.body}</p> : null}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                      <Badge tone="neutral">{meta.label}</Badge>
                      {n.kind === "second_course" && n.action_state === "closed_previous" ? (
                        <span className="text-small text-gray-600">
                          Previous course closed{n.resolver ? ` by ${n.resolver.full_name}` : ""}
                          {n.resolved_at ? `, ${formatDateTime(n.resolved_at)}` : ""}.
                        </span>
                      ) : null}
                      {n.kind === "second_course" && n.action_state === "kept_both" ? (
                        <span className="text-small text-gray-600">
                          Both courses kept{n.resolver ? ` by ${n.resolver.full_name}` : ""}
                          {n.resolved_at ? `, ${formatDateTime(n.resolved_at)}` : ""}.
                        </span>
                      ) : null}
                      {n.student_id ? (
                        <Link
                          href={`/students/${n.student_id}/${STUDENT_TAB[n.kind] ?? "courses"}?from=${encodeURIComponent(here)}`}
                          className="text-small font-medium text-primary-700 hover:underline"
                        >
                          Open student
                        </Link>
                      ) : meta.href ? (
                        <Link
                          href={n.kind === "attendance_missing" && n.data?.date ? `/attendance?date=${n.data.date}` : meta.href}
                          className="text-small font-medium text-primary-700 hover:underline"
                        >
                          {meta.linkLabel ?? "Open"}
                        </Link>
                      ) : null}
                      {isUnread ? <MarkReadButton id={n.id} title={n.title} /> : null}
                    </div>
                    {n.kind === "second_course" && n.action_state === "open" ? (
                      <SecondCourseActions
                        id={n.id}
                        studentName={n.title.split(" enrolled in ")[0] ?? "this student"}
                        previous={previous}
                        newCourse={n.data?.new_course ?? "The new course"}
                        monthLabel={month}
                      />
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
        {rows.length > 0 ? (
          <div className="border-t border-gray-200">
            <Pager state={page} total={count ?? 0} params={params} />
          </div>
        ) : null}
      </div>
    </div>
  );
}
