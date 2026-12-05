import {
  Backpack,
  Banknote,
  Bus,
  Cake,
  CalendarCheck,
  CircleDollarSign,
  GraduationCap,
  type LucideIcon,
  TriangleAlert,
  UserPlus,
  Users,
  UserX,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { SectionHeader } from "@/components/shell/section-header";
import { SendWishes } from "@/components/students/send-wishes";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { BarList, ChartCard, GroupedBarChart } from "@/components/ui/chart";
import { type Column, DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { KpiCard } from "@/components/ui/kpi-card";
import { Pager } from "@/components/ui/pager";
import { absenceThreshold, loadDayClasses, loadStreaks, todaySeoul } from "@/lib/attendance";
import { loadBirthdays } from "@/lib/birthdays";
import { courseRows, createdViaRows, loadCollectedByCourse, loadDashboardStats, referralRows, statusRows } from "@/lib/dashboard";
import { formatDate, formatMonthLong, formatWon } from "@/lib/format";
import { readPage, type SearchParams } from "@/lib/pagination";
import { CREATED_VIA, statusMeta, type StudentStatus, studentNo } from "@/lib/students";
import { createClient } from "@/lib/supabase/server";
import { attendanceRate, formatLongDay } from "@/lib/teaching";

export const metadata: Metadata = { title: "Dashboard" };

const FROM = `from=${encodeURIComponent("/dashboard")}`;
const shortDay = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
const weekday = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));

export default function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  return (
    <div className="flex flex-col gap-6">
      <SectionHeader sectionSlug="dashboard" title="Dashboard" subtitle={<TodayLine />} />
      <Suspense fallback={<OverviewSkeleton />}>
        <Overview />
      </Suspense>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-md bg-gray-100" />}>
        <RecentSubmissions searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function TodayLine() {
  return (
    <Suspense fallback="Today at a glance: students, money and classes.">
      <TodayText />
    </Suspense>
  );
}

async function TodayText() {
  await connection();
  return <>Today at a glance · {formatLongDay(todaySeoul())}</>;
}

function OverviewSkeleton() {
  return (
    <div className="flex flex-col gap-5" aria-busy="true" aria-label="Loading the dashboard">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 9 }, (_, i) => (
          <div key={i} className="h-[104px] animate-pulse rounded-md bg-gray-100" />
        ))}
      </div>
      <div className="h-72 animate-pulse rounded-md bg-gray-100" />
    </div>
  );
}

