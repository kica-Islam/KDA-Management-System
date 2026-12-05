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
import { AdmissionControls, EndScholarshipButton } from "@/components/billing/student-controls";
import { AssignClassButton, type ClassChoice, RemoveFromClassButton } from "@/components/classes/assign";
import { type ClassRow, loadClasses } from "@/lib/classes";
import { formatDay, slotsLabel } from "@/lib/teaching";
import Link from "next/link";
import { type AdmissionFee, toAdmissionFee } from "@/lib/settings";
import { AdmissionKit } from "../overview-parts";
import { ProfileShell } from "../profile-shell";
import { AddCourseButton, CourseActions } from "./course-parts";

export const metadata: Metadata = { title: "Courses & Schedule · Student" };

export default function StudentCoursesPage({ params, searchParams }: PageProps<"/students/[id]/courses">) {
  return (
    <ProfileShell params={params} searchParams={searchParams} tab="courses">
      {({ profile, isSuperAdmin }) => <Courses profile={profile} isSuperAdmin={isSuperAdmin} />}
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

/** The admission fee of each enrollment: its bill line (if billed) and that bill's status. */
type InClass = { membershipId: string; joinedOn: string; cls: ClassRow };

type AdmissionInfo = { amount: number; billMonth: string | null; billStatus: string | null; waived: boolean };

async function Courses({ profile, isSuperAdmin }: { profile: StudentProfile; isSuperAdmin: boolean }) {
  const { student, enrollments, month } = profile;
  const supabase = await createClient();
  const ids = enrollments.map((e) => e.id);
  const [allCourses, activeCourses, { data: lines }, { data: admissionSetting }, allClasses, { data: memberships }] = await Promise.all([
    loadCourses(supabase, { includeInactive: true }),
    loadCourses(supabase),
    ids.length
      ? supabase.from("bill_lines").select("enrollment_id, amount, waived_at, bill_id").eq("kind", "admission").in("enrollment_id", ids)
      : Promise.resolve({ data: [] as never[] }),
    supabase.from("settings").select("value").eq("key", "admission_fee").maybeSingle(),
    loadClasses(supabase),
    supabase.from("class_students").select("id, enrollment_id, class_id, joined_on").eq("student_id", student.id).is("left_on", null),
  ]);
  const classById = new Map(allClasses.map((c) => [c.id, c]));
  const classesFor = (enrollmentId: string): InClass[] =>
    (memberships ?? [])
      .filter((m) => m.enrollment_id === enrollmentId && classById.has(m.class_id))
      .map((m) => ({ membershipId: m.id, joinedOn: m.joined_on, cls: classById.get(m.class_id) as ClassRow }));
  const choicesFor = (e: EnrollmentView): ClassChoice[] => {
    const inIds = new Set(classesFor(e.id).map((x) => x.cls.id));
    return allClasses
      .filter((c) => c.status === "active" && c.course_id === e.course_id && !inIds.has(c.id))
      .map((c) => ({
        id: c.id,
        name: c.name,
        detail: [c.track_name ?? "Any track", c.teacher_name ?? "No teacher", slotsLabel(c.slots)].join(" · "),
        members: c.members,
        capacity: c.capacity,
      }));
  };
  const billIds = (lines ?? []).map((l) => l.bill_id);
  const { data: bills } = billIds.length
    ? await supabase.from("bill_summary").select("id, bill_month, status").in("id", billIds)
    : { data: [] as { id: string | null; bill_month: string | null; status: string | null }[] };
  const admissionFee = toAdmissionFee(admissionSetting?.value);
  const admission = new Map<string, AdmissionInfo>(
    (lines ?? []).map((l) => {
      const bill = (bills ?? []).find((b) => b.id === l.bill_id);
      return [
        l.enrollment_id as string,
        { amount: l.amount, billMonth: bill?.bill_month ?? null, billStatus: bill?.status ?? null, waived: Boolean(l.waived_at) },
      ];
    }),
  );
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
        current.map((e) => (
          <CourseCard
            key={e.id}
            e={e}
            month={month}
            studentId={student.id}
            courses={allCourses}
            admission={admission.get(e.id) ?? null}
            admissionFee={admissionFee}
            isSuperAdmin={isSuperAdmin}
            studentName={`${student.first_name} ${student.last_name}`}
            inClasses={classesFor(e.id)}
            classChoices={choicesFor(e)}
          />
        ))
      )}

      {past.length > 0 ? (
        <section aria-labelledby="past-courses" className="flex flex-col gap-3">
          <h2 id="past-courses" className="text-h3 text-gray-900">
            Past courses
          </h2>
          {past.map((e) => (
            <CourseCard
              key={e.id}
              e={e}
              month={month}
              studentId={student.id}
              courses={allCourses}
              admission={admission.get(e.id) ?? null}
              admissionFee={admissionFee}
              isSuperAdmin={isSuperAdmin}
              studentName={`${student.first_name} ${student.last_name}`}
            inClasses={classesFor(e.id)}
              classChoices={choicesFor(e)}
            />
          ))}
        </section>
      ) : null}
    </div>
  );
}

