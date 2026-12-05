import { ArrowLeft, CalendarCheck, ClipboardList, Pencil, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Suspense } from "react";
import { AddStudentsButton, RemoveFromClassButton } from "@/components/classes/assign";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { type Column, DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { seoulToday, toIsoDate } from "@/lib/age";
import { getCurrentAdmin } from "@/lib/auth";
import { loadClass, loadEligible, loadRoster, type RosterRow } from "@/lib/classes";
import { TEACHER_PREFS } from "@/lib/enrollment";
import type { SearchParams } from "@/lib/pagination";
import { safeReturnPath, studentNo } from "@/lib/students";
import { createClient } from "@/lib/supabase/server";
import { dayLong, formatDay } from "@/lib/teaching";

export const metadata: Metadata = { title: "Class · Classes" };

export default function ClassPage({ params, searchParams }: PageProps<"/classes/[id]">) {
  return (
    <Suspense fallback={<div className="h-[640px] animate-pulse rounded-md bg-gray-100" />}>
      <Content params={params} searchParams={searchParams} />
    </Suspense>
  );
}

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-small text-gray-600">{label}</dt>
      <dd className="text-body text-gray-900">{children}</dd>
    </div>
  );
}

async function Content({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SearchParams> }) {
  const [{ id }, sp, supabase] = await Promise.all([params, searchParams, createClient(), getCurrentAdmin()]);
  const cls = await loadClass(supabase, id);
  if (!cls) notFound();
  const [roster, eligible] = await Promise.all([loadRoster(supabase, cls.id), cls.status === "active" ? loadEligible(supabase, cls) : []]);
  const current = roster.filter((r) => !r.left_on);
  const earlier = roster.filter((r) => r.left_on);
  const fromRaw = Array.isArray(sp.from) ? sp.from[0] : sp.from;
  const back = safeReturnPath(fromRaw, "/classes");
  const here = `/classes/${cls.id}${fromRaw ? `?from=${encodeURIComponent(back)}` : ""}`;
  const from = `from=${encodeURIComponent(here)}`;
  const today = toIsoDate(seoulToday());
  const full = cls.capacity !== null && cls.members >= cls.capacity;

  const columns: Column<RosterRow>[] = [
    {
      key: "student",
      header: "Student",
      cell: (r) => (
        <span className="flex flex-col">
          <Link href={`/students/${r.student_id}/courses?${from}`} className="font-medium text-gray-900 hover:text-primary-700 hover:underline">
            {r.student_name}
          </Link>
          <span className="text-small text-gray-500 tabular">{studentNo(r.student_no)}</span>
        </span>
      ),
    },
    { key: "gender", header: "Gender", cell: (r) => (r.gender === "male" ? "Male" : r.gender === "female" ? "Female" : "—") },
    {
      key: "track",
      header: "Track",
      cell: (r) =>
        cls.track_id && r.track_name !== cls.track_name ? (
          <Badge tone="warning">{r.track_name ?? "No track"}</Badge>
        ) : (
          (r.track_name ?? <span className="text-gray-500">—</span>)
        ),
    },
    {
      key: "prefs",
      header: "Preferences",
      cell: (r) => (
        <span className="text-small text-gray-700">
          {[r.preferred_days.length ? r.preferred_days.map((d) => dayLong(d).slice(0, 3)).join(", ") : null, r.teacher_pref !== "none" ? TEACHER_PREFS[r.teacher_pref] : null]
            .filter(Boolean)
            .join(" · ") || "None"}
        </span>
      ),
    },
    { key: "since", header: "In class since", cell: (r) => <span className="whitespace-nowrap tabular">{formatDay(r.joined_on)}</span> },
    {
      key: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "right",
      cell: (r) => <RemoveFromClassButton membershipId={r.id} studentName={r.student_name} className={cls.name} />,
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <Link
        href={back}
        className="-ml-2 inline-flex h-9 items-center gap-1.5 self-start rounded-sm px-2 text-body text-gray-600 hover:bg-gray-100 hover:text-gray-900"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        Back
      </Link>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <h1 className="text-h1 text-balance text-gray-900">{cls.name}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-small text-gray-600">
            {cls.status === "active" ? <Badge tone="success">Active</Badge> : <Badge>Closed</Badge>}
            {full ? <Badge tone="warning">Full</Badge> : null}
            <span className="ml-1">
              {cls.course_name}
              {cls.track_name ? ` – ${cls.track_name}` : " – any track"}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {cls.status === "active" ? (
            <ButtonLink href={`/attendance/take?class=${cls.id}&date=${today}`} variant="primary">
              <CalendarCheck aria-hidden="true" className="size-4" />
              Take attendance
            </ButtonLink>
          ) : null}
          <ButtonLink href={`/attendance/records?class=${cls.id}`} variant="secondary">
            <ClipboardList aria-hidden="true" className="size-4" />
            Records
          </ButtonLink>
          <ButtonLink href={`/classes/${cls.id}/edit`} variant="secondary">
            <Pencil aria-hidden="true" className="size-4" />
            Edit
          </ButtonLink>
        </div>
      </div>

      <Card>
        <CardBody>
          <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Item label="Teacher">
              {cls.teacher_id ? (
                <Link href={`/teachers/${cls.teacher_id}?${from}`} className="hover:text-primary-700 hover:underline">
                  {cls.teacher_name}
                </Link>
              ) : (
                <span className="text-gray-500">Not set</span>
              )}
            </Item>
            <Item label="Room">{cls.room_name ?? <span className="text-gray-500">Not set</span>}</Item>
            <Item label="Students">
              <span className="tabular">
                {cls.members}
                {cls.capacity ? ` of ${cls.capacity}` : ""}
              </span>
              {cls.capacity ? null : <span className="text-small text-gray-500"> · no limit</span>}
            </Item>
            <Item label="Weekly times">
              {cls.slots.length ? (
                <ul className="flex flex-col">
                  {cls.slots.map((s) => (
                    <li key={`${s.day}-${s.starts_at}`} className="tabular">
                      {dayLong(s.day)} {s.starts_at}–{s.ends_at}
                    </li>
                  ))}
                </ul>
              ) : (
                <span className="text-gray-500">Not set</span>
              )}
            </Item>
          </dl>
          {cls.note ? <p className="mt-4 border-t border-gray-100 pt-3 text-body whitespace-pre-line text-gray-700">{cls.note}</p> : null}
        </CardBody>
      </Card>

      <section aria-labelledby="roster-title" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="roster-title" className="text-h2 text-gray-900">
            Students <span className="text-h3 font-normal text-gray-500 tabular">({current.length})</span>
          </h2>
          <AddStudentsButton
            classId={cls.id}
            className={cls.name}
            disabledReason={cls.status === "active" ? undefined : "Open the class again before adding students."}
            eligible={eligible.map((e) => ({
              enrollment_id: e.enrollment_id,
              student_name: e.student_name,
              student_no: e.student_no,
              gender: e.gender,
              track_name: e.track_name,
              preferred_days: e.preferred_days,
              teacher_pref: e.teacher_pref,
              other_classes: e.other_classes,
            }))}
          />
        </div>
        <DataTable
          caption={`Students in ${cls.name}`}
          columns={columns}
          rows={current}
          rowKey={(r) => r.id}
          empty={<EmptyState icon={Users} title="No students in this class yet. Use Add students." />}
        />
        {earlier.length ? (
          <details className="rounded-md border border-gray-200 bg-white">
            <summary className="flex min-h-11 cursor-pointer items-center px-4 text-body font-medium text-gray-700 md:px-5">
              Earlier students ({earlier.length})
            </summary>
            <ul className="divide-y divide-gray-100 border-t border-gray-200">
              {earlier.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 md:px-5">
                  <Link href={`/students/${r.student_id}/courses?${from}`} className="text-gray-900 hover:text-primary-700 hover:underline">
                    {r.student_name}
                  </Link>
                  <span className="text-small text-gray-600 tabular">
                    {formatDay(r.joined_on)} – {formatDay(r.left_on)}
                  </span>
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </section>
    </div>
  );
}