async function Overview() {
  const supabase = await createClient();
  const today = todaySeoul();
  const monthStart = `${today.slice(0, 7)}-01`;
  const threshold = await absenceThreshold(supabase);
  const [stats, collected, day, birthdays, streaks] = await Promise.all([
    loadDashboardStats(supabase),
    loadCollectedByCourse(supabase, monthStart, today),
    loadDayClasses(supabase, today),
    loadBirthdays(supabase, 7),
    loadStreaks(supabase, threshold),
  ]);
  const rate = attendanceRate(stats.marks);
  const month = formatMonthLong(monthStart);
  const statuses = statusRows(stats);
  const courses = courseRows(stats);
  const referrals = referralRows(stats);
  const via = createdViaRows(stats);
  const collectedTotal = collected.reduce((s, r) => s + r.amount, 0);

  const kpis: { icon: LucideIcon; label: string; value: string | number; detail?: string; alert?: boolean; href: string }[] = [
    { icon: Users, label: "Active students", value: stats.active_students, detail: "Enrolled", href: "/students?status=enrolled" },
    { icon: UserPlus, label: "New applications", value: stats.pending, detail: "Pending", href: "/students/new-applications?status=pending" },
    {
      icon: TriangleAlert,
      label: "Awaiting review",
      value: stats.review,
      detail: "Scholarship or ₩0 applications",
      alert: stats.review > 0,
      href: "/students/new-applications?status=pending_review",
    },
    { icon: GraduationCap, label: "Teachers", value: stats.teachers, detail: "Active", href: "/teachers" },
    {
      icon: Banknote,
      label: "Collected this month",
      value: formatWon(stats.collected_month),
      detail: `${stats.payments_month} ${stats.payments_month === 1 ? "payment" : "payments"} in ${month}`,
      href: "/billing/payments",
    },
    {
      icon: CircleDollarSign,
      label: "Outstanding",
      value: formatWon(stats.outstanding),
      detail: `${stats.owing_students} ${stats.owing_students === 1 ? "student owes" : "students owe"}`,
      alert: stats.outstanding > 0,
      href: "/billing/unpaid-months",
    },
    {
      icon: CalendarCheck,
      label: "Attendance this month",
      value: rate === null ? "—" : `${rate}%`,
      detail: "(Present + Late) ÷ marks without Excused",
      alert: rate !== null && rate < 75,
      href: `/attendance/records?month=${today.slice(0, 7)}`,
    },
    { icon: Backpack, label: "Admission kits to hand over", value: stats.kits, detail: "Books or bag not given yet", href: "/reports/admission" },
    {
      icon: Bus,
      label: "Transport fee not set",
      value: stats.transport_not_set,
      detail: "No free condition and no fee",
      alert: stats.transport_not_set > 0,
      href: "/reports/not-set-up",
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <section aria-label="Key figures" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {kpis.map((k) => (
          <KpiCard key={k.label} icon={k.icon} label={k.label} value={k.value} detail={k.detail} tone={k.alert ? "alert" : "default"} href={k.href} />
        ))}
      </section>

      <div className="grid gap-5 lg:grid-cols-2 xl:grid-cols-3">
        <Card className="min-w-0">
          <CardHeader
            title="Today's classes"
            description={`${day.meeting.filter((c) => c.taken).length} of ${day.meeting.length} taken`}
            actions={
              <Link href="/attendance" className="inline-flex h-11 items-center rounded-sm px-2 text-body text-primary-700 hover:bg-primary-50 md:h-8">
                Attendance
              </Link>
            }
          />
          {day.meeting.length === 0 ? (
            <EmptyState icon={CalendarCheck} title="No classes on today's routine." />
          ) : (
            <ul className="divide-y divide-gray-100">
              {day.meeting.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 px-4 py-2.5 md:px-5">
                  <span className="min-w-0">
                    <span className="block truncate text-body font-medium text-gray-900">{c.name}</span>
                    <span className="block truncate text-small text-gray-500 tabular">
                      {c.slots.map((s) => `${s.starts_at}–${s.ends_at}`).join(", ") || "Not on the routine today"}
                      {c.teacher_name ? ` · ${c.teacher_name}` : ""}
                    </span>
                  </span>
                  {c.taken ? (
                    <Link href={`/attendance/take?class=${c.id}&date=${today}`} className="shrink-0" aria-label={`${c.name}: attendance taken. Open it`}>
                      <Badge tone="success">Taken</Badge>
                    </Link>
                  ) : (
                    <Link href={`/attendance/take?class=${c.id}&date=${today}`} className={buttonClass("secondary", "sm", "shrink-0")}>
                      Take
                      <span className="sr-only"> attendance for {c.name}</span>
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="min-w-0">
          <CardHeader
            title="Absence alerts"
            description={`${threshold} or more absences in a row`}
            actions={
              <Link href="/attendance/alerts" className="inline-flex h-11 items-center rounded-sm px-2 text-body text-primary-700 hover:bg-primary-50 md:h-8">
                All alerts
              </Link>
            }
          />
          {streaks.length === 0 ? (
            <EmptyState icon={UserX} title="No student is on an absence run." />
          ) : (
            <ul className="divide-y divide-gray-100">
              {streaks.slice(0, 6).map((r) => (
                <li key={`${r.class_id}:${r.student_id}`} className="flex items-center justify-between gap-3 px-4 py-2.5 md:px-5">
                  <span className="min-w-0">
                    <Link
                      href={`/students/${r.student_id}/attendance?${FROM}`}
                      className="block truncate text-body font-medium text-gray-900 hover:text-primary-700 hover:underline"
                    >
                      {r.student_name}
                    </Link>
                    <span className="block truncate text-small text-gray-500">
                      {r.class_name} · since {formatDate(`${r.since}T12:00:00+09:00`)}
                    </span>
                  </span>
                  <Badge tone="danger">{r.absences_in_a_row} in a row</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="min-w-0 lg:col-span-2 xl:col-span-1">
          <CardHeader title="Birthdays" description="Enrolled students, today and the next 7 days" />
          {birthdays.length === 0 ? (
            <EmptyState icon={Cake} title="No birthdays in the next 7 days." />
          ) : (
            <ul className="divide-y divide-gray-100">
              {birthdays.map((b) => (
                <li key={b.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-2.5 md:px-5">
                  <span className="min-w-0">
                    <Link
                      href={`/students/${b.id}?${FROM}`}
                      className="block truncate text-body font-medium text-gray-900 hover:text-primary-700 hover:underline"
                    >
                      {b.name}
                    </Link>
                    <span className="flex items-center gap-1.5 text-small text-gray-600">
                      {b.inDays === 0 ? (
                        <Badge tone="accent" icon={<Cake aria-hidden="true" className="size-3" />}>
                          Today
                        </Badge>
                      ) : (
                        <span className="tabular">{weekday(b.date)}</span>
                      )}
                      <span>turns {b.turns}</span>
                    </span>
                  </span>
                  <SendWishes href={b.wishes.href} audience={b.wishes.audience} name={b.name} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <ChartCard
          title="Enrollment by course"
          description="Open courses of enrolled students, with their tracks"
          table={{
            headers: ["Course", "Track", "Students"],
            rows: stats.courses.map((r) => [r.course, r.track ?? "No track", r.count]),
            numeric: [false, false, true],
          }}
        >
          <BarList
            unit="count"
            empty="No enrolled student has an open course yet."
            items={courses.map((c) => ({ label: c.course, value: c.count, detail: c.tracks.map((t) => `${t.track} ${t.count}`).join(" · ") }))}
          />
        </ChartCard>

        <ChartCard
          title="Status overview"
          description="All students, not archived"
          table={{ headers: ["Status", "Students", "Share"], rows: statuses.map((s) => [s.label, s.count, `${s.percent}%`]), numeric: [false, true, true] }}
        >
          <BarList
            unit="count"
            empty="No students yet."
            items={statuses.map((s) => ({ label: s.label, value: s.count, detail: `${s.percent}%` }))}
          />
        </ChartCard>

        <ChartCard
          title="Registrations per week"
          description="Last 6 weeks, Monday to Sunday"
          table={{ headers: ["Week of", "Registrations"], rows: stats.weeks.map((w) => [shortDay(w.week), w.count]), numeric: [false, true] }}
        >
          <GroupedBarChart
            unit="count"
            label="Registrations per week, last 6 weeks"
            categories={stats.weeks.map((w) => shortDay(w.week))}
            series={[{ name: "Registrations", values: stats.weeks.map((w) => w.count) }]}
          />
        </ChartCard>

        <ChartCard
          title="Where students come from"
          description="How website applicants heard about us, and how every student was added"
          table={{
            headers: ["Source", "Students"],
            rows: [...referrals.map((r) => [`Heard via ${r.label}`, r.count]), ...via.map((v) => [v.label, v.count])],
            numeric: [false, true],
          }}
        >
          <div className="flex flex-col gap-5">
            <BarList unit="count" empty="No website applications yet." items={referrals.map((r) => ({ label: r.label, value: r.count }))} />
            <dl className="grid grid-cols-3 gap-2 border-t border-gray-200 pt-4">
              {via.map((v) => (
                <div key={v.label} className="flex flex-col">
                  <dt className="text-small text-gray-600">{v.label}</dt>
                  <dd className="text-h2 text-gray-900 tabular">{v.count}</dd>
                </div>
              ))}
            </dl>
          </div>
        </ChartCard>

        <ChartCard
          title="Collected by course"
          description={`${month}, ${formatWon(collectedTotal)} in all. Each payment is split over its month's charges in proportion.`}
          table={{ headers: ["Course", "Collected"], rows: collected.map((c) => [c.label, formatWon(c.amount)]), numeric: [false, true] }}
        >
          <BarList unit="won" empty={`Nothing collected in ${month} yet.`} items={collected.map((c) => ({ label: c.label, value: c.amount }))} />
        </ChartCard>
      </div>
    </div>
  );
}

type Submission = {
  id: string;
  student_no: number;
  first_name: string;
  last_name: string;
  status: StudentStatus;
  created_via: keyof typeof CREATED_VIA;
  courses_label: string | null;
  registered_at: string;
  archived_at: string | null;
};

async function RecentSubmissions({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [params, supabase] = await Promise.all([searchParams, createClient()]);
  const page = readPage(params);
  const { data, count } = await supabase
    .from("student_list")
    .select("id, student_no, first_name, last_name, status, created_via, courses_label, registered_at, archived_at", { count: "exact" })
    .order("registered_at", { ascending: false })
    .order("student_no", { ascending: false })
    .range(page.from, page.to);
  const rows = (data ?? []) as unknown as Submission[];

  const columns: Column<Submission>[] = [
    {
      key: "student",
      header: "Student",
      cell: (r) => (
        <span className="flex flex-col">
          <Link href={`/students/${r.id}?${FROM}`} className="font-medium text-gray-900 hover:text-primary-700 hover:underline">
            {r.first_name} {r.last_name}
          </Link>
          <span className="text-small text-gray-500 tabular">{studentNo(r.student_no)}</span>
        </span>
      ),
    },
    { key: "course", header: "Course", cell: (r) => r.courses_label || <span className="text-gray-500">Needs a course</span> },
    { key: "via", header: "Added", className: "hidden md:table-cell", cell: (r) => <span className="whitespace-nowrap">{CREATED_VIA[r.created_via]}</span> },
    {
      key: "status",
      header: "Status",
      cell: (r) => {
        const m = statusMeta(r.status);
        return r.archived_at ? <Badge tone="danger">Archived</Badge> : <Badge tone={m.tone}>{m.label}</Badge>;
      },
    },
    { key: "date", header: "Registered", className: "hidden md:table-cell", cell: (r) => <span className="whitespace-nowrap tabular">{formatDate(r.registered_at)}</span> },
  ];

  return (
    <section aria-labelledby="recent-title" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="recent-title" className="text-h2 text-gray-900">
          Recent submissions
        </h2>
        <Link href="/students/new-applications" className="inline-flex h-11 items-center rounded-sm px-2 text-body text-primary-700 hover:bg-primary-50 md:h-8">
          New applications
        </Link>
      </div>
      <DataTable
        caption="Recent submissions, newest first"
        columns={columns}
        rows={rows}
        rowKey={(r) => r.id}
        footer={<Pager state={page} total={count ?? 0} params={params} />}
        empty={<EmptyState icon={UserPlus} title="No students yet." />}
      />
    </section>
  );
}
