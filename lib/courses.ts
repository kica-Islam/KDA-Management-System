import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import type { CourseOption } from "@/lib/enrollment";
import { type AdmissionFee, type Organization, toAdmissionFee, toOrganization } from "@/lib/settings";
import { createAdminClient } from "@/lib/supabase/admin";
import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>> | ReturnType<typeof createAdminClient>;

/** Active courses with their active tracks, in display order. */
export async function loadCourses(db: Client, { includeInactive = false } = {}): Promise<CourseOption[]> {
  let query = db
    .from("courses")
    .select("id, code, name, description, monthly_fee, is_active, sort_order, tracks(id, name, min_classes_per_week, is_active, sort_order)")
    .order("sort_order");
  if (!includeInactive) query = query.eq("is_active", true);
  const { data } = await query;
  return (data ?? []).map((c) => ({
    id: c.id,
    code: c.code,
    name: c.name,
    description: c.description,
    monthly_fee: c.monthly_fee,
    tracks: (c.tracks ?? [])
      .filter((t) => includeInactive || t.is_active)
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((t) => ({ id: t.id, name: t.name, min_classes_per_week: t.min_classes_per_week })),
  }));
}

export type EnrollmentFormSettings = {
  open: boolean;
  intro: string;
  scholarship_callout: string;
  success_message: string;
};

export type PublicFormData = {
  courses: (CourseOption & { fee_this_month: number })[];
  admission: AdmissionFee & { fee_this_month: number };
  organization: Organization;
  form: EnrollmentFormSettings;
  /** Korea time, for the birth-year list. */
  currentYear: number;
};

function toFormSettings(value: unknown): EnrollmentFormSettings {
  const v = (value ?? {}) as Partial<EnrollmentFormSettings>;
  return {
    open: v.open !== false,
    intro: typeof v.intro === "string" ? v.intro : "",
    scholarship_callout: typeof v.scholarship_callout === "string" ? v.scholarship_callout : "",
    success_message: typeof v.success_message === "string" ? v.success_message : "",
  };
}

export const ENROLL_FORM_TAG = "enroll-form";

/**
 * Everything the public form shows, read with the server-only key (anonymous
 * visitors have no database access). Cached; fee, course and organization
 * changes revalidate the tag. Fees shown are the ones in force this month.
 */
export async function loadPublicFormData(): Promise<PublicFormData> {
  "use cache";
  cacheTag(ENROLL_FORM_TAG);
  cacheLife("hours");

  const db = createAdminClient();
  const month = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit" })
    .format(new Date())
    .concat("-01");

  const [courses, settings] = await Promise.all([
    loadCourses(db),
    db.from("settings").select("key, value").in("key", ["organization", "admission_fee", "enrollment_form"]),
  ]);
  const byKey = new Map((settings.data ?? []).map((s) => [s.key, s.value]));

  const fees = await Promise.all(
    courses.map((c) => db.rpc("fee_for_month", { p_fee_type: "tuition", p_course_id: c.id, p_month: month })),
  );
  const admissionFee = await db.rpc("fee_for_month", {
    p_fee_type: "admission",
    p_course_id: null as unknown as string,
    p_month: month,
  });
  const admission = toAdmissionFee(byKey.get("admission_fee"));

  return {
    courses: courses.map((c, i) => ({ ...c, fee_this_month: fees[i].data ?? c.monthly_fee })),
    admission: { ...admission, fee_this_month: admissionFee.data ?? admission.amount },
    organization: toOrganization(byKey.get("organization")),
    form: toFormSettings(byKey.get("enrollment_form")),
    currentYear: Number(month.slice(0, 4)),
  };
}
