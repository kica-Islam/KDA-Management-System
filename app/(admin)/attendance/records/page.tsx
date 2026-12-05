import { ClipboardList, Percent } from "lucide-react";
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
import { countMarks, loadRecords, readRecordFilters, recentMonths, type RecordRow } from "@/lib/attendance";
import { loadClasses } from "@/lib/classes";
import { formatMonthLong } from "@/lib/format";
import { readPage, type SearchParams, withParams } from "@/lib/pagination";
import { studentNo } from "@/lib/students";
import { createClient } from "@/lib/supabase/server";
import { attendanceRate, formatDay, markMeta, MARKS } from "@/lib/teaching";

export const metadata: Metadata = { title: "Attendance Records · Attendance" };

export default function RecordsPage({ searchParams }: PageProps<"/attendance/records">) {
  return (
    <div className="flex flex-col gap-5">
      <SectionHeader sectionSlug="attendance" title="Attendance Records" subtitle="Every mark, by class, student and month. Open a day to correct it." />
      <Suspense fallback={<div className="h-[560px] animate-pulse rounded-md bg-gray-100" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Content({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [params, supabase] = await Promise.all([searchParams, createClient()]);
  const filters = readRecordFilters(params);
  const page = readPage(params);
  const [records, classes] = await Promise.all([loadRecords(supabase, filters), loadClasses(supabase)]);
  const counts = countMarks(records);
  const rate = attendanceRate(counts);
  const rows = records.slice(page.from, page.to + 1);
  const filtered = Boolean(filters.class || filters.q || filters.month || filters.mark);
  const here = `/attendance/records${withParams(params, {}).replace(/^\?$/, "")}`;
  const from = `from=${encodeURIComponent(here)}`;
  const exportQuery = new URLSearchParams(Object.entries(filters).filter(([, v]) => v)).toString();

  const columns: Column<RecordRow>[] = [
    { key: "date", header: "Date", cell: (r) => <span className="whitespace-nowrap tabular">{formatDay(r.session_date)}</span> },
    {
      key: "student",
      header: "Student",
      cell: (r) => (
        <span className="flex flex-col">
          <Link href={`/students/${r.student_id}/attendance?${from}`} className="font-medium text-gray-900 hover:text-primary-700 hover:underline">
            {r.student_name}
          </Link>
          <span className="text-small text-gray-500 tabular">{studentNo(r.student_no)}</span>
        </span>
      ),
    },
    {
      key: "class",
      header: "Class",
      cell: (r) => (
        <span className="flex flex-col">
          <Link href={`/classes/${r.class_id}?${from}`} className="hover:text-primary-700 hover:underline">
            {r.class_name}
          </Link>
          <span className="text-small text-gray-500">{r.course_name}</span>
        </span>
      ),
    },
    {
      key: "mark",
      header: "Mark",
      cell: (r) => {
        const m = markMeta(r.mark);
        return <Badge tone={m.tone}>{m.label}</Badge>;
      },
    },
    { key: "note", header: "Note", cell: (r) => <span className="block max-w-64 text-small text-gray-700">{r.note ?? ""}</span> },
    {
      key: "open",
      header: <span className="sr-only">Correct</span>,
      align: "right",
      cell: (r) => (
        <Link
          href={`/attendance/take?class=${r.class_id}&date=${r.session_date}`}
          className="inline-flex h-9 items-center rounded-sm px-2 text-body text-primary-600 hover:bg-primary-50"
          aria-label={`Correct ${r.class_name} on ${formatDay(r.session_date)}`}
        >
          Correct
        </Link>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <KpiGrid className="xl:grid-cols-5">
        <KpiCard icon={Percent} label="Attendance rate" value={rate === null ? "—" : `${rate}%`} detail="(Present + Late) ÷ marks, without Excused" />
        {MARKS.map((m) => (
          <KpiCard key={m.value} icon={ClipboardList} label={m.label} value={counts[m.value]} compact />
        ))}
      </KpiGrid>
      <div className="flex flex-col gap-2 lg:flex-row lg:items-start lg:justify-between">
        <FilterBar
          searchLabel="Search students"
          searchPlaceholder="Student name or number"
          searchValue={filters.q}
          keep={{ size: params.size as string | undefined }}
          selects={[
            { name: "class", label: "Class", allLabel: "All classes", value: filters.class, options: classes.map((c) => ({ value: c.id, label: c.status === "active" ? c.name : `${c.name} (closed)` })) },
            { name: "month", label: "Month", allLabel: "All months", value: filters.month, options: recentMonths().map((m) => ({ value: m, label: formatMonthLong(`${m}-01`) })) },
            { name: "mark", label: "Mark", allLabel: "All marks", value: filters.mark, options: MARKS.map((m) => ({ value: m.value, label: m.label })) },
          ]}
        />
        <ExportButton href={`/attendance/records/export${exportQuery ? `?${exportQuery}` : ""}`} />
      </div>
      {records.length >= 5000 ? <p className="text-small text-warning-text">Showing the newest 5,000 marks. Filter by month or class to see older ones.</p> : null}
      <DataTable
        caption="Attendance records"
        columns={columns}
        rows={rows}
        rowKey={(r) => `${r.session_id}:${r.student_id}`}
        footer={<Pager state={page} total={records.length} params={params} />}
        empty={
          <EmptyState
            icon={ClipboardList}
            title={filtered ? "No marks match these filters." : "No attendance taken yet."}
            action={
              filtered ? (
                <ButtonLink href="/attendance/records" variant="secondary" size="sm">
                  Clear filters
                </ButtonLink>
              ) : (
                <ButtonLink href="/attendance" variant="primary" size="sm">
                  Take attendance
                </ButtonLink>
              )
            }
          />
        }
      />
    </div>
  );
}
