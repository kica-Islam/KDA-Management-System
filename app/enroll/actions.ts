"use server";

import { after } from "next/server";
import { z } from "zod";
import { type ActionResult, dbErrorMessage, fail, ok } from "@/lib/action-result";
import { loadPublicFormData } from "@/lib/courses";
import { adminNoticeEmail, confirmationEmail, type SchoolInfo } from "@/lib/email/templates";
import { sendEmail } from "@/lib/email/send";
import {
  type CourseInput,
  daysLabel,
  GENDERS,
  parseEnrollment,
  QURAN_LEVELS,
  readForm,
  REFERRALS,
  type StudentInput,
  TEACHER_PREFS,
  timeLabel,
} from "@/lib/enrollment";
import { serverEnv } from "@/lib/env.server";
import { formatDate, formatWon } from "@/lib/format";
import {
  claimSubmit,
  clientIp,
  countRecent,
  finishSubmit,
  guardReady,
  hmac,
  LIMITS,
  recordHit,
  releaseSubmit,
} from "@/lib/guard";
import { formatPhone } from "@/lib/phone";
import type { Json } from "@/lib/supabase/database.types";
import { toNotificationSettings } from "@/lib/notification-settings";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyTurnstile } from "@/lib/turnstile";

const UNAVAILABLE = "Online enrollment is not available right now. Please call the school to enroll.";

export type Quote = {
  standard_fee: number;
  discount: number;
  monthly_fee: number;
  admission_fee: number;
  first_payment: number;
  coupon: { code: string; kind: "percent" | "fixed"; value: number; fund: "zakat" | "special"; occasion: string } | null;
};

/** What the success screen shows; also stored for 30 minutes so a retry gets the same answer. */
export type Receipt = {
  studentName: string;
  course: string;
  classesPerWeek: number;
  days: string;
  time: string;
  teacherPref: string;
  standardFee: number;
  monthlyFee: number;
  admissionFee: number;
  firstPayment: number;
  admissionIncludes: string[];
  couponApplied: boolean;
  transport: boolean;
};

export type SubmitResult = ActionResult<Receipt> & { resetCaptcha?: boolean };

// ---------------------------------------------------------------------------
// Coupon check (rate-limited, display only: the submission recalculates)
// ---------------------------------------------------------------------------
const couponInput = z.object({
  course_id: z.uuid(),
  code: z.string().trim().min(3).max(40),
});

export async function checkCoupon(courseId: string, code: string): Promise<ActionResult<Quote>> {
  if (!guardReady()) return fail(UNAVAILABLE);
  const parsed = couponInput.safeParse({ course_id: courseId, code });
  if (!parsed.success) return fail("Choose a course, then enter the coupon code.");

  const ipHash = hmac(`ip:${await clientIp()}`);
  if ((await countRecent("coupon_ip", ipHash)) >= LIMITS.couponPerIp) {
    return fail("Too many coupon checks from this connection. Please try again in an hour.");
  }
  await recordHit("coupon_ip", ipHash);

  const { data, error } = await createAdminClient().rpc("quote_enrollment", {
    p_course_id: parsed.data.course_id,
    p_coupon_code: parsed.data.code,
  });
  if (error || !data) return fail("The coupon could not be checked. Please try again.");
  const quote = data as Record<string, unknown>;
  if (quote.coupon_error) return fail(String(quote.coupon_message ?? "This coupon cannot be used."));
  return ok(quote as unknown as Quote);
}

