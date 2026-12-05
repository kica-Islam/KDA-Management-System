import { connection } from "next/server";
import { adminEmails, appLink, schoolInfo } from "@/lib/email/admin-mail";
import { sendEmail } from "@/lib/email/send";
import { adminAlertEmail, dailySummaryEmail, unpaidReminderEmail } from "@/lib/email/templates";
import { hasBearer } from "@/lib/bearer";
import { serverEnv } from "@/lib/env.server";
import { formatDate, formatMonthLong, formatWon } from "@/lib/format";
import { createAdminClient } from "@/lib/supabase/admin";

type Summary = {
  date: string;
  new: boolean;
  quiet: boolean;
  new_24h: number;
  new_month: number;
  pending: number;
  review: number;
  payments_today: number;
  collected_today: number;
  collected_month: number;
  outstanding: number;
  attendance_missing: number;
  absence_alerts: number;
  unpaid_alerts: number;
};

type JobResult = {
  date: string;
  attendance_missing: { new: boolean; classes: { class: string; starts_at: string }[] };
  absences: { student: string; student_no: number; class: string; count: number; since: string; phone: string | null }[];
  unpaid: { student: string; student_no: number; month: string; balance: number; email: string | null; guardian: string | null }[];
  summary: Summary;
  email: { attendance_missing: boolean; absence_streak: boolean; unpaid_month: boolean; unpaid_family: boolean; daily_summary: boolean };
};

const day = (iso: string) => formatDate(`${iso}T12:00:00+09:00`);

/**
 * Vercel Cron (vercel.json), every evening at 21:00 Seoul (12:00 UTC; Hobby
 * runs it within that hour). The database raises each alert once and says what
 * is new; this route emails what the Settings → Notifications switches allow.
 * Safe to run again: nothing new means no email.
 */
export async function GET(request: Request) {
  // Never run at build time: this route needs the request and server secrets.
  await connection();
  if (!hasBearer(request, serverEnv().CRON_SECRET)) {
    return Response.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }
  const { data, error } = await createAdminClient().rpc("run_evening_job", {});
  if (error) {
    console.error("[cron:evening]", error.code, error.message);
    return Response.json({ ok: false, error: "Evening job failed" }, { status: 500 });
  }
  const job = data as unknown as JobResult;
  const sent = await sendJobEmails(job);
  return Response.json({
    ok: true,
    date: job.date,
    attendance_missing: job.attendance_missing.classes.length,
    absences: job.absences.length,
    unpaid: job.unpaid.length,
    summary: job.summary.new,
    emails: sent,
  });
}

async function sendJobEmails(job: JobResult): Promise<number> {
  const wantAdmins =
    (job.email.attendance_missing && job.attendance_missing.new) ||
    (job.email.absence_streak && job.absences.length > 0) ||
    (job.email.unpaid_month && job.unpaid.length > 0) ||
    (job.email.daily_summary && job.summary.new);
  const wantFamilies = job.email.unpaid_family && job.unpaid.some((u) => u.email);
  if (!wantAdmins && !wantFamilies) return 0;

  const [school, admins] = await Promise.all([schoolInfo(), wantAdmins ? adminEmails() : Promise.resolve([])]);
  let count = 0;
  const toAdmins = async (mail: { subject: string; html: string; text: string }) => {
    if (admins.length === 0) return;
    const { sent } = await sendEmail({ to: admins, ...mail });
    if (sent) count++;
  };

  if (job.email.attendance_missing && job.attendance_missing.new) {
    const classes = job.attendance_missing.classes;
    await toAdmins(
      adminAlertEmail(
        {
          title: `Attendance not taken today for ${classes.length} ${classes.length === 1 ? "class" : "classes"}`,
          intro: `These classes were on the routine for ${day(job.date)} and have no attendance yet.`,
          rows: classes.map((c) => [c.starts_at, c.class]),
          link: appLink(`/attendance?date=${job.date}`),
        },
        school,
      ),
    );
  }

  if (job.email.absence_streak && job.absences.length > 0) {
    await toAdmins(
      adminAlertEmail(
        {
          title: `${job.absences.length} ${job.absences.length === 1 ? "student" : "students"} absent several classes in a row`,
          intro: "Please call these families.",
          rows: job.absences.map((a) => [`#${a.student_no} ${a.student}`, `${a.count} in a row in ${a.class}, since ${day(a.since)}`]),
          link: appLink("/attendance/alerts"),
        },
        school,
      ),
    );
  }

  if (job.email.unpaid_month && job.unpaid.length > 0) {
    await toAdmins(
      adminAlertEmail(
        {
          title: `${job.unpaid.length} ${job.unpaid.length === 1 ? "month is" : "months are"} still unpaid`,
          intro: "These months passed the reminder days in Settings → Billing.",
          rows: job.unpaid.map((u) => [`#${u.student_no} ${u.student}`, `${formatMonthLong(u.month)} · ${formatWon(u.balance)}`]),
          link: appLink("/billing/unpaid-months"),
        },
        school,
      ),
    );
  }

  if (job.email.daily_summary && job.summary.new) {
    const s = job.summary;
    await toAdmins(
      dailySummaryEmail(
        {
          date: day(s.date),
          quiet: s.quiet,
          new24h: s.new_24h,
          newMonth: s.new_month,
          awaitingReview: s.pending + s.review,
          paymentsToday: s.payments_today,
          collectedToday: s.collected_today,
          collectedMonth: s.collected_month,
          outstanding: s.outstanding,
          attendanceMissing: s.attendance_missing,
          absenceAlerts: s.absence_alerts,
          unpaidAlerts: s.unpaid_alerts,
        },
        school,
        appLink("/dashboard"),
      ),
    );
  }

  if (wantFamilies) {
    for (const u of job.unpaid) {
      if (!u.email) continue;
      const mail = unpaidReminderEmail(
        { studentName: u.student, guardian: u.guardian, month: formatMonthLong(u.month), balance: u.balance },
        school,
      );
      const { sent } = await sendEmail({ to: [u.email], ...mail, replyTo: school.email || undefined });
      if (sent) count++;
    }
  }
  return count;
}
