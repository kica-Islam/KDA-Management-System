import { ArrowLeft, Cake } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import { SendWishes } from "@/components/students/send-wishes";
import { StatusControl } from "@/components/students/status-control";
import { Badge } from "@/components/ui/badge";
import { ageOn, birthdayToday } from "@/lib/age";
import { getCurrentAdmin } from "@/lib/auth";
import { loadWishTexts, wishesFor } from "@/lib/birthdays";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/format";
import type { SearchParams } from "@/lib/pagination";
import { loadStudentProfile, type StudentProfile } from "@/lib/student-profile";
import { CREATED_VIA, safeReturnPath, studentNo } from "@/lib/students";
import { createClient } from "@/lib/supabase/server";
import { ProfileMenu } from "./profile-menu";

export type ProfileTab = "overview" | "courses" | "billing" | "attendance" | "history";

const TABS: { key: ProfileTab; label: string; path: string }[] = [
  { key: "overview", label: "Overview", path: "" },
  { key: "courses", label: "Courses & Schedule", path: "/courses" },
  { key: "billing", label: "Billing", path: "/billing" },
  { key: "attendance", label: "Attendance", path: "/attendance" },
  { key: "history", label: "Notes & History", path: "/history" },
];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type ShellProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
  tab: ProfileTab;
  children: (ctx: { profile: StudentProfile; isSuperAdmin: boolean }) => ReactNode;
};

/**
 * Header, Back button and tabs shared by every profile tab (spec 5.3). Each
 * tab page gets its own Suspense boundary, so switching tabs shows the
 * skeleton at once instead of blocking.
 */
export function ProfileShell(props: ShellProps) {
  return (
    <Suspense fallback={<ProfileSkeleton />}>
      <ProfileShellContent {...props} />
    </Suspense>
  );
}

export function ProfileSkeleton() {
  return (
    <div className="flex flex-col gap-5" aria-busy="true" aria-label="Loading student">
      <div className="h-9 w-20 animate-pulse rounded-sm bg-gray-100" />
      <div className="flex flex-col gap-2">
        <div className="h-8 w-64 animate-pulse rounded-sm bg-gray-100" />
        <div className="h-5 w-96 max-w-full animate-pulse rounded-sm bg-gray-100" />
      </div>
      <div className="h-11 w-full animate-pulse rounded-sm bg-gray-100" />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="h-96 animate-pulse rounded-md bg-gray-100" />
        <div className="h-96 animate-pulse rounded-md bg-gray-100" />
      </div>
    </div>
  );
}

async function ProfileShellContent({
  params,
  searchParams,
  tab,
  children,
}: ShellProps) {
  const [{ id }, sp, admin] = await Promise.all([params, searchParams, getCurrentAdmin()]);
  if (!UUID.test(id)) notFound();
  const profile = await loadStudentProfile(id);
  if (!profile) notFound();

  const { student: s } = profile;
  const fromRaw = Array.isArray(sp.from) ? sp.from[0] : sp.from;
  const back = safeReturnPath(fromRaw);
  const keepFrom = fromRaw ? `?from=${encodeURIComponent(back)}` : "";
  const name = `${s.first_name} ${s.last_name}`;
  const age = s.date_of_birth ? ageOn(s.date_of_birth) : null;
  const birthday = s.date_of_birth ? birthdayToday(s.date_of_birth) : null;

  return (
    <div className="flex flex-col gap-5">
      <Link
        href={back}
        className="inline-flex h-9 items-center gap-1.5 self-start rounded-sm px-2 -ml-2 text-body text-gray-600 hover:bg-gray-100 hover:text-gray-900"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        Back
      </Link>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <h1 className="flex flex-wrap items-baseline gap-x-2.5 text-h1 text-gray-900">
            <span className="text-balance">{name}</span>
            <span className="text-h3 font-normal text-gray-500 tabular">{studentNo(s.student_no)}</span>
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-small text-gray-600">
            {age !== null ? <span className="mr-1">Age {age}</span> : null}
            {birthday !== null ? (
              <Badge tone="accent" icon={<Cake aria-hidden="true" className="size-3" />}>
                Birthday today · turns {birthday}
              </Badge>
            ) : null}
            {s.existing_student ? <Badge tone="primary">Existing student</Badge> : <Badge>New student</Badge>}
            {s.status === "pending_review" ? (
              <Badge tone="warning">Review needed{s.review_reason ? `: ${s.review_reason}` : ""}</Badge>
            ) : null}
            {s.archived_at ? <Badge tone="danger">Archived {formatDate(s.archived_at)}</Badge> : null}
            {s.status === "left" && s.left_on ? <Badge>Left {formatDate(s.left_on)}</Badge> : null}
            <span className="ml-1 text-gray-500">
              {CREATED_VIA[s.created_via]} · registered {formatDate(s.registered_at)}
              {s.reenrolled_at ? ` · re-enrolled ${formatDate(s.reenrolled_at)}` : ""}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {birthday !== null && !s.archived_at ? (
            <Suspense fallback={null}>
              <Wishes student={s} turns={birthday} />
            </Suspense>
          ) : null}
          <StatusControl studentId={s.id} studentName={name} status={s.status} />
          <ProfileMenu
            studentId={s.id}
            studentName={name}
            archived={Boolean(s.archived_at)}
            isSuperAdmin={admin.isSuperAdmin}
            backHref={back}
          />
        </div>
      </div>

      <nav aria-label="Student profile" className="-mx-4 no-scrollbar overflow-x-auto overflow-y-hidden border-b border-gray-200 px-4 lg:mx-0 lg:px-0">
        <ul className="flex min-w-max gap-1">
          {TABS.map((t) => {
            const active = t.key === tab;
            return (
              <li key={t.key}>
                <Link
                  href={`/students/${s.id}${t.path}${keepFrom}`}
                  aria-current={active ? "page" : undefined}
                  scroll={false}
                  className={cn(
                    "-mb-px inline-flex h-11 items-center border-b-2 px-3 text-body whitespace-nowrap transition-colors duration-150",
                    active
                      ? "border-primary-600 font-medium text-primary-600"
                      : "border-transparent text-gray-600 hover:border-gray-300 hover:text-gray-900",
                  )}
                >
                  {t.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {children({ profile, isSuperAdmin: admin.isSuperAdmin })}
    </div>
  );
}

async function Wishes({
  student,
  turns,
}: {
  student: { first_name: string; last_name: string; phone: string | null; guardian_name: string | null };
  turns: number;
}) {
  const wishes = wishesFor(student, turns, await loadWishTexts(await createClient()));
  return <SendWishes href={wishes.href} audience={wishes.audience} name={`${student.first_name} ${student.last_name}`} size="md" />;
}
