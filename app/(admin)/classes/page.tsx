import { CircleAlert, DoorOpen, Plus, Presentation, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SectionHeader } from "@/components/shell/section-header";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { type Column, DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterBar } from "@/components/ui/filter-bar";
import { KpiCard, KpiGrid } from "@/components/ui/kpi-card";
import { Pager } from "@/components/ui/pager";
import { type ClassRow, loadClasses, readClassFilters } from "@/lib/classes";
import { loadCourses } from "@/lib/courses";
import { readPage, type SearchParams, withParams } from "@/lib/pagination";
import { createClient } from "@/lib/supabase/server";
import { slotsLabel } from "@/lib/teaching";
import { loadTeacherOptions } from "@/lib/teachers";

export const metadata: Metadata = { title: "Classes" };

export default function ClassesPage({ searchParams }: PageProps<"/classes">) {
  return (
    <div className="flex flex-col gap-5">
      <SectionHeader
        sectionSlug="classes"
        title="Classes"
        subtitle="Teaching groups: course and track, teacher, room and weekly times."
        actions={
          <ButtonLink href="/classes/new" variant="primary">
            <Plus aria-hidden="true" className="size-4" />
            New class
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
  const [params, supabase] = await Promise.all([searchParams, createClient()]);
  const filters = readClassFilters(params);
  const page = readPage(params);
  const filtered = Boolean(filters.q || filters.course || filters.teacher || filters.status);
  const [all, everything, courses, teachers] = await Promise.all([
    loadClasses(supabase, filters),
    filtered ? loadClasses(supabase) : null,
    loadCourses(supabase),
    loadTeacherOptions(supabase, { includeInactive: true }),
  ]);
  const totals = (everything ?? all).filter((c) => c.status === "active");
  const rows = all.slice(page.from, page.to + 1);
  const here = `/classes${withParams(params, {}).replace(/^\?$/, "")}`;
  const from = `from=${encodeURIComponent(here)}`;
  const full = totals.filter((c) => c.capacity !== null && c.members >= c.capacity).length;

  const columns: Column<ClassRow>[] = [
    {
      key: "class",
      header: "Class",
      cell: (c) => (
        <span className="flex min-w-48 flex-col">
          <Link href={`/classes/${c.id}?${from}`} className="font-medium text-gray-900 hover:text-primary-700 hover:underline">
            {c.name}
          </Link>
          <span className="text-small text-gray-500">
            {c.course_name}
            {c.track_name ? ` – ${c.track_name}` : ""}
          </span>
        </span>
      ),
    },
    {
      key: "teacher",
      header: "Teacher",
      cell: (c) =>
        c.teacher_id ? (
          <Link href={`/teachers/${c.teacher_id}?${from}`} className="hover:text-primary-700 hover:underline">
            {c.teacher_name}
          </Link>
        ) : (
          <span className="text-gray-500">Not set</span>
        ),
    },
    { key: "room", header: "Room", cell: (c) => c.room_name ?? <span className="text-gray-500">Not set</span> },
    { key: "times", header: "Weekly times", cell: (c) => <span className="block max-w-64 text-small text-gray-700">{slotsLabel(c.slots)}</span> },
    {
      key: "students",
      header: "Students",
      align: "right",
      cell: (c) => (
        <span className={c.capacity !== null && c.members >= c.capacity ? "font-medium text-warning-text tabular" : "tabular"}>
          {c.members}
          {c.capacity ? ` / ${c.capacity}` : ""}
        </span>
      ),
    },
    { key: "status", header: "Status", cell: (c) => (c.status === "active" ? <Badge tone="success">Active</Badge> : <Badge>Closed</Badge>) },
  ];

  return (
    <div className="flex flex-col gap-4">
      <KpiGrid className="xl:grid-cols-4">
        <KpiCard icon={Presentation} label="Active classes" value={totals.length} />
        <KpiCard icon={Users} label="Places taken" value={totals.reduce((s, c) => s + c.members, 0)} detail="A student in two classes counts twice" />
        <KpiCard icon={CircleAlert} label="Full classes" value={full} tone={full > 0 ? "alert" : "default"} />
        <KpiCard icon={DoorOpen} label="Without a teacher" value={totals.filter((c) => !c.teacher_id).length} />
      </KpiGrid>
      <FilterBar
        searchLabel="Search classes"
        searchPlaceholder="Class, course, teacher or room"
        searchValue={filters.q}
        keep={{ size: params.size as string | undefined }}
        selects={[
          { name: "course", label: "Course", allLabel: "All courses", value: filters.course, options: courses.map((c) => ({ value: c.id, label: c.name })) },
          { name: "teacher", label: "Teacher", allLabel: "All teachers", value: filters.teacher, options: teachers.map((t) => ({ value: t.id, label: t.active ? t.name : `${t.name} (inactive)` })) },
          {
            name: "status",
            label: "Status",
            allLabel: "Active and closed",
            value: filters.status,
            options: [
              { value: "active", label: "Active" },
              { value: "closed", label: "Closed" },
            ],
          },
        ]}
      />
      <DataTable
        caption="Classes"
        columns={columns}
        rows={rows}
        rowKey={(c) => c.id}
        footer={<Pager state={page} total={all.length} params={params} />}
        empty={
          <EmptyState
            icon={Presentation}
            title={filtered ? "No classes match these filters." : "No classes yet. Add rooms and teachers, then create the first class."}
            action={
              filtered ? (
                <ButtonLink href="/classes" variant="secondary" size="sm">
                  Clear filters
                </ButtonLink>
              ) : (
                <ButtonLink href="/classes/new" variant="primary" size="sm">
                  New class
                </ButtonLink>
              )
            }
          />
        }
      />
    </div>
  );
}
