import { Cake, FileUp, UserPlus, Users } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { BillStatusBadge } from "@/components/billing/badges";
import { SectionHeader } from "@/components/shell/section-header";
import { StatusControl } from "@/components/students/status-control";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { type Column, DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { ExportButton } from "@/components/ui/export-button";
import { FilterBar } from "@/components/ui/filter-bar";
import { Pager } from "@/components/ui/pager";
import { birthdayToday } from "@/lib/age";
import { loadCourses } from "@/lib/courses";
import { REFERRALS } from "@/lib/enrollment";
import { formatDate, formatWon } from "@/lib/format";
import { readPage, type SearchParams, withParams } from "@/lib/pagination";
import { formatPhone } from "@/lib/phone";
import { applyStudentFilters, readStudentFilters, STATUSES, studentNo, type StudentView } from "@/lib/students";
import { createClient } from "@/lib/supabase/server";
import { loadTeacherOptions, studentIdsForTeacher } from "@/lib/teachers";

const VIEW_META: Record<StudentView, { title: string; subtitle: string; path: string; empty: string }> = {
  all: {
    title: "All Students",
    subtitle: "Every student who is not archived.",
    path: "/students",
    empty: "No students yet. New applications from the website form appear here.",
  },
  new: {
    title: "New Applications",
    subtitle: "Pending or awaiting review, or with a course that has not started yet.",
    path: "/students/new-applications",
    empty: "No new applications. Everyone has been handled.",
  },
  archived: {
    title: "Archived",
    subtitle: "Archived students are hidden from the other lists and exports. Restore them from their profile.",
    path: "/students/archived",
    empty: "No archived students.",
  },
};

export function StudentListPage({ view, searchParams }: { view: StudentView; searchParams: Promise<SearchParams> }) {
  const meta = VIEW_META[view];
  return (
    <div className="flex flex-col gap-5">
      <SectionHeader
        sectionSlug="students"
        title={meta.title}
        subtitle={meta.subtitle}
        actions={
          <>
            <ButtonLink href="/students/import" variant="secondary">
              <FileUp aria-hidden="true" className="size-4" />
              Import
            </ButtonLink>
            <ButtonLink href="/students/add" variant="primary">
              <UserPlus aria-hidden="true" className="size-4" />
              Add student
            </ButtonLink>
          </>
        }
      />
      <Suspense fallback={<ListSkeleton />}>
        <StudentListContent view={view} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function ListSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading students">
      <div className="h-10 w-full max-w-2xl animate-pulse rounded-sm bg-gray-100" />
      <div className="h-96 animate-pulse rounded-md bg-gray-100" />
    </div>
  );
}

type Row = {
  id: string;
  student_no: number;
  full_name: string;
  guardian_name: string | null;
  email: string;
  phone: string;
  date_of_birth: string | null;
  status: (typeof STATUSES)[number]["value"];
  review_reason: string | null;
  existing_student: boolean;
  archived_at: string | null;
  courses_label: string | null;
  classes_per_week: number;
  monthly_fee: number;
  needs_course: boolean;
  has_unstarted: boolean;
  referral: keyof typeof REFERRALS | null;
  referral_other: string | null;
  registered_at: string;
};

async function StudentListContent({ view, searchParams }: { view: StudentView; searchParams: Promise<SearchParams> }) {
  const [params, supabase] = await Promise.all([searchParams, createClient()]);
  const meta = VIEW_META[view];
  const filters = readStudentFilters(params);
  const page = readPage(params);

  const teacherStudents = await studentIdsForTeacher(supabase, filters.teacher);
  const [courses, teachers, result] = await Promise.all([
    loadCourses(supabase, { includeInactive: true }),
    loadTeacherOptions(supabase, { includeInactive: true }),
    applyStudentFilters(
      supabase
        .from("student_list")
        .select(
          "id, student_no, full_name, guardian_name, email, phone, date_of_birth, status, review_reason, existing_student, archived_at, courses_label, classes_per_week, monthly_fee, needs_course, has_unstarted, referral, referral_other, registered_at",
          { count: "exact" },
        ),
      view,
      filters,
      teacherStudents,
    )
      .order("registered_at", { ascending: false })
      .range(page.from, page.to),
  ]);
  const rows = (result.data ?? []) as Row[];
  const total = result.count ?? 0;

  // This month's payment status for the students on this page (spec 8.9).
  const { data: billingData } = rows.length
    ? await supabase
        .from("student_billing")
        .select("id, bill_status, balance_this_month, owed_earlier, stopped")
        .in(
          "id",
          rows.map((r) => r.id),
        )
    : { data: [] };
  const billing = new Map((billingData ?? []).map((b) => [b.id as string, b]));
  const paymentCell = (r: Row) => {
    const b = billing.get(r.id);
    if (!b) return <span className="text-small text-gray-400">—</span>;
    return (
      <span className="flex flex-col items-start gap-0.5">
        {b.stopped ? (
          <BillStatusBadge status="stopped" />
        ) : b.bill_status ? (
          <BillStatusBadge status={b.bill_status} />
        ) : (
          <span className="text-small text-gray-500">Not billed</span>
        )}
        {(b.owed_earlier ?? 0) > 0 ? (
          <span className="text-small whitespace-nowrap text-danger-text tabular">+{formatWon(b.owed_earlier ?? 0)} earlier</span>
        ) : null}
      </span>
    );
  };

  // The exact list URL, so a profile's "← Back" returns here.
  const here = `${meta.path}${withParams(params, {}).replace(/^\?$/, "")}`;
  const profileHref = (id: string) => `/students/${id}?from=${encodeURIComponent(here)}`;
  const exportParams = withParams(params, { page: null, size: null, view: view === "all" ? null : view });
  const exportHref = `/students/export${exportParams === "?" ? "" : exportParams}`;

  const trackOptions = courses.flatMap((c) => c.tracks.map((t) => ({ value: t.id, label: `${c.name} · ${t.name}` })));
  const filtered = Boolean(filters.q || filters.status || filters.course || filters.track || filters.existing || filters.teacher);

  const chips = (r: Row) => (
    <span className="flex flex-wrap gap-1">
      {r.existing_student ? <Badge tone="primary">Existing</Badge> : null}
      {r.status === "pending_review" ? <Badge tone="warning">Review needed</Badge> : null}
      {r.needs_course ? <Badge tone="danger">Needs course</Badge> : null}
      {r.archived_at ? <Badge>Archived</Badge> : null}
      {r.date_of_birth && birthdayToday(r.date_of_birth) ? (
        <Badge tone="accent" icon={<Cake aria-hidden="true" className="size-3" />}>
          Birthday
        </Badge>
      ) : null}
    </span>
  );

  const nameCell = (r: Row) => (
    <span className="flex min-w-40 flex-col gap-1">
      <span className="flex items-baseline gap-1.5">
        <Link href={profileHref(r.id)} className="font-medium text-gray-900 underline-offset-2 hover:text-primary-700 hover:underline">
          {r.full_name}
        </Link>
        <span className="text-small text-gray-500 tabular">{studentNo(r.student_no)}</span>
      </span>
      {chips(r)}
    </span>
  );

  const columns: Column<Row>[] = [
    { key: "student", header: "Student", cell: nameCell },
    {
      key: "contact",
      header: "Guardian & contact",
      cell: (r) => (
        <span className="flex flex-col whitespace-nowrap">
          {r.guardian_name ? <span className="text-gray-900">{r.guardian_name}</span> : null}
          <a href={`mailto:${r.email}`} className="text-small hover:text-primary-700 hover:underline">
            {r.email}
          </a>
          <span className="text-small text-gray-500 tabular">{formatPhone(r.phone)}</span>
        </span>
      ),
    },
    {
      key: "courses",
      header: "Courses",
      cell: (r) =>
        r.courses_label ? (
          <span className="flex flex-col">
            {r.courses_label.split(", ").map((c) => (
              <span key={c} className="whitespace-nowrap">
                {c}
              </span>
            ))}
            {r.has_unstarted ? <span className="text-small text-gray-500">Not started yet</span> : null}
          </span>
        ) : (
          <span className="text-gray-400">No open course</span>
        ),
    },
    { key: "classes", header: "Classes/wk", align: "right", cell: (r) => r.classes_per_week || "—" },
    {
      key: "fee",
      header: "Monthly fee",
      align: "right",
      cell: (r) => <span className="whitespace-nowrap">{r.courses_label ? formatWon(r.monthly_fee) : "—"}</span>,
    },
    { key: "payment", header: "Payment this month", cell: paymentCell },
    {
      key: "referral",
      header: "Referral",
      cell: (r) => (
        <span className="text-small text-gray-600">
          {r.referral ? (r.referral === "other" && r.referral_other ? r.referral_other : REFERRALS[r.referral]) : "—"}
        </span>
      ),
    },
    {
      key: "registered",
      header: "Registered",
      cell: (r) => <span className="whitespace-nowrap text-small text-gray-600 tabular">{formatDate(r.registered_at)}</span>,
    },
    {
      key: "status",
      header: "Status",
      cell: (r) => <StatusControl studentId={r.id} studentName={r.full_name} status={r.status} compact />,
    },
  ];

  const pager = <Pager state={page} total={total} params={params} />;
  const empty = (
    <EmptyState
      icon={Users}
      title={filtered ? "No students match these filters." : meta.empty}
      action={
        filtered ? (
          <ButtonLink href={meta.path} variant="secondary" size="sm">
            Clear filters
          </ButtonLink>
        ) : undefined
      }
    />
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <FilterBar
          searchLabel="Search students"
          searchPlaceholder="Name, email, phone or ID"
          searchValue={filters.q}
          keep={{ size: params.size as string | undefined }}
          selects={[
            {
              name: "status",
              label: "Status",
              allLabel: "All statuses",
              value: filters.status,
              options: STATUSES.map((s) => ({ value: s.value, label: s.label })),
            },
            {
              name: "course",
              label: "Course",
              allLabel: "All courses",
              value: filters.course,
              options: courses.map((c) => ({ value: c.id, label: c.name })),
            },
            {
              name: "track",
              label: "Track",
              allLabel: "All tracks",
              value: filters.track,
              options: trackOptions,
            },
            {
              name: "teacher",
              label: "Teacher",
              allLabel: "All teachers",
              value: filters.teacher,
              options: teachers.map((t) => ({ value: t.id, label: t.active ? t.name : `${t.name} (inactive)` })),
            },
            {
              name: "existing",
              label: "New or existing",
              allLabel: "New & existing",
              value: filters.existing,
              options: [
                { value: "no", label: "New students" },
                { value: "yes", label: "Existing students" },
              ],
            },
          ]}
        />
        <ExportButton href={exportHref} />
      </div>

      {/* Desktop and tablet: the full table. */}
      <div className="hidden md:block">
        <DataTable caption={meta.title} columns={columns} rows={rows} rowKey={(r) => r.id} empty={empty} footer={pager} />
      </div>

      {/* Phone: one card per student. */}
      <div className="overflow-hidden rounded-md border border-gray-200 bg-white shadow-sm md:hidden">
        {rows.length === 0 ? (
          empty
        ) : (
          <ul className="divide-y divide-gray-200">
            {rows.map((r) => (
              <li key={r.id} className="flex flex-col gap-2.5 px-4 py-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-col gap-1">
                    <Link href={profileHref(r.id)} className="font-medium text-gray-900 hover:text-primary-700">
                      {r.full_name}
                      <span className="ml-1.5 text-small font-normal text-gray-500 tabular">{studentNo(r.student_no)}</span>
                    </Link>
                    {chips(r)}
                  </div>
                  <span className="shrink-0 text-right text-body text-gray-900 tabular">
                    {r.courses_label ? formatWon(r.monthly_fee) : "—"}
                  </span>
                </div>
                {billing.has(r.id) ? <div>{paymentCell(r)}</div> : null}
                <p className="text-small text-gray-600">
                  {r.courses_label ?? "No open course"}
                  {r.classes_per_week ? ` · ${r.classes_per_week}/wk` : ""}
                </p>
                <p className="flex flex-col text-small text-gray-600">
                  {r.guardian_name ? <span>Guardian: {r.guardian_name}</span> : null}
                  <span className="truncate">{r.email}</span>
                  <span className="tabular">{formatPhone(r.phone)}</span>
                </p>
                <StatusControl studentId={r.id} studentName={r.full_name} status={r.status} />
              </li>
            ))}
          </ul>
        )}
        <div className="border-t border-gray-200">{pager}</div>
      </div>
    </div>
  );
}
