import { CalendarCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { loadStudentAttendance } from "@/lib/attendance";
import { formatMonthLong } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { attendanceRate, formatDay, markMeta, MARKS, type MarkCounts } from "@/lib/teaching";
import { ProfileShell } from "../profile-shell";

export const metadata: Metadata = { title: "Attendance · Student" };

export default function StudentAttendancePage({ params, searchParams }: PageProps<"/students/[id]/attendance">) {
  return (
    <ProfileShell params={params} searchParams={searchParams} tab="attendance">
      {({ profile }) => <Content studentId={profile.student.id} />}
    </ProfileShell>
  );
}

function Rate({ counts }: { counts: MarkCounts }) {
  const rate = attendanceRate(counts);
  if (rate === null) return <span className="text-gray-500">—</span>;
  return <span className={rate < 75 ? "font-medium text-danger-text tabular" : "font-medium text-gray-900 tabular"}>{rate}%</span>;
}

async function Content({ studentId }: { studentId: string }) {
  const data = await loadStudentAttendance(await createClient(), studentId);
  const from = `from=${encodeURIComponent(`/students/${studentId}/attendance`)}`;

  if (data.courses.length === 0) {
    return (
      <Card>
        <EmptyState icon={CalendarCheck} title="No attendance recorded yet. It appears here once the student is in a class and attendance is taken." />
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <p className="text-small text-gray-600">Rate = (Present + Late) ÷ all marks without Excused.</p>
      <div className="grid gap-5 xl:grid-cols-2">
        {data.courses.map((c) => (
          <Card key={c.course_id} className="min-w-0">
            <CardHeader
              title={c.course_name}
              description={
                <>
                  Overall <Rate counts={c.total} /> · {MARKS.map((m) => `${m.label} ${c.total[m.value]}`).join(" · ")}
                </>
              }
            />
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-body">
                <caption className="sr-only">Attendance per month for {c.course_name}</caption>
                <thead>
                  <tr className="border-b border-gray-200 text-left text-caption text-gray-600">
                    <th scope="col" className="px-4 py-2 font-medium md:px-5">
                      Month
                    </th>
                    {MARKS.map((m) => (
                      <th key={m.value} scope="col" className="px-2 py-2 text-right font-medium">
                        {m.label}
                      </th>
                    ))}
                    <th scope="col" className="px-4 py-2 text-right font-medium md:px-5">
                      Rate
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {c.months.map((m) => (
                    <tr key={m.month} className="border-b border-gray-100 last:border-0">
                      <th scope="row" className="px-4 py-2 text-left font-normal whitespace-nowrap text-gray-900 md:px-5">
                        {formatMonthLong(`${m.month}-01`)}
                      </th>
                      {MARKS.map((k) => (
                        <td key={k.value} className="px-2 py-2 text-right tabular">
                          {m.counts[k.value]}
                        </td>
                      ))}
                      <td className="px-4 py-2 text-right md:px-5">
                        <Rate counts={m.counts} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader title="Latest marks" />
        <ul className="divide-y divide-gray-100">
          {data.recent.map((r) => {
            const m = markMeta(r.mark);
            return (
              <li key={`${r.session_date}-${r.class_id}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 md:px-5">
                <span className="min-w-0">
                  <span className="tabular text-gray-900">{formatDay(r.session_date)}</span>
                  <span className="text-gray-600"> · </span>
                  <Link href={`/classes/${r.class_id}?${from}`} className="text-gray-700 hover:text-primary-700 hover:underline">
                    {r.class_name}
                  </Link>
                  {r.note ? <span className="block text-small text-gray-500">{r.note}</span> : null}
                </span>
                <Badge tone={m.tone}>{m.label}</Badge>
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
  );
}
