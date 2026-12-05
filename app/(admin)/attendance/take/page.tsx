import { ArrowLeft, CalendarCheck, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AttendanceSheet } from "@/components/attendance/attendance-sheet";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { loadSheet, readDate, todaySeoul } from "@/lib/attendance";
import { getCurrentAdmin } from "@/lib/auth";
import { loadClass } from "@/lib/classes";
import { formatDateTime } from "@/lib/format";
import type { SearchParams } from "@/lib/pagination";
import { createClient } from "@/lib/supabase/server";
import { formatLongDay, weekdayOf } from "@/lib/teaching";

export const metadata: Metadata = { title: "Take Attendance · Attendance" };

export default function TakePage({ searchParams }: PageProps<"/attendance/take">) {
  return (
    <Suspense fallback={<div className="h-[560px] animate-pulse rounded-md bg-gray-100" />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [params, supabase] = await Promise.all([searchParams, createClient(), getCurrentAdmin()]);
  const classId = (Array.isArray(params.class) ? params.class[0] : params.class) ?? "";
  const cls = await loadClass(supabase, classId);
  if (!cls) notFound();
  const today = todaySeoul();
  const date = readDate(params);
  const back = `/attendance?date=${date}`;
  const future = date > today;
  const sheet = future ? null : await loadSheet(supabase, cls, date);
  const daySlots = cls.slots.filter((s) => s.day === weekdayOf(date));
  const closedAndNew = cls.status !== "active" && !sheet?.taken;

  return (
    <div className="flex flex-col gap-5">
      <Link href={back} className="-ml-2 inline-flex h-9 items-center gap-1.5 self-start rounded-sm px-2 text-body text-gray-600 hover:bg-gray-100 hover:text-gray-900">
        <ArrowLeft aria-hidden="true" className="size-4" />
        Back
      </Link>
      <div className="flex flex-col gap-1">
        <h1 className="text-h1 text-balance text-gray-900">{cls.name}</h1>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-body text-gray-600">
          <span className="font-medium text-gray-900">{formatLongDay(date)}</span>
          {daySlots.length ? <span className="tabular">{daySlots.map((s) => `${s.starts_at}–${s.ends_at}`).join(", ")}</span> : <span>Not on the routine this day</span>}
          {cls.teacher_name ? <span>· {cls.teacher_name}</span> : null}
          {cls.room_name ? <span>· {cls.room_name}</span> : null}
          {sheet?.taken ? <Badge tone="success">Saved {formatDateTime(sheet.takenAt)}</Badge> : null}
        </p>
      </div>

      {future ? (
        <Card>
          <EmptyState
            icon={CalendarCheck}
            title="Attendance cannot be taken for a future date."
            action={
              <Link href={`/attendance/take?class=${cls.id}&date=${today}`} className={buttonClass("secondary", "sm")}>
                Open today
              </Link>
            }
          />
        </Card>
      ) : closedAndNew ? (
        <Card>
          <EmptyState icon={CalendarCheck} title="This class is closed. Attendance can only be corrected for days already taken." />
        </Card>
      ) : sheet && sheet.rows.length === 0 ? (
        <Card>
          <EmptyState
            icon={Users}
            title="No students were in this class on this day."
            action={
              <Link href={`/classes/${cls.id}`} className={buttonClass("secondary", "sm")}>
                Add students to the class
              </Link>
            }
          />
        </Card>
      ) : sheet ? (
        <AttendanceSheet classId={cls.id} date={date} students={sheet.rows} taken={sheet.taken} backHref={back} />
      ) : null}
    </div>
  );
}
