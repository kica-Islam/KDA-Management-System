import { ArrowLeft, CalendarRange, Printer, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PrintButton } from "@/components/billing/receipt-toolbar";
import { Logo } from "@/components/brand/logo";
import { WeekTimetable } from "@/components/classes/week-timetable";
import { SectionHeader } from "@/components/shell/section-header";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ExportButton } from "@/components/ui/export-button";
import { FilterBar } from "@/components/ui/filter-bar";
import { loadRooms, loadRoutine, readRoutineFilters, routineFlags, type RoutineSlot } from "@/lib/classes";
import { loadCourses } from "@/lib/courses";
import { formatDateTime } from "@/lib/format";
import type { SearchParams } from "@/lib/pagination";
import { createClient } from "@/lib/supabase/server";
import { dayLong } from "@/lib/teaching";
import { loadTeacherOptions } from "@/lib/teachers";

export const metadata: Metadata = { title: "Routine · Classes" };

export default function RoutinePage({ searchParams }: PageProps<"/classes/routine">) {
  return (
    <Suspense fallback={<div className="h-[560px] animate-pulse rounded-md bg-gray-100" />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

function toItems(slots: RoutineSlot[], linkFrom?: string) {
  return slots.map((s) => ({
    key: s.id,
    day: s.day,
    starts_at: s.starts_at,
    ends_at: s.ends_at,
    title: s.class_name,
    href: linkFrom ? `/classes/${s.class_id}?from=${encodeURIComponent(linkFrom)}` : undefined,
    lines: [[s.teacher_name ?? "No teacher", s.room_name ?? "No room"].join(" · "), `${s.course_name}${s.track_name ? ` – ${s.track_name}` : ""}`],
    flags: routineFlags(s),
  }));
}

async function Content({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [params, supabase] = await Promise.all([searchParams, createClient()]);
  const filters = readRoutineFilters(params);
  const [slots, teachers, rooms, courses] = await Promise.all([
    loadRoutine(supabase, filters),
    loadTeacherOptions(supabase, { includeInactive: true }),
    loadRooms(supabase),
    loadCourses(supabase),
  ]);
  const query = new URLSearchParams(Object.entries(filters).filter(([, v]) => v)).toString();
  const here = `/classes/routine${query ? `?${query}` : ""}`;
  const print = (Array.isArray(params.view) ? params.view[0] : params.view) === "print";
  const clashes = slots.filter((s) => s.teacher_clash || s.room_clash);
  const scope = [
    filters.teacher ? `Teacher: ${teachers.find((t) => t.id === filters.teacher)?.name ?? ""}` : null,
    filters.room ? `Room: ${rooms.find((r) => r.id === filters.room)?.name ?? ""}` : null,
    filters.course ? `Course: ${courses.find((c) => c.id === filters.course)?.name ?? ""}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  if (print) {
    return (
      <div className="flex flex-col gap-4">
        <style>{"@page { size: A4 landscape; margin: 10mm; }"}</style>
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <Link href={here} className="-ml-2 inline-flex h-9 items-center gap-1.5 rounded-sm px-2 text-body text-gray-600 hover:bg-gray-100 hover:text-gray-900">
            <ArrowLeft aria-hidden="true" className="size-4" />
            Back to the routine
          </Link>
          <PrintButton />
        </div>
        <header className="flex items-start gap-3 border-b border-gray-200 pb-3">
          <Logo size={48} preload />
          <div className="min-w-0">
            <p className="text-small text-gray-500">Darul-Arqam Islamic School &amp; Culture Center</p>
            <h1 className="text-h1 text-gray-900">Weekly routine</h1>
            <p className="text-small text-gray-600">
              {scope || "All classes"} · printed {formatDateTime(new Date())}
            </p>
          </div>
        </header>
        {slots.length ? <WeekTimetable items={toItems(slots)} caption="Weekly routine" /> : <p className="text-body text-gray-600">No classes to show.</p>}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <SectionHeader
        sectionSlug="classes"
        title="Routine"
        subtitle="The weekly timetable of active classes. A teacher or room booked twice at the same time is flagged."
        actions={
          <>
            <ButtonLink href={`/classes/routine?${new URLSearchParams({ ...Object.fromEntries(new URLSearchParams(query)), view: "print" }).toString()}`}>
              <Printer aria-hidden="true" className="size-4" />
              Printable view
            </ButtonLink>
            <ExportButton href={`/classes/routine/export${query ? `?${query}` : ""}`} />
          </>
        }
      />
      <FilterBar
        showSearch={false}
        searchLabel="Filter the routine"
        searchPlaceholder=""
        searchValue=""
        selects={[
          { name: "teacher", label: "Teacher", allLabel: "All teachers", value: filters.teacher, options: teachers.map((t) => ({ value: t.id, label: t.active ? t.name : `${t.name} (inactive)` })) },
          { name: "room", label: "Room", allLabel: "All rooms", value: filters.room, options: rooms.map((r) => ({ value: r.id, label: r.name })) },
          { name: "course", label: "Course", allLabel: "All courses", value: filters.course, options: courses.map((c) => ({ value: c.id, label: c.name })) },
        ]}
      />
      {clashes.length ? (
        <div role="status" className="flex items-start gap-2 rounded-md border border-danger-text/30 bg-danger-bg px-3 py-2.5 text-body text-danger-text">
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <div>
            <p className="font-medium">
              {clashes.length} {clashes.length === 1 ? "time slot clashes" : "time slots clash"} with another class.
            </p>
            <ul className="mt-1 text-small">
              {clashes.map((s) => (
                <li key={s.id}>
                  {s.class_name}: {dayLong(s.day)} {s.starts_at}–{s.ends_at} ({routineFlags(s).join(", ").toLowerCase()})
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}
      {slots.length ? (
        <WeekTimetable items={toItems(slots, here)} caption={`Weekly routine${scope ? `, ${scope}` : ""}`} />
      ) : (
        <Card>
          <EmptyState
            icon={CalendarRange}
            title={scope ? "No classes match these filters." : "No class times yet. Add weekly times to a class to see it here."}
            action={
              scope ? (
                <ButtonLink href="/classes/routine" variant="secondary" size="sm">
                  Clear filters
                </ButtonLink>
              ) : (
                <ButtonLink href="/classes" variant="secondary" size="sm">
                  Go to classes
                </ButtonLink>
              )
            }
          />
        </Card>
      )}
    </div>
  );
}
