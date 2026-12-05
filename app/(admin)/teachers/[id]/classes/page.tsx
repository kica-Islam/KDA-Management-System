import { Presentation } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { WeekTimetable } from "@/components/classes/week-timetable";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { createClient } from "@/lib/supabase/server";
import { slotsLabel } from "@/lib/teaching";
import { loadTeacherClasses } from "@/lib/teachers";
import { TeacherShell } from "../teacher-shell";

export const metadata: Metadata = { title: "Classes · Teacher" };

export default function TeacherClassesPage({ params, searchParams }: PageProps<"/teachers/[id]/classes">) {
  return (
    <TeacherShell params={params} searchParams={searchParams} tab="classes">
      {({ teacher }) => <Content teacherId={teacher.id} name={`${teacher.first_name} ${teacher.last_name}`} />}
    </TeacherShell>
  );
}

async function Content({ teacherId, name }: { teacherId: string; name: string }) {
  const classes = await loadTeacherClasses(await createClient(), teacherId);
  const active = classes.filter((c) => c.status === "active");
  const closed = classes.filter((c) => c.status === "closed");
  const from = `from=${encodeURIComponent(`/teachers/${teacherId}/classes`)}`;

  if (classes.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={Presentation}
          title={`${name} has no classes yet. Choose the teacher when you create or edit a class.`}
          action={
            <ButtonLink href="/classes/new" variant="primary" size="sm">
              New class
            </ButtonLink>
          }
        />
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <section aria-labelledby="tt-title" className="flex flex-col gap-3">
        <h2 id="tt-title" className="text-h2 text-gray-900">
          Weekly timetable
        </h2>
        {active.some((c) => c.slots.length) ? (
          <WeekTimetable
            caption={`Weekly timetable for ${name}`}
            items={active.flatMap((c) =>
              c.slots.map((s) => ({
                key: `${c.id}-${s.day}-${s.starts_at}`,
                day: s.day,
                starts_at: s.starts_at,
                ends_at: s.ends_at,
                title: c.name,
                href: `/classes/${c.id}?${from}`,
                lines: [c.room_name ? `Room: ${c.room_name}` : "No room", `${c.members}${c.capacity ? ` of ${c.capacity}` : ""} students`],
              })),
            )}
          />
        ) : (
          <p className="text-body text-gray-600">No times are set for these classes yet.</p>
        )}
      </section>

      <Card>
        <CardHeader title="Classes" description={`${active.length} active${closed.length ? `, ${closed.length} closed` : ""}`} />
        <ul className="divide-y divide-gray-100">
          {classes.map((c) => (
            <li key={c.id} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between md:px-5">
              <div className="min-w-0">
                <Link href={`/classes/${c.id}?${from}`} className="font-medium text-gray-900 hover:text-primary-700 hover:underline">
                  {c.name}
                </Link>
                <p className="text-small text-gray-600">
                  {[c.course_name + (c.track_name ? ` – ${c.track_name}` : ""), c.room_name, slotsLabel(c.slots)].filter(Boolean).join(" · ")}
                </p>
              </div>
              <div className="flex items-center gap-2 text-small text-gray-600">
                <span className="tabular">
                  {c.members}
                  {c.capacity ? ` / ${c.capacity}` : ""} students
                </span>
                {c.status === "closed" ? <Badge>Closed</Badge> : null}
              </div>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
