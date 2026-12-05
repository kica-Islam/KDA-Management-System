import { CalendarCheck, ChevronLeft, ChevronRight, Clock, MapPin, User } from "lucide-react";
import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Suspense } from "react";
import { SectionHeader } from "@/components/shell/section-header";
import { Badge } from "@/components/ui/badge";
import { Button, buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Select } from "@/components/ui/field";
import { loadDayClasses, readDate, todaySeoul } from "@/lib/attendance";
import { cn } from "@/lib/cn";
import type { SearchParams } from "@/lib/pagination";
import { createClient } from "@/lib/supabase/server";
import { addDays, attendanceRate, formatLongDay, MARKS } from "@/lib/teaching";

export const metadata: Metadata = { title: "Take Attendance · Attendance" };

export default function TakeAttendancePage({ searchParams }: PageProps<"/attendance">) {
  return (
    <div className="flex flex-col gap-5">
      <SectionHeader sectionSlug="attendance" title="Take Attendance" subtitle="Open a class and mark each student. Saved days can be corrected later; corrections are logged." />
      <Suspense fallback={<div className="h-[420px] animate-pulse rounded-md bg-gray-100" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Content({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [params, supabase] = await Promise.all([searchParams, createClient()]);
  const today = todaySeoul();
  const date = readDate(params);
  const future = date > today;
  const { meeting, others } = future ? { meeting: [], others: [] } : await loadDayClasses(supabase, date);
  const nav = "inline-flex size-11 items-center justify-center rounded-sm border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 md:size-9";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-2">
          <Link href={`/attendance?date=${addDays(date, -1)}`} className={nav} aria-label="Previous day" scroll={false}>
            <ChevronLeft aria-hidden="true" className="size-4" />
          </Link>
          <Form action="/attendance" scroll={false} className="flex items-center gap-2">
            <Input type="date" name="date" defaultValue={date} max={today} aria-label="Date" className="w-auto" />
            <Button type="submit" variant="secondary">
              Show
            </Button>
          </Form>
          {date < today ? (
            <Link href={`/attendance?date=${addDays(date, 1)}`} className={nav} aria-label="Next day" scroll={false}>
              <ChevronRight aria-hidden="true" className="size-4" />
            </Link>
          ) : (
            <span className={cn(nav, "cursor-not-allowed opacity-50")} aria-hidden="true">
              <ChevronRight className="size-4" />
            </span>
          )}
        </div>
        <p className="text-h3 text-gray-900">
          {formatLongDay(date)}
          {date === today ? <span className="ml-2 text-body font-normal text-gray-500">Today</span> : null}
        </p>
      </div>

      {future ? (
        <Card>
          <EmptyState
            icon={CalendarCheck}
            title="Attendance cannot be taken for a future date."
            action={
              <Link href="/attendance" className={buttonClass("secondary", "sm")}>
                Go to today
              </Link>
            }
          />
        </Card>
      ) : meeting.length === 0 ? (
        <Card>
          <EmptyState icon={CalendarCheck} title="No classes meet on this day. Pick another day, or open a class below." />
        </Card>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {meeting.map((c) => {
            const rate = attendanceRate(c.counts);
            return (
              <li key={c.id}>
                <Link
                  href={`/attendance/take?class=${c.id}&date=${date}`}
                  className="flex h-full flex-col gap-2 rounded-md border border-gray-200 bg-white p-4 shadow-sm transition-colors duration-150 hover:border-primary-600"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-medium text-gray-900">{c.name}</p>
                    {c.taken ? <Badge tone="success">Taken</Badge> : <Badge tone="warning">Not taken</Badge>}
                  </div>
                  <ul className="flex flex-col gap-1 text-small text-gray-600">
                    <li className="flex items-center gap-1.5">
                      <Clock aria-hidden="true" className="size-3.5 shrink-0" />
                      <span className="tabular">{c.slots.length ? c.slots.map((s) => `${s.starts_at}–${s.ends_at}`).join(", ") : "Not on the routine this day"}</span>
                    </li>
                    <li className="flex items-center gap-1.5">
                      <User aria-hidden="true" className="size-3.5 shrink-0" />
                      {c.teacher_name ?? "No teacher"}
                    </li>
                    <li className="flex items-center gap-1.5">
                      <MapPin aria-hidden="true" className="size-3.5 shrink-0" />
                      {c.room_name ?? "No room"}
                    </li>
                  </ul>
                  {c.taken ? (
                    <p className="mt-auto text-small text-gray-700">
                      {MARKS.map((m) => `${m.label} ${c.counts[m.value]}`).join(" · ")}
                      {rate !== null ? <span className="font-medium text-gray-900"> · {rate}%</span> : null}
                    </p>
                  ) : (
                    <span className="mt-auto text-small font-medium text-primary-600">Take attendance →</span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {!future && others.length ? (
        <Form action="/attendance/take" className="flex flex-col gap-2 rounded-md border border-gray-200 bg-white p-4 sm:flex-row sm:items-end">
          <input type="hidden" name="date" value={date} />
          <label className="flex flex-1 flex-col gap-1.5 text-body font-medium text-gray-700">
            A class not on the routine this day
            <Select name="class" required defaultValue="">
              <option value="" disabled>
                Choose a class
              </option>
              {others.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </Select>
          </label>
          <Button type="submit" variant="secondary">
            Open
          </Button>
        </Form>
      ) : null}
    </div>
  );
}
