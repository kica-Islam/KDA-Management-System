import { BookOpen } from "lucide-react";
import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { loadCourses } from "@/lib/courses";
import { daysLabel, FUNDS, TEACHER_PREFS, timeLabel } from "@/lib/enrollment";
import { formatMonthLong, formatWon } from "@/lib/format";
import type { EnrollmentView, StudentProfile } from "@/lib/student-profile";
import { createClient } from "@/lib/supabase/server";
import { ProfileShell } from "../profile-shell";
import { AddCourseButton, CourseActions } from "./course-parts";

export const metadata: Metadata = { title: "Courses & Schedule · Student" };

export default function StudentCoursesPage({ params, searchParams }: PageProps<"/students/[id]/courses">) {
  return (
    <ProfileShell params={params} searchParams={searchParams} tab="courses">
      {({ profile }) => <Courses profile={profile} />}
    </ProfileShell>
  );
}

function StateBadge({ e, month }: { e: EnrollmentView; month: string }) {
  if (e.state === "not_started") return <Badge tone="info">Not started</Badge>;
  if (e.state === "ended") {
    return <Badge>{e.start_month ? `Ended ${formatMonthLong(e.end_month ?? month)}` : "Closed before starting"}</Badge>;
  }
  if (e.end_month) return <Badge tone="warning">Ends after {formatMonthLong(e.end_month)}</Badge>;
  return <Badge tone="success">Active since {formatMonthLong(e.start_month ?? month)}</Badge>;
}

async function Courses({ profile }: { profile: StudentProfile }) {
  const { student, enrollments, month } = profile;
  const supabase = await createClient();
  const [allCourses, activeCourses] = await Promise.all([
    loadCourses(supabase, { includeInactive: true }),
    loadCourses(supabase),
  ]);
  const current = enrollments.filter((e) => e.state !== "ended");
  const past = enrollments.filter((e) => e.state === "ended");
  const total = current.filter((e) => e.course_id).reduce((sum, e) => sum + e.fee.net, 0);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-body text-gray-700">
          {current.length === 0 ? (
            "No open course."
          ) : (
            <>
              {current.length} open {current.length === 1 ? "course" : "courses"} · monthly total{" "}
              <span className="font-semibold text-gray-900 tabular">{formatWon(total)}</span>
              <span className="text-small text-gray-500"> (this month&apos;s fees)</span>
            </>
          )}
        </p>
        <AddCourseButton studentId={student.id} courses={activeCourses} />
      </div>

      {current.length === 0 ? (
        <Card>
          <EmptyState icon={BookOpen} title="This student has no open course. Add one to start billing." />
        </Card>
      ) : (
        current.map((e) => <CourseCard key={e.id} e={e} month={month} studentId={student.id} courses={allCourses} />)
      )}

      {past.length > 0 ? (
        <section aria-labelledby="past-courses" className="flex flex-col gap-3">
          <h2 id="past-courses" className="text-h3 text-gray-900">
            Past courses
          </h2>
          {past.map((e) => (
            <CourseCard key={e.id} e={e} month={month} studentId={student.id} courses={allCourses} />
          ))}
        </section>
      ) : null}
    </div>
  );
}

function CourseCard({
  e,
  month,
  studentId,
  courses,
}: {
  e: EnrollmentView;
  month: string;
  studentId: string;
  courses: Awaited<ReturnType<typeof loadCourses>>;
}) {
  const ended = e.state === "ended";
  const discountLabel =
    e.fee.source === "agreed_fee"
      ? `Agreed fee${e.agreed_fee_fund ? ` · ${FUNDS[e.agreed_fee_fund]}` : ""}`
      : e.fee.source === "coupon"
        ? `Coupon ${e.fee.coupon_code ?? ""}${e.fee.fund ? ` · ${FUNDS[e.fee.fund]}` : ""}`
        : null;

  return (
    <Card className={ended ? "bg-gray-50" : undefined}>
      <div className="flex flex-col gap-4 p-4 md:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-h3 text-gray-900">
              {e.course_name ?? <span className="text-danger-text">Needs course</span>}
              {e.track_name ? <span className="font-normal text-gray-600"> · {e.track_name}</span> : null}
            </h3>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              <StateBadge e={e} month={month} />
              {e.coupon?.zakat_declared ? <Badge tone="violet">Zakat declared</Badge> : null}
            </div>
          </div>
          {e.course_id && !ended ? (
            <div className="text-right">
              <p className="text-h2 text-gray-900 tabular">{formatWon(e.fee.net)}</p>
              <p className="text-small text-gray-500">a month</p>
            </div>
          ) : null}
        </div>

        <div className="grid gap-x-6 gap-y-3 text-body sm:grid-cols-2 lg:grid-cols-4">
          <Fact label="Classes a week">{e.classes_per_week}</Fact>
          <Fact label="Preferred days">{daysLabel(e.preferred_days) || "—"}</Fact>
          <Fact label="Preferred time">{timeLabel(e.time_from, e.time_to) || "Any time"}</Fact>
          <Fact label="Teacher">{TEACHER_PREFS[e.teacher_pref]}</Fact>
        </div>

        {e.course_id && !ended ? (
          <dl className="grid gap-x-6 gap-y-1 rounded-sm bg-gray-50 px-3 py-2.5 text-small sm:grid-cols-3">
            <div className="flex justify-between gap-3 sm:block">
              <dt className="text-gray-500">Standard fee</dt>
              <dd className="text-gray-900 tabular">{formatWon(e.fee.standard_fee)}</dd>
            </div>
            <div className="flex justify-between gap-3 sm:block">
              <dt className="text-gray-500">Discount</dt>
              <dd className="text-gray-900 tabular">
                {e.fee.discount > 0 ? `−${formatWon(e.fee.discount)}` : "None"}
                {discountLabel ? <span className="block text-gray-600">{discountLabel}</span> : null}
              </dd>
            </div>
            <div className="flex justify-between gap-3 sm:block">
              <dt className="text-gray-500">Monthly fee</dt>
              <dd className="font-medium text-gray-900 tabular">{formatWon(e.fee.net)}</dd>
            </div>
          </dl>
        ) : null}

        {!ended ? (
          <CourseActions
            studentId={studentId}
            courses={courses}
            currentMonth={month}
            enrollment={{
              id: e.id,
              course_id: e.course_id,
              course_name: e.course_name,
              state: e.state,
              start_month: e.start_month,
              agreed_fee: e.agreed_fee,
              agreed_fee_fund: e.agreed_fee_fund,
              coupon_code: e.coupon?.code ?? null,
              defaults: {
                course_id: e.course_id,
                track_id: e.track_id,
                classes_per_week: e.classes_per_week,
                preferred_days: e.preferred_days,
                time_from: e.time_from?.slice(0, 5) ?? null,
                time_to: e.time_to?.slice(0, 5) ?? null,
                teacher_pref: e.teacher_pref,
              },
            }}
          />
        ) : null}
      </div>
    </Card>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-small text-gray-500">{label}</p>
      <p className="text-gray-900">{children}</p>
    </div>
  );
}