// ---------------------------------------------------------------------------
// Submission
// ---------------------------------------------------------------------------
export async function submitEnrollment(_prev: SubmitResult | null, formData: FormData): Promise<SubmitResult> {
  if (!guardReady()) return fail(UNAVAILABLE);
  const data = await loadPublicFormData();
  if (!data.form.open) return fail("Enrollment is closed at the moment. Please contact the school.");

  const raw = readForm(formData);

  // Honeypot: a filled hidden field means a bot. Answer like a success, save nothing.
  if (String(raw.homepage_url ?? "").trim() !== "") {
    const course = data.courses.find((c) => c.id === raw.course_id);
    return ok(fakeReceipt(raw, course?.name ?? "", data.admission.includes));
  }

  const parsed = parseEnrollment(raw, "public", data.courses);
  if (!parsed.ok) return { ...fail("Please check the highlighted fields.", parsed.fieldErrors), resetCaptcha: false };
  const { student, course } = parsed.data;

  const couponCode = String(raw.coupon_code ?? "").trim() || null;
  const zakatDeclared = raw.zakat_declared === "yes";

  const submitId = String(raw.submit_id ?? "");
  if (!z.uuid().safeParse(submitId).success) return fail("Please reload the page and send the form again.");
  const submitHash = hmac(`submit:${submitId}`);

  const claim = await claimSubmit(submitHash);
  if (claim.state === "done") return ok(claim.response as unknown as Receipt);
  if (claim.state === "in_progress") return fail("Your form is already being sent. Please wait a moment.");

  try {
    const ip = await clientIp();
    const human = await verifyTurnstile(String(raw["cf-turnstile-response"] ?? ""), ip, submitId);
    if (!human) {
      await releaseSubmit(submitHash);
      return { ...fail("We could not confirm the form was sent by a person. Please try again."), resetCaptcha: true };
    }

    const ipHash = hmac(`ip:${ip}`);
    const emailHash = hmac(`email:${student.email}`);
    const [byIp, byEmail] = await Promise.all([
      countRecent("rate_ip", ipHash),
      countRecent("rate_email", emailHash),
    ]);
    if (byIp >= LIMITS.submitPerIp || byEmail >= LIMITS.submitPerEmail) {
      await releaseSubmit(submitHash);
      return {
        ...fail("Too many applications were sent in the last hour. Please try again later or call the school."),
        resetCaptcha: true,
      };
    }

    const db = createAdminClient();
    const { data: result, error } = await db.rpc("submit_enrollment", {
      p: { ...student, ...course, zakat_declared: zakatDeclared } as unknown as Json,
      p_coupon_code: couponCode as string,
    });
    if (error || !result) {
      await releaseSubmit(submitHash);
      const message = dbErrorMessage(error);
      if (error?.hint?.startsWith("coupon_")) {
        return { ...fail(message, { coupon_code: message }), resetCaptcha: true };
      }
      if (message.includes("Zakat")) return { ...fail(message, { zakat_declared: message }), resetCaptcha: true };
      return { ...fail(message), resetCaptcha: true };
    }

    await Promise.all([recordHit("rate_ip", ipHash), recordHit("rate_email", emailHash)]);

    const outcome = result as {
      outcome: string;
      student_id: string;
      student_no: number;
      admission_fee_due: boolean;
      coupon_applied: boolean;
      quote: Quote;
    };
    const courseRow = data.courses.find((c) => c.id === course.course_id);
    const trackRow = courseRow?.tracks.find((t) => t.id === course.track_id);
    const courseName = [courseRow?.name, trackRow?.name].filter(Boolean).join(" · ");
    const admissionFee = outcome.admission_fee_due ? outcome.quote.admission_fee : 0;

    const receipt: Receipt = {
      studentName: `${student.first_name} ${student.last_name}`,
      course: courseName,
      classesPerWeek: course.classes_per_week,
      days: daysLabel(course.preferred_days),
      time: timeLabel(course.time_from, course.time_to),
      teacherPref: TEACHER_PREFS[course.teacher_pref],
      standardFee: outcome.quote.standard_fee,
      monthlyFee: outcome.quote.monthly_fee,
      admissionFee,
      firstPayment: admissionFee + outcome.quote.monthly_fee,
      admissionIncludes: data.admission.includes,
      couponApplied: outcome.coupon_applied,
      transport: student.needs_transport,
    };
    await finishSubmit(submitHash, receipt as unknown as Json);

    const school: SchoolInfo = {
      name: data.organization.name,
      phone: data.organization.phone,
      email: data.organization.email,
      website: data.organization.website,
    };
    after(() => sendSubmissionEmails({ receipt, student, course, courseName, outcome, school, couponCode }));

    return ok(receipt);
  } catch (error) {
    await releaseSubmit(submitHash);
    console.error("[enroll] submission failed", error instanceof Error ? error.message : "unknown");
    return { ...fail("Something went wrong while sending the form. Please try again."), resetCaptcha: true };
  }
}

