import { GraduationCap, Presentation, UserPlus, Users, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SectionHeader } from "@/components/shell/section-header";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { type Column, DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { ExportButton } from "@/components/ui/export-button";
import { FilterBar } from "@/components/ui/filter-bar";
import { KpiCard, KpiGrid } from "@/components/ui/kpi-card";
import { Pager } from "@/components/ui/pager";
import { toIsoDate, seoulToday } from "@/lib/age";
import { getCurrentAdmin } from "@/lib/auth";
import { loadCourses } from "@/lib/courses";
import { formatWon } from "@/lib/format";
import { readPage, type SearchParams, withParams } from "@/lib/pagination";
import { formatPhone } from "@/lib/phone";
import { createClient } from "@/lib/supabase/server";
import { EMPLOYMENT, formatDay, serviceLength } from "@/lib/teaching";
import { loadTeachers, readTeacherFilters, type TeacherRow } from "@/lib/teachers";

export const metadata: Metadata = { title: "All Teachers · Teachers" };

export default function TeachersPage({ searchParams }: PageProps<"/teachers">) {
  return (
    <div className="flex flex-col gap-5">
      <SectionHeader
        sectionSlug="teachers"
        title="All Teachers"
        subtitle="Teacher records kept by the office. Teachers do not sign in."
        actions={
          <ButtonLink href="/teachers/add" variant="primary">
            <UserPlus aria-hidden="true" className="size-4" />
            Add teacher
          </ButtonLink>
        }
      />
      <Suspense fallback={<div className="h-[560px] animate-pulse rounded-md bg-gray-100" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Content({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [params, admin, supabase] = await Promise.all([searchParams, getCurrentAdmin(), createClient()]);
  const filters = readTeacherFilters(params);
  const page = readPage(params);
  const filtered = Boolean(filters.q || filters.course || filters.status);
  const [all, everyone, courses] = await Promise.all([
    loadTeachers(supabase, filters),
    filtered ? loadTeachers(supabase) : null,
    loadCourses(supabase),
  ]);
  const totals = everyone ?? all;
  const active = totals.filter((t) => t.status === "active");
  const rows = all.slice(page.from, page.to + 1);
  const today = toIsoDate(seoulToday());
  const here = `/teachers${withParams(params, {}).replace(/^\?$/, "")}`;
  const from = `from=${encodeURIComponent(here)}`;
  const exportQuery = new URLSearchParams(
    Object.entries({ q: filters.q, course: filters.course, status: filters.status }).filter(([, v]) => v),
  ).toString();

  const columns: Column<TeacherRow>[] = [
    {
      key: "teacher",
      header: "Teacher",
      cell: (t) => (
        <span className="flex min-w-44 flex-col">
          <Link href={`/teachers/${t.id}?${from}`} className="font-medium text-gray-900 hover:text-primary-700 hover:underline">
            {t.full_name}
          </Link>
          <span className="text-small text-gray-500">
            {[t.phone ? formatPhone(t.phone) : null, t.email].filter(Boolean).join(" · ") || "No contact saved"}
          </span>
        </span>
      ),
    },
    {
      key: "courses",
      header: "Courses",
      cell: (t) => <span className="block max-w-64 text-small text-gray-700">{t.courses_label ?? "—"}</span>,
    },
    {
      key: "joined",
      header: "Joined",
      cell: (t) => (
        <span className="flex flex-col whitespace-nowrap">
          <span className="tabular">{formatDay(t.joined_on)}</span>
          <span className="text-small text-gray-500">{serviceLength(t.joined_on, t.left_on ?? today)}</span>
        </span>
      ),
    },
    {
      key: "type",
      header: "Status",
      cell: (t) => (
        <span className="flex flex-col items-start gap-1">
          {t.status === "active" ? <Badge tone="success">Active</Badge> : <Badge>Left {formatDay(t.left_on)}</Badge>}
          <span className="text-small text-gray-500">{EMPLOYMENT[t.employment_type]}</span>
        </span>
      ),
    },
    { key: "classes", header: "Classes", align: "right", cell: (t) => t.class_count },
    { key: "students", header: "Students", align: "right", cell: (t) => t.student_count },
    ...(admin.isSuperAdmin
      ? [
          {
            key: "salary",
            header: "Monthly salary",
            align: "right" as const,
            cell: (t: TeacherRow) =>
              t.salary === null ? <span className="text-gray-500">Not set</span> : <span className="tabular">{formatWon(t.salary)}</span>,
          },
        ]
      : []),
  ];

  return (
    <div className="flex flex-col gap-4">
      <KpiGrid className={admin.isSuperAdmin ? undefined : "xl:grid-cols-3"}>
        <KpiCard icon={GraduationCap} label="Active teachers" value={active.length} detail={`${totals.length - active.length} inactive`} />
        <KpiCard icon={Presentation} label="Classes taught" value={active.reduce((s, t) => s + t.class_count, 0)} />
        <KpiCard icon={Users} label="Students in classes" value={active.reduce((s, t) => s + t.student_count, 0)} detail="Counted once per teacher" />
        {admin.isSuperAdmin ? (
          <KpiCard
            icon={Wallet}
            label="Monthly salaries"
            value={formatWon(active.reduce((s, t) => s + (t.salary ?? 0), 0))}
            detail={`${active.filter((t) => t.salary === null).length} active without a salary`}
          />
        ) : null}
      </KpiGrid>
      <div className="flex flex-col gap-2 lg:flex-row lg:items-start lg:justify-between">
        <FilterBar
          searchLabel="Search teachers"
          searchPlaceholder="Name, email or phone"
          searchValue={filters.q}
          keep={{ size: params.size as string | undefined }}
          selects={[
            {
              name: "course",
              label: "Course",
              allLabel: "All courses",
              value: filters.course,
              options: courses.map((c) => ({ value: c.id, label: c.name })),
            },
            {
              name: "status",
              label: "Status",
              allLabel: "Active and inactive",
              value: filters.status,
              options: [
                { value: "active", label: "Active" },
                { value: "inactive", label: "Inactive" },
              ],
            },
          ]}
        />
        <ExportButton href={`/teachers/export${exportQuery ? `?${exportQuery}` : ""}`} />
      </div>
      <DataTable
        caption="Teachers"
        columns={columns}
        rows={rows}
        rowKey={(t) => t.id}
        footer={<Pager state={page} total={all.length} params={params} />}
        empty={
          <EmptyState
            icon={GraduationCap}
            title={filtered ? "No teachers match these filters." : "No teachers yet. Add the first teacher to start building classes."}
            action={
              filtered ? (
                <ButtonLink href="/teachers" variant="secondary" size="sm">
                  Clear filters
                </ButtonLink>
              ) : (
                <ButtonLink href="/teachers/add" variant="primary" size="sm">
                  Add teacher
                </ButtonLink>
              )
            }
          />
        }
      />
    </div>
  );
}
