import { z } from "zod";
import { ageOn, parseIsoDate } from "./age";
import { toE164 } from "./phone";

// ---------------------------------------------------------------------------
// Field options (spec 4.2). Values match the database enums.
// ---------------------------------------------------------------------------
export const WEEKDAYS = [
  { value: "sat", label: "Saturday", short: "Sat" },
  { value: "sun", label: "Sunday", short: "Sun" },
  { value: "mon", label: "Monday", short: "Mon" },
  { value: "tue", label: "Tuesday", short: "Tue" },
  { value: "wed", label: "Wednesday", short: "Wed" },
  { value: "thu", label: "Thursday", short: "Thu" },
  { value: "fri", label: "Friday", short: "Fri" },
] as const;
export type Weekday = (typeof WEEKDAYS)[number]["value"];
const WEEKDAY_VALUES = WEEKDAYS.map((d) => d.value) as [Weekday, ...Weekday[]];

export const LANGUAGES = ["English", "Arabic", "Urdu", "Bengali", "Korean"] as const;

export const GENDERS = { male: "Male", female: "Female" } as const;
export const QURAN_LEVELS = { beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced" } as const;
export const TEACHER_PREFS = { none: "No preference", male: "Male teacher", female: "Female teacher" } as const;
export const REFERRALS = {
  facebook: "Facebook",
  whatsapp: "WhatsApp",
  youtube: "YouTube",
  website: "Website",
  friend_family: "Friend or family",
  email: "Email",
  other: "Other",
} as const;
export const FUNDS = { zakat: "Zakat", special: "Special discount", not_set: "Not set" } as const;

export type Gender = keyof typeof GENDERS;
export type QuranLevel = keyof typeof QURAN_LEVELS;
export type TeacherPref = keyof typeof TEACHER_PREFS;
export type Referral = keyof typeof REFERRALS;
export type Fund = keyof typeof FUNDS;

export const MIN_AGE = 4;
export const MAX_AGE = 100;

export function daysLabel(days: readonly string[] | null | undefined): string {
  if (!days || days.length === 0) return "—";
  return WEEKDAYS.filter((d) => days.includes(d.value))
    .map((d) => d.short)
    .join(", ");
}

export function timeLabel(from: string | null | undefined, to: string | null | undefined): string {
  const f = from?.slice(0, 5);
  const t = to?.slice(0, 5);
  if (f && t) return `${f}–${t}`;
  if (f) return `From ${f}`;
  if (t) return `Until ${t}`;
  return "Any time";
}

// ---------------------------------------------------------------------------
// Raw form input
// ---------------------------------------------------------------------------
export type RawInput = Record<string, string | string[]>;
const MULTI = new Set(["languages", "preferred_days"]);

/** FormData → plain object; multi-value fields become arrays; date parts are joined. */
export function readForm(formData: FormData): RawInput {
  const out: RawInput = {};
  for (const key of new Set(formData.keys())) {
    if (MULTI.has(key)) out[key] = formData.getAll(key).map(String);
    else out[key] = String(formData.get(key) ?? "");
  }
  for (const key of MULTI) out[key] ??= [];
  if ("dob_year" in out || "dob_month" in out || "dob_day" in out) {
    out.date_of_birth = joinDate(String(out.dob_year ?? ""), String(out.dob_month ?? ""), String(out.dob_day ?? ""));
  }
  return out;
}

export function joinDate(y: string, m: string, d: string): string {
  if (!y && !m && !d) return "";
  return `${y.padStart(4, "0")}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
}

// ---------------------------------------------------------------------------
// Student details
// ---------------------------------------------------------------------------
export type StudentMode = "public" | "admin";

const text = (max: number) => z.string().trim().max(max, `Use ${max} characters or fewer.`);
const optionalText = (max: number) => text(max).transform((v) => (v === "" ? null : v));
const optionalEnum = <T extends readonly [string, ...string[]]>(values: T, message: string) =>
  z
    .union([z.literal(""), z.enum(values, { message })])
    .transform((v) => (v === "" ? null : (v as T[number])));

function keys<T extends Record<string, string>>(o: T) {
  return Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];
}

function studentSchema(mode: StudentMode) {
  const strict = mode === "public";
  return z
    .object({
      first_name: text(60).min(1, "Enter the first name."),
      last_name: text(60).min(1, "Enter the last name."),
      // Field-level checks run even when other fields fail, so every error shows at once.
      date_of_birth: z
        .string()
        .trim()
        .superRefine((d, ctx) => {
          if (d === "" || d === "0000-00-00") {
            if (strict) ctx.addIssue({ code: "custom", message: "Choose the date of birth." });
          } else if (!parseIsoDate(d)) {
            ctx.addIssue({ code: "custom", message: "Choose a real date." });
          } else {
            const age = ageOn(d);
            if (age === null || age < MIN_AGE || age > MAX_AGE) {
              ctx.addIssue({ code: "custom", message: `The student must be between ${MIN_AGE} and ${MAX_AGE} years old.` });
            }
          }
        }),
      gender: strict
        ? z.enum(keys(GENDERS), { message: "Choose the gender." })
        : optionalEnum(keys(GENDERS), "Choose the gender."),
      country_of_origin: strict ? text(80).min(1, "Choose the country of origin.") : optionalText(80),
      languages: z
        .array(z.enum(LANGUAGES, { message: "Choose from the list." }))
        .min(strict ? 1 : 0, "Choose at least one language."),
      quran_level: strict
        ? z.enum(keys(QURAN_LEVELS), { message: "Choose the reading level." })
        : optionalEnum(keys(QURAN_LEVELS), "Choose the reading level."),
      memorized: optionalText(500),
      guardian_name: optionalText(120),
      email: z
        .string()
        .trim()
        .toLowerCase()
        .pipe(z.email("Enter a valid email address.").max(254, "Use 254 characters or fewer.")),
      phone_country: z.string().trim(),
      phone_number: text(30).min(1, "Enter a phone or WhatsApp number."),
      address: optionalText(300),
      needs_transport: strict
        ? z.enum(["yes", "no"], { message: "Choose Yes or No." })
        : z.union([z.literal(""), z.enum(["yes", "no"])]).transform((v) => v || "no"),
      referral: strict
        ? z.enum(keys(REFERRALS), { message: "Tell us how you heard about us." })
        : optionalEnum(keys(REFERRALS), "Choose from the list."),
      referral_other: optionalText(120),
      existing_student: strict
        ? z.enum(["yes", "no"], { message: "Choose Yes or No." })
        : z.union([z.literal(""), z.enum(["yes", "no"])]).transform((v) => v || "yes"),
    })
    .superRefine((v, ctx) => {
      const age = v.date_of_birth && parseIsoDate(v.date_of_birth) ? ageOn(v.date_of_birth) : null;
      if (strict && age !== null && age < 18 && !v.guardian_name) {
        ctx.addIssue({
          code: "custom",
          path: ["guardian_name"],
          message: "A parent or guardian name is required for a student under 18.",
        });
      }
      if (v.needs_transport === "yes" && !v.address) {
        ctx.addIssue({
          code: "custom",
          path: ["address"],
          message: "Enter the full address so the school can plan transport.",
        });
      }
      if (v.referral === "other" && !v.referral_other) {
        ctx.addIssue({ code: "custom", path: ["referral_other"], message: "Tell us where you heard about us." });
      }
      if (!toE164(v.phone_number, v.phone_country)) {
        ctx.addIssue({
          code: "custom",
          path: ["phone_number"],
          message: "Enter a valid number for the chosen country.",
        });
      }
    })
    .transform((v) => ({
      first_name: v.first_name,
      last_name: v.last_name,
      date_of_birth: v.date_of_birth && v.date_of_birth !== "0000-00-00" ? v.date_of_birth : null,
      gender: v.gender,
      country_of_origin: v.country_of_origin,
      languages: Array.from(new Set(v.languages)),
      quran_level: v.quran_level,
      memorized: v.memorized,
      guardian_name: v.guardian_name,
      email: v.email,
      phone: toE164(v.phone_number, v.phone_country) as string,
      address: v.address,
      needs_transport: v.needs_transport === "yes",
      referral: v.referral,
      referral_other: v.referral === "other" ? v.referral_other : null,
      existing_student: v.existing_student === "yes",
    }));
}

export type StudentInput = z.output<ReturnType<typeof studentSchema>>;

// ---------------------------------------------------------------------------
// Course choice
// ---------------------------------------------------------------------------
export type CourseOption = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  monthly_fee: number;
  tracks: { id: string; name: string; min_classes_per_week: number | null }[];
};

const time = z
  .string()
  .trim()
  .refine((v) => v === "" || /^([01]\d|2[0-3]):[0-5]\d$/.test(v), "Use a time like 16:30.")
  .transform((v) => (v === "" ? null : v));

function courseSchema(mode: StudentMode, courses: CourseOption[]) {
  const strict = mode === "public";
  return z
    .object({
      course_id: z.string().trim().min(1, "Choose a course."),
      track_id: z.string().trim(),
      classes_per_week: z
        .string()
        .trim()
        .min(1, "Choose the number of classes a week.")
        .transform(Number)
        .pipe(z.number({ message: "Choose a number." }).int().min(1, "At least 1 class a week.").max(7, "At most 7 classes a week.")),
      preferred_days: z.array(z.enum(WEEKDAY_VALUES, { message: "Choose days from the list." })),
      time_from: time,
      time_to: time,
      teacher_pref: strict
        ? z.enum(keys(TEACHER_PREFS), { message: "Choose a teacher preference." })
        : z.union([z.literal(""), z.enum(keys(TEACHER_PREFS))]).transform((v) => v || "none"),
    })
    .superRefine((v, ctx) => {
      const course = courses.find((c) => c.id === v.course_id);
      if (!course) {
        ctx.addIssue({ code: "custom", path: ["course_id"], message: "Choose a course." });
        return;
      }
      const track = course.tracks.find((t) => t.id === v.track_id);
      if (course.tracks.length > 0 && !track) {
        ctx.addIssue({ code: "custom", path: ["track_id"], message: `Choose a ${course.name} track.` });
      }
      if (track?.min_classes_per_week && v.classes_per_week < track.min_classes_per_week) {
        ctx.addIssue({
          code: "custom",
          path: ["classes_per_week"],
          message: `${track.name} needs at least ${track.min_classes_per_week} classes a week.`,
        });
      }
      const days = new Set(v.preferred_days);
      if ((strict || days.size > 0) && days.size !== v.classes_per_week) {
        ctx.addIssue({
          code: "custom",
          path: ["preferred_days"],
          message: `Choose exactly ${v.classes_per_week} day${v.classes_per_week === 1 ? "" : "s"}, one for each class a week.`,
        });
      }
      if (v.time_from && v.time_to && v.time_to <= v.time_from) {
        ctx.addIssue({ code: "custom", path: ["time_to"], message: "The end time must be after the start time." });
      }
    })
    .transform((v) => ({
      course_id: v.course_id,
      track_id: v.track_id || null,
      classes_per_week: v.classes_per_week,
      preferred_days: WEEKDAY_VALUES.filter((d) => v.preferred_days.includes(d)),
      time_from: v.time_from,
      time_to: v.time_to,
      teacher_pref: v.teacher_pref,
    }));
}

export type CourseInput = z.output<ReturnType<typeof courseSchema>>;

// ---------------------------------------------------------------------------
// Parsing helpers that return field errors keyed by form field name
// ---------------------------------------------------------------------------
export type Parsed<T> = { ok: true; data: T } | { ok: false; fieldErrors: Record<string, string> };

function errorsOf(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "_form");
    out[key] ??= issue.message;
  }
  return out;
}

const STUDENT_KEYS = [
  "first_name",
  "last_name",
  "date_of_birth",
  "gender",
  "country_of_origin",
  "languages",
  "quran_level",
  "memorized",
  "guardian_name",
  "email",
  "phone_country",
  "phone_number",
  "address",
  "needs_transport",
  "referral",
  "referral_other",
  "existing_student",
] as const;

const COURSE_KEYS = [
  "course_id",
  "track_id",
  "classes_per_week",
  "preferred_days",
  "time_from",
  "time_to",
  "teacher_pref",
] as const;

function pick(raw: RawInput, keyList: readonly string[]) {
  const out: Record<string, string | string[]> = {};
  for (const k of keyList) out[k] = raw[k] ?? (MULTI.has(k) ? [] : "");
  return out;
}

export function parseStudent(raw: RawInput, mode: StudentMode): Parsed<StudentInput> {
  const result = studentSchema(mode).safeParse(pick(raw, STUDENT_KEYS));
  return result.success ? { ok: true, data: result.data } : { ok: false, fieldErrors: errorsOf(result.error) };
}

export function parseCourse(raw: RawInput, mode: StudentMode, courses: CourseOption[]): Parsed<CourseInput> {
  const result = courseSchema(mode, courses).safeParse(pick(raw, COURSE_KEYS));
  return result.success ? { ok: true, data: result.data } : { ok: false, fieldErrors: errorsOf(result.error) };
}

/** Both parts together, all errors at once. */
export function parseEnrollment(
  raw: RawInput,
  mode: StudentMode,
  courses: CourseOption[],
): Parsed<{ student: StudentInput; course: CourseInput }> {
  const student = parseStudent(raw, mode);
  const course = parseCourse(raw, mode, courses);
  if (student.ok && course.ok) return { ok: true, data: { student: student.data, course: course.data } };
  return {
    ok: false,
    fieldErrors: { ...(student.ok ? {} : student.fieldErrors), ...(course.ok ? {} : course.fieldErrors) },
  };
}

export const agreedFeeSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s,₩]/g, ""))
  .refine((v) => v === "" || /^\d{1,8}$/.test(v), "Enter a whole number of won, e.g. 80000.")
  .transform((v) => (v === "" ? null : Number(v)))
  .refine((n) => n === null || n <= 10_000_000, "The amount cannot be more than ₩10,000,000.");