function fakeReceipt(raw: Record<string, string | string[]>, course: string, includes: string[]): Receipt {
  return {
    studentName: `${String(raw.first_name ?? "").slice(0, 60)} ${String(raw.last_name ?? "").slice(0, 60)}`.trim(),
    course,
    classesPerWeek: Number(raw.classes_per_week) || 1,
    days: "—",
    time: "Any time",
    teacherPref: "No preference",
    standardFee: 0,
    monthlyFee: 0,
    admissionFee: 0,
    firstPayment: 0,
    admissionIncludes: includes,
    couponApplied: false,
    transport: false,
  };
}

const OUTCOME_HEADLINE: Record<string, string> = {
  new: "New application",
  updated: "Re-enrollment matched an existing record",
  reenrolled: "Re-enrollment",
  second_course: "Returning student, new course",
};

async function sendSubmissionEmails(args: {
  receipt: Receipt;
  student: StudentInput;
  course: CourseInput;
  courseName: string;
  outcome: { outcome: string; student_id: string; student_no: number };
  school: SchoolInfo;
  couponCode: string | null;
}) {
  const { receipt, student, course, courseName, outcome, school, couponCode } = args;

  const confirmation = confirmationEmail(
    {
      studentName: receipt.studentName,
      course: courseName,
      classesPerWeek: receipt.classesPerWeek,
      days: receipt.days,
      time: receipt.time,
      teacherPref: receipt.teacherPref,
      monthlyFee: receipt.monthlyFee,
      standardFee: receipt.standardFee,
      admissionFee: receipt.admissionFee,
      admissionIncludes: receipt.admissionIncludes.join(" and ").toLowerCase() || "books and a school bag",
      couponApplied: receipt.couponApplied,
      transport: receipt.transport,
      outcome: outcome.outcome,
    },
    school,
  );
  await sendEmail({ to: [student.email], ...confirmation, replyTo: school.email || undefined });

  // Admin email only when Settings → Notifications allows it (Applications → Email).
  const db = createAdminClient();
  const { data: setting } = await db.from("settings").select("value").eq("key", "notifications").maybeSingle();
  if (!toNotificationSettings(setting?.value).events.applications.email) return;
  const { data: admins } = await db.from("profiles").select("email").eq("status", "active");
  const appUrl = serverEnv().APP_URL;
  const notice = adminNoticeEmail(
    {
      headline: `${OUTCOME_HEADLINE[outcome.outcome] ?? "New application"}: ${receipt.studentName} — ${courseName}`,
      profileUrl: appUrl ? `${appUrl.replace(/\/$/, "")}/students/${outcome.student_id}` : null,
      rows: [
        ["Student ID", `#${outcome.student_no}`],
        ["Student", receipt.studentName],
        ["Date of birth", student.date_of_birth ? formatDate(`${student.date_of_birth}T00:00:00+09:00`) : "—"],
        ["Gender", student.gender ? GENDERS[student.gender] : "—"],
        ["Country of origin", student.country_of_origin ?? "—"],
        ["Languages", student.languages.join(", ") || "—"],
        ["Qur'an level", student.quran_level ? QURAN_LEVELS[student.quran_level] : "—"],
        ["Memorized", student.memorized ?? "—"],
        ["Guardian", student.guardian_name ?? "—"],
        ["Email", student.email],
        ["Phone / WhatsApp", formatPhone(student.phone)],
        ["Address", student.address ?? "—"],
        ["Course", courseName],
        ["Classes per week", String(course.classes_per_week)],
        ["Preferred days", receipt.days],
        ["Preferred time", receipt.time],
        ["Teacher preference", receipt.teacherPref],
        ["Already a student?", student.existing_student ? "Yes" : "No"],
        ["Needs transport?", student.needs_transport ? "Yes" : "No"],
        [
          "How they heard",
          student.referral === "other" ? `Other: ${student.referral_other ?? ""}` : student.referral ? REFERRALS[student.referral] : "—",
        ],
        ["Scholarship coupon", couponCode ?? "None"],
        ["Monthly tuition", formatWon(receipt.monthlyFee)],
        ["Admission fee", receipt.admissionFee > 0 ? formatWon(receipt.admissionFee) : "Not charged"],
      ],
    },
    school,
  );
  await sendEmail({ to: (admins ?? []).map((a) => a.email), ...notice });
}
