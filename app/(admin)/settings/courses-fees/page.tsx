import { History } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { SectionHeader } from "@/components/shell/section-header";
import { Badge } from "@/components/ui/badge";
import { type Column, DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { Pager } from "@/components/ui/pager";
import { ReadOnlyNote } from "@/components/ui/read-only-note";
import { getCurrentAdmin } from "@/lib/auth";
import { formatDateTime, formatMonthLong, formatWon, nextBillingMonth } from "@/lib/format";
import { readPage, type SearchParams } from "@/lib/pagination";
import { toAdmissionFee, toTransport } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";
import { ChangeFeeButton } from "./change-fee-button";

export const metadata: Metadata = { title: "Courses & Fees · Settings" };

type FeeType = "tuition" | "admission" | "transport";
type HistoryRow = {
  id: number;
  fee_type: FeeType;
  course_id: string | null;
  old_amount: number | null;
  new_amount: number;
  effective_month: string;
  reason: string;
  changed_at: string;
  courses: { name: string } | null;
  profiles: { full_name: string } | null;
};

export default function CoursesFeesPage({ searchParams }: PageProps<"/settings/courses-fees">) {
  return (
    <div className="flex flex-col gap-6">
      <SectionHeader
        sectionSlug="settings"
        title="Courses & Fees"
        subtitle="Monthly tuition per course, the admission fee and transport. A change applies from the next month."
      />
      <Suspense fallback={<div className="h-[480px] animate-pulse rounded-md bg-gray-100" />}>
        <CoursesFeesContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function CoursesFeesContent({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [admin, params, supabase] = await Promise.all([getCurrentAdmin(), searchParams, createClient()]);
  const canEdit = admin.isSuperAdmin;

  const [coursesRes, settingsRes, historyRes] = await Promise.all([
    supabase
      .from("courses")
      .select("id, code, name, monthly_fee, is_active, sort_order, tracks(id, name, min_classes_per_week, is_active, sort_order)")
      .order("sort_order")
      .order("sort_order", { referencedTable: "tracks" }),
    supabase.from("settings").select("key, value").in("key", ["admission_fee", "transport"]),
    supabase
      .from("course_fee_history")
      .select("id, fee_type, course_id, old_amount, new_amount, effective_month, reason, changed_at, courses(name), profiles(full_name)")
      .order("changed_at", { ascending: false })
      .order("id", { ascending: false }),
  ]);

  const courses = coursesRes.data ?? [];
  const history = (historyRes.data ?? []) as HistoryRow[];
  const settings = new Map((settingsRes.data ?? []).map((s) => [s.key, s.value]));
  const admission = toAdmissionFee(settings.get("admission_fee"));
  const transport = toTransport(settings.get("transport"));

  const nextMonth = nextBillingMonth();
  const effectiveLabel = formatMonthLong(nextMonth);
  const thisMonth = previousMonth(nextMonth);

  /** Fee in force this month and any change waiting for next month. */
  const feeStatus = (feeType: FeeType, courseId: string | null, latest: number) => {
    const rows = history.filter((h) => h.fee_type === feeType && h.course_id === courseId);
    const inForce = rows.find((h) => h.effective_month <= thisMonth);
    const current = inForce?.new_amount ?? latest;
    const upcoming = latest !== current ? latest : null;
    return { current, upcoming };
  };

  const page = readPage(params);
  const pageRows = history.slice(page.from, page.to + 1);

  const historyColumns: Column<HistoryRow>[] = [
    {
      key: "fee",
      header: "Fee",
      cell: (h) => (
        <span className="font-medium text-gray-900">
          {h.fee_type === "tuition" ? h.courses?.name ?? "Course" : h.fee_type === "admission" ? "Admission fee" : "Transport"}
        </span>
      ),
    },
    {
      key: "change",
      header: "Change",
      cell: (h) => (
        <span className="tabular whitespace-nowrap">
          {h.old_amount === null ? (
            formatWon(h.new_amount)
          ) : (
            <>
              <span className="text-gray-500">{formatWon(h.old_amount)}</span>
              <span aria-hidden="true" className="px-1.5 text-gray-500">→</span>
              <span className="sr-only"> to </span>
              <span className="font-medium text-gray-900">{formatWon(h.new_amount)}</span>
            </>
          )}
        </span>
      ),
    },
    { key: "from", header: "Applies from", cell: (h) => <span className="whitespace-nowrap">{formatMonthLong(h.effective_month)}</span> },
    { key: "reason", header: "Reason", cell: (h) => <span className="line-clamp-2 min-w-48">{h.reason}</span> },
    { key: "by", header: "Changed by", cell: (h) => <span className="whitespace-nowrap">{h.profiles?.full_name ?? "System"}</span> },
    {
      key: "when",
      header: "Changed on",
      cell: (h) => <span className="whitespace-nowrap text-gray-600 tabular">{formatDateTime(h.changed_at)}</span>,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      {canEdit ? null : <ReadOnlyNote>View only. A Super Admin can change fees.</ReadOnlyNote>}

      <section aria-labelledby="courses-heading" className="flex flex-col gap-3">
        <h2 id="courses-heading" className="text-h2 text-gray-900">
          Courses
        </h2>
        <div className="overflow-hidden rounded-md border border-gray-200 bg-white shadow-sm">
          <ul className="divide-y divide-gray-200">
            {courses.map((course) => {
              const { current, upcoming } = feeStatus("tuition", course.id, course.monthly_fee);
              return (
                <li key={course.id} className="flex flex-col gap-3 px-4 py-4 md:flex-row md:items-center md:gap-6 md:px-5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-h3 text-gray-900">{course.name}</h3>
                      <span className="text-caption text-gray-500">{course.code}</span>
                      {course.is_active ? null : <Badge tone="neutral">Inactive</Badge>}
                    </div>
                    <ul className="mt-2 flex flex-wrap gap-1.5" aria-label={`${course.name} tracks`}>
                      {course.tracks.map((track) => (
                        <li key={track.id}>
                          <Badge outlined>
                            {track.name}
                            {track.min_classes_per_week ? (
                              <span className="text-gray-500">· min {track.min_classes_per_week}/week</span>
                            ) : null}
                          </Badge>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="flex items-center justify-between gap-4 md:justify-end">
                    <FeeAmount label="per month" current={current} upcoming={upcoming} effectiveLabel={effectiveLabel} />
                    {canEdit ? (
                      <ChangeFeeButton
                        feeType="tuition"
                        courseId={course.id}
                        feeLabel={`${course.name} monthly tuition`}
                        currentAmount={course.monthly_fee}
                        effectiveLabel={effectiveLabel}
                      />
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <section aria-labelledby="other-fees-heading" className="flex flex-col gap-3">
        <h2 id="other-fees-heading" className="text-h2 text-gray-900">
          Other fees
        </h2>
        <div className="overflow-hidden rounded-md border border-gray-200 bg-white shadow-sm">
          <ul className="divide-y divide-gray-200">
            <li className="flex flex-col gap-3 px-4 py-4 md:flex-row md:items-center md:gap-6 md:px-5">
              <div className="min-w-0 flex-1">
                <h3 className="text-h3 text-gray-900">Admission fee</h3>
                <p className="mt-1 text-small text-gray-600">
                  One time, on a new student&apos;s first bill. Includes{" "}
                  {admission.includes.length ? admission.includes.join(" and ").toLowerCase() : "nothing listed"}.
                </p>
              </div>
              <div className="flex items-center justify-between gap-4 md:justify-end">
                <FeeAmount label="one time" {...feeStatus("admission", null, admission.amount)} effectiveLabel={effectiveLabel} />
                {canEdit ? (
                  <ChangeFeeButton
                    feeType="admission"
                    feeLabel="Admission fee"
                    currentAmount={admission.amount}
                    effectiveLabel={effectiveLabel}
                  />
                ) : null}
              </div>
            </li>
            <li className="flex flex-col gap-3 px-4 py-4 md:flex-row md:items-center md:gap-6 md:px-5">
              <div className="min-w-0 flex-1">
                <h3 className="text-h3 text-gray-900">School transport</h3>
                <p className="mt-1 text-small text-gray-600">
                  {transport.monthly_fee === 0
                    ? "Not set yet. Bills get no transport line while the fee is ₩0."
                    : "Monthly, for students on paid transport. Free transport is set per student."}
                </p>
              </div>
              <div className="flex items-center justify-between gap-4 md:justify-end">
                <FeeAmount label="per month" {...feeStatus("transport", null, transport.monthly_fee)} effectiveLabel={effectiveLabel} />
                {canEdit ? (
                  <ChangeFeeButton
                    feeType="transport"
                    feeLabel="Transport monthly fee"
                    currentAmount={transport.monthly_fee}
                    effectiveLabel={effectiveLabel}
                  />
                ) : null}
              </div>
            </li>
          </ul>
        </div>
      </section>

      <section aria-labelledby="history-heading" className="flex flex-col gap-3">
        <h2 id="history-heading" className="text-h2 text-gray-900">
          Fee history
        </h2>
        <DataTable
          caption="Fee history, newest first"
          columns={historyColumns}
          rows={pageRows}
          rowKey={(h) => h.id}
          empty={<EmptyState icon={History} title="No fee changes yet." />}
          footer={<Pager state={page} total={history.length} params={params} />}
        />
      </section>
    </div>
  );
}

function FeeAmount({
  label,
  current,
  upcoming,
  effectiveLabel,
}: {
  label: string;
  current: number;
  upcoming: number | null;
  effectiveLabel: string;
}) {
  return (
    <div className="text-left md:min-w-36 md:text-right">
      <p className="text-h3 text-gray-900 tabular">
        {formatWon(current)} <span className="text-small font-normal text-gray-500">{label}</span>
      </p>
      {upcoming !== null ? (
        <p className="mt-0.5 text-small text-warning-text tabular">
          {formatWon(upcoming)} from {effectiveLabel}
        </p>
      ) : null}
    </div>
  );
}

function previousMonth(isoMonth: string): string {
  const [y, m] = isoMonth.split("-").map(Number);
  const year = m === 1 ? y - 1 : y;
  const month = m === 1 ? 12 : m - 1;
  return `${year}-${String(month).padStart(2, "0")}-01`;
}
