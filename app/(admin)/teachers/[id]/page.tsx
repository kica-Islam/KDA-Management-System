import { EyeOff } from "lucide-react";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SalaryButton } from "@/components/teachers/salary-button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { loadCourses } from "@/lib/courses";
import { formatDate, formatWon } from "@/lib/format";
import { formatPhone } from "@/lib/phone";
import { createClient } from "@/lib/supabase/server";
import { EMPLOYMENT, formatDay, serviceLength } from "@/lib/teaching";
import { loadSalaryHistory, type TeacherRecord } from "@/lib/teachers";
import { TeacherShell } from "./teacher-shell";

export const metadata: Metadata = { title: "Teacher" };

export default function TeacherOverviewPage({ params, searchParams }: PageProps<"/teachers/[id]">) {
  return (
    <TeacherShell params={params} searchParams={searchParams} tab="overview">
      {({ teacher, isSuperAdmin, today }) => (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <Details teacher={teacher} today={today} />
          {isSuperAdmin ? <Salary teacher={teacher} today={today} /> : <SalaryHidden />}
        </div>
      )}
    </TeacherShell>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-0.5 py-2 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-4">
      <dt className="text-small text-gray-600">{label}</dt>
      <dd className="text-body text-gray-900">{children}</dd>
    </div>
  );
}

async function Details({ teacher: t, today }: { teacher: TeacherRecord; today: string }) {
  const courses = await loadCourses(await createClient(), { includeInactive: true });
  const taught = t.courses
    .map((x) => {
      const c = courses.find((c) => c.id === x.course_id);
      if (!c) return null;
      const track = x.track_id ? c.tracks.find((tr) => tr.id === x.track_id)?.name : null;
      return { order: courses.indexOf(c), label: track ? `${c.name} – ${track}` : `${c.name} (all tracks)` };
    })
    .filter((v): v is { order: number; label: string } => v !== null)
    .sort((a, b) => a.order - b.order || a.label.localeCompare(b.label));

  return (
    <Card>
      <CardHeader title="Details" />
      <CardBody className="py-2 md:py-2">
        <dl className="divide-y divide-gray-100">
          <Row label="Gender">{t.gender === "male" ? "Male" : "Female"}</Row>
          <Row label="Phone / WhatsApp">{t.phone ? <a href={`tel:${t.phone}`} className="hover:underline">{formatPhone(t.phone)}</a> : "—"}</Row>
          <Row label="Email">{t.email ? <a href={`mailto:${t.email}`} className="break-all hover:underline">{t.email}</a> : "—"}</Row>
          <Row label="Address">{t.address || "—"}</Row>
          <Row label="Courses taught">
            {taught.length ? (
              <ul className="flex flex-col gap-0.5">
                {taught.map((c) => (
                  <li key={c.label}>{c.label}</li>
                ))}
              </ul>
            ) : (
              <span className="text-gray-500">None recorded</span>
            )}
          </Row>
          <Row label="Languages">{t.languages.length ? t.languages.join(", ") : "—"}</Row>
          <Row label="Joining date">
            {formatDay(t.joined_on)} <span className="text-gray-500">· {serviceLength(t.joined_on, t.left_on ?? today)}</span>
          </Row>
          <Row label="Employment">{EMPLOYMENT[t.employment_type]}</Row>
          <Row label="Status">{t.status === "active" ? "Active" : `Inactive since ${formatDay(t.left_on)}`}</Row>
          <Row label="Notes">{t.notes ? <span className="whitespace-pre-line">{t.notes}</span> : "—"}</Row>
          <Row label="Record">
            <span className="text-small text-gray-600">Added {formatDate(t.created_at)} · last changed {formatDate(t.updated_at)}</span>
          </Row>
        </dl>
      </CardBody>
    </Card>
  );
}

function SalaryHidden() {
  return (
    <Card className="self-start">
      <CardHeader title="Salary" />
      <CardBody>
        <p className="flex items-start gap-2 text-body text-gray-600">
          <EyeOff aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-gray-500" />
          Hidden. Only Super Admins can see and change teacher salaries.
        </p>
      </CardBody>
    </Card>
  );
}

async function Salary({ teacher, today }: { teacher: TeacherRecord; today: string }) {
  const history = await loadSalaryHistory(await createClient(), teacher.id);
  const current = history.find((h) => h.effective_from <= today) ?? null;
  const upcoming = history.filter((h) => h.effective_from > today);

  return (
    <Card className="self-start">
      <CardHeader
        title="Salary"
        description="Visible to Super Admins only. Information only: no payroll is run."
        actions={
          <SalaryButton teacherId={teacher.id} teacherName={`${teacher.first_name} ${teacher.last_name}`} today={today} hasSalary={history.length > 0} />
        }
      />
      <CardBody className="flex flex-col gap-4">
        <div>
          <p className="text-small text-gray-600">Current monthly salary</p>
          <p className="text-h2 text-gray-900 tabular">{current ? formatWon(current.amount) : "Not set"}</p>
          {current ? <p className="text-small text-gray-500">Since {formatDay(current.effective_from)}</p> : null}
          {upcoming.length ? (
            <p className="mt-1 text-small text-gray-700">
              {formatWon(upcoming[upcoming.length - 1].amount)} from {formatDay(upcoming[upcoming.length - 1].effective_from)}
            </p>
          ) : null}
        </div>
        {history.length ? (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-body">
              <caption className="sr-only">Salary history, newest first</caption>
              <thead>
                <tr className="border-b border-gray-200 text-left text-caption text-gray-600">
                  <th scope="col" className="py-2 pr-3 font-medium">From</th>
                  <th scope="col" className="py-2 pr-3 text-right font-medium">Amount</th>
                  <th scope="col" className="py-2 font-medium">Recorded</th>
                </tr>
              </thead>
              <tbody>
                {history.map((h) => (
                  <tr key={h.id} className="border-b border-gray-100 align-top last:border-0">
                    <td className="py-2 pr-3 whitespace-nowrap tabular">{formatDay(h.effective_from)}</td>
                    <td className="py-2 pr-3 text-right whitespace-nowrap tabular">{formatWon(h.amount)}</td>
                    <td className="py-2 text-small text-gray-600">
                      {formatDate(h.created_at)}
                      {h.created_by_name ? ` by ${h.created_by_name}` : ""}
                      {h.reason ? <span className="block text-gray-500">{h.reason}</span> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-body text-gray-600">No salary recorded yet.</p>
        )}
      </CardBody>
    </Card>
  );
}
