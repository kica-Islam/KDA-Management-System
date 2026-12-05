import { ArrowLeft, Pencil } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { seoulToday, toIsoDate } from "@/lib/age";
import { getCurrentAdmin } from "@/lib/auth";
import { cn } from "@/lib/cn";
import type { SearchParams } from "@/lib/pagination";
import { safeReturnPath } from "@/lib/students";
import { createClient } from "@/lib/supabase/server";
import { EMPLOYMENT, formatDay, serviceLength } from "@/lib/teaching";
import { loadTeacher, type TeacherRecord } from "@/lib/teachers";

export type TeacherTab = "overview" | "classes" | "students";

const TABS: { key: TeacherTab; label: string; path: string }[] = [
  { key: "overview", label: "Overview", path: "" },
  { key: "classes", label: "Classes", path: "/classes" },
  { key: "students", label: "Students", path: "/students" },
];

type ShellProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
  tab: TeacherTab;
  children: (ctx: { teacher: TeacherRecord; isSuperAdmin: boolean; today: string; keepFrom: string }) => ReactNode;
};

/** Header, Back button and tabs for every teacher profile tab (spec 6). */
export function TeacherShell(props: ShellProps) {
  return (
    <Suspense fallback={<TeacherSkeleton />}>
      <ShellContent {...props} />
    </Suspense>
  );
}

function TeacherSkeleton() {
  return (
    <div className="flex flex-col gap-5" aria-busy="true" aria-label="Loading teacher">
      <div className="h-9 w-20 animate-pulse rounded-sm bg-gray-100" />
      <div className="h-8 w-64 animate-pulse rounded-sm bg-gray-100" />
      <div className="h-11 w-full animate-pulse rounded-sm bg-gray-100" />
      <div className="h-96 animate-pulse rounded-md bg-gray-100" />
    </div>
  );
}

async function ShellContent({ params, searchParams, tab, children }: ShellProps) {
  const [{ id }, sp, admin, supabase] = await Promise.all([params, searchParams, getCurrentAdmin(), createClient()]);
  const teacher = await loadTeacher(supabase, id);
  if (!teacher) notFound();

  const fromRaw = Array.isArray(sp.from) ? sp.from[0] : sp.from;
  const back = safeReturnPath(fromRaw, "/teachers");
  const keepFrom = fromRaw ? `?from=${encodeURIComponent(back)}` : "";
  const today = toIsoDate(seoulToday());
  const name = `${teacher.first_name} ${teacher.last_name}`;

  return (
    <div className="flex flex-col gap-5">
      <Link
        href={back}
        className="-ml-2 inline-flex h-9 items-center gap-1.5 self-start rounded-sm px-2 text-body text-gray-600 hover:bg-gray-100 hover:text-gray-900"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        Back
      </Link>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-h1 text-balance text-gray-900">{name}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-small text-gray-600">
            {teacher.status === "active" ? <Badge tone="success">Active</Badge> : <Badge>Left {formatDay(teacher.left_on)}</Badge>}
            <Badge tone="neutral">{EMPLOYMENT[teacher.employment_type]}</Badge>
            <span className="ml-1">
              Joined {formatDay(teacher.joined_on)} · {serviceLength(teacher.joined_on, teacher.left_on ?? today)}
            </span>
          </div>
        </div>
        <ButtonLink href={`/teachers/${teacher.id}/edit${keepFrom}`} variant="secondary">
          <Pencil aria-hidden="true" className="size-4" />
          Edit details
        </ButtonLink>
      </div>

      <nav aria-label="Teacher profile" className="-mx-4 no-scrollbar overflow-x-auto overflow-y-hidden border-b border-gray-200 px-4 lg:mx-0 lg:px-0">
        <ul className="flex min-w-max gap-1">
          {TABS.map((t) => {
            const active = t.key === tab;
            return (
              <li key={t.key}>
                <Link
                  href={`/teachers/${teacher.id}${t.path}${keepFrom}`}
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

      {children({ teacher, isSuperAdmin: admin.isSuperAdmin, today, keepFrom })}
    </div>
  );
}
