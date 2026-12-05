import { BellRing } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SectionHeader } from "@/components/shell/section-header";
import { Badge } from "@/components/ui/badge";
import { type Column, DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { absenceThreshold, loadStreaks, type StreakRow } from "@/lib/attendance";
import { formatPhone } from "@/lib/phone";
import { studentNo } from "@/lib/students";
import { createClient } from "@/lib/supabase/server";
import { formatDay } from "@/lib/teaching";

export const metadata: Metadata = { title: "Alerts · Attendance" };

export default function AlertsPage() {
  return (
    <div className="flex flex-col gap-5">
      <SectionHeader sectionSlug="attendance" title="Alerts" subtitle="Students absent several classes in a row, so the office can call the family." />
      <Suspense fallback={<div className="h-[420px] animate-pulse rounded-md bg-gray-100" />}>
        <Content />
      </Suspense>
    </div>
  );
}

async function Content() {
  const supabase = await createClient();
  const threshold = await absenceThreshold(supabase);
  const rows = await loadStreaks(supabase, threshold);
  const from = `from=${encodeURIComponent("/attendance/alerts")}`;

  const columns: Column<StreakRow>[] = [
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
        <Link href={`/classes/${r.class_id}?${from}`} className="hover:text-primary-700 hover:underline">
          {r.class_name}
        </Link>
      ),
    },
    {
      key: "count",
      header: "Absent in a row",
      align: "right",
      cell: (r) => <Badge tone="danger">{r.absences_in_a_row}</Badge>,
    },
    {
      key: "since",
      header: "Absent since",
      cell: (r) => (
        <span className="flex flex-col whitespace-nowrap">
          <span className="tabular">{formatDay(r.since)}</span>
          <span className="text-small text-gray-500">last {formatDay(r.last_absent)}</span>
        </span>
      ),
    },
    {
      key: "contact",
      header: "Contact",
      cell: (r) => (
        <span className="flex flex-col">
          <a href={`tel:${r.phone}`} className="tabular hover:underline">
            {formatPhone(r.phone)}
          </a>
          {r.guardian_name ? <span className="text-small text-gray-500">{r.guardian_name}</span> : null}
        </span>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-3">
      <p className="text-body text-gray-700">
        Showing students absent <span className="font-medium text-gray-900">{threshold} or more</span> classes in a row in a class they are still in. Excused days
        neither count nor break the run; Present or Late ends it. The number is set in Settings.
      </p>
      <DataTable
        caption={`Students absent ${threshold} or more classes in a row`}
        columns={columns}
        rows={rows}
        rowKey={(r) => `${r.class_id}:${r.student_id}`}
        empty={<EmptyState icon={BellRing} title={`No student has been absent ${threshold} classes in a row.`} />}
      />
    </div>
  );
}