function admissionBadge(e: EnrollmentView, info: AdmissionInfo | null, fee: number) {
  if (e.admission_status === "not_charged") return { label: "Not charged", tone: "neutral" as const, detail: null };
  if (e.admission_status === "due") return { label: "Due on the next bill", tone: "info" as const, detail: formatWon(fee) };
  if (e.admission_status === "waived") {
    return { label: "Waived", tone: "neutral" as const, detail: e.admission_waived_reason ?? null };
  }
  // Billed: paid or not follows the bill that holds the line.
  const month = info?.billMonth ? `on the ${formatMonthLong(info.billMonth)} bill` : null;
  const amount = info ? formatWon(info.amount) : null;
  const detail = [amount, month].filter(Boolean).join(" ") || null;
  if (info?.billStatus === "paid") return { label: "Paid", tone: "success" as const, detail };
  if (info?.billStatus === "waived") return { label: "Waived with the month", tone: "neutral" as const, detail };
  if (info?.billStatus === "partly_paid") return { label: "Partly paid", tone: "warning" as const, detail };
  return { label: "Unpaid", tone: "danger" as const, detail };
}

function CourseCard({
  e,
  month,
  studentId,
  courses,
  admission,
  admissionFee,
  isSuperAdmin,
  studentName,
  inClasses,
  classChoices,
}: {
  e: EnrollmentView;
  month: string;
  studentId: string;
  courses: Awaited<ReturnType<typeof loadCourses>>;
  admission: AdmissionInfo | null;
  admissionFee: AdmissionFee;
  isSuperAdmin: boolean;
  studentName: string;
  inClasses: InClass[];
  classChoices: ClassChoice[];
}) {
  const ended = e.state === "ended";
  const adm = admissionBadge(e, admission, admissionFee.amount);
  const fullScholarship = e.state === "active" && e.fee.standard_fee > 0 && e.fee.net === 0;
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
              {e.discount_ends_after ? (
                <Badge tone="warning">Scholarship ends after {formatMonthLong(e.discount_ends_after)}</Badge>
              ) : null}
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

        {e.course_id ? (
          <div className="grid gap-4 rounded-sm border border-gray-200 px-3 py-3 md:grid-cols-2 md:px-4">
            <div className="flex flex-col gap-2">
              <h4 className="text-caption text-gray-600">Admission fee</h4>
              <p className="flex flex-wrap items-center gap-2 text-body">
                <Badge tone={adm.tone}>{adm.label}</Badge>
                {adm.detail ? <span className="text-small text-gray-600 tabular">{adm.detail}</span> : null}
              </p>
              <AdmissionControls
                studentId={studentId}
                enrollmentId={e.id}
                courseName={e.course_name ?? "this course"}
                status={e.admission_status}
                billSettled={admission?.billStatus === "paid" || admission?.billStatus === "waived"}
                amount={admission?.amount ?? admissionFee.amount}
                isSuperAdmin={isSuperAdmin}
              />
            </div>
            <div className="flex flex-col gap-2">
              <h4 className="text-caption text-gray-600">
                Admission kit
                {admissionFee.includes.length ? (
                  <span className="font-normal text-gray-500"> · {admissionFee.includes.join(", ").toLowerCase()}</span>
                ) : null}
              </h4>
              <AdmissionKit
                studentId={studentId}
                enrollmentId={e.id}
                booksGivenOn={e.books_given_on}
                bagGivenOn={e.bag_given_on}
                includes={admissionFee.includes}
              />
            </div>
          </div>
        ) : null}

        {e.course_id && (!ended || inClasses.length) ? (
          <div className="flex flex-col gap-2 rounded-sm border border-gray-200 px-3 py-3 md:px-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-caption text-gray-600">{inClasses.length > 1 ? "Classes" : "Class"}</h4>
              {!ended ? <AssignClassButton enrollmentId={e.id} courseName={e.course_name ?? "course"} choices={classChoices} /> : null}
            </div>
            {inClasses.length ? (
              <ul className="flex flex-col divide-y divide-gray-100">
                {inClasses.map(({ membershipId, joinedOn, cls }) => (
                  <li key={membershipId} className="flex items-center justify-between gap-2 py-1.5">
                    <div className="min-w-0">
                      <Link href={`/classes/${cls.id}?from=${encodeURIComponent(`/students/${studentId}/courses`)}`} className="font-medium text-gray-900 hover:text-primary-700 hover:underline">
                        {cls.name}
                      </Link>
                      <p className="text-small text-gray-600">
                        {[cls.teacher_name ?? "No teacher", cls.room_name, slotsLabel(cls.slots)].filter(Boolean).join(" · ")}
                        <span className="text-gray-500"> · since {formatDay(joinedOn)}</span>
                      </p>
                    </div>
                    <RemoveFromClassButton membershipId={membershipId} studentName={studentName} className={cls.name} compact />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-small text-gray-600">Not in a class yet.</p>
            )}
          </div>
        ) : null}

        {fullScholarship && !e.discount_ends_after ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-sm bg-violet-bg px-3 py-2.5 text-small text-violet-text">
            <span>Full scholarship: this course is billed at ₩0 a month.</span>
            <EndScholarshipButton
              studentId={studentId}
              enrollmentId={e.id}
              courseName={e.course_name ?? "this course"}
              currentMonth={month}
              standardFee={e.fee.standard_fee}
            />
          </div>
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
