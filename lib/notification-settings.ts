/**
 * Settings → Notifications (spec 11.2, 13). Client-safe: the form and the
 * server read the same event list. The database keeps the same keys
 * (private.notification_event, update_notification_settings).
 */
export type EventKey =
  | "applications"
  | "money_actions"
  | "unpaid_month"
  | "absence_streak"
  | "attendance_missing"
  | "daily_summary"
  | "backup";

export type Channels = { in_app: boolean; email: boolean };

export type EventDef = {
  key: EventKey;
  label: string;
  detail: string;
  who: string;
  /** False when the event has no email (it is shown as "—"). */
  email: boolean;
};

export const EVENTS: EventDef[] = [
  {
    key: "applications",
    label: "Applications from the website",
    detail: "New application, re-enrollment and needs review. The email has the full details. The family's confirmation email is always sent.",
    who: "Admins",
    email: true,
  },
  {
    key: "money_actions",
    label: "Billing stopped, scholarship ended, month waived, refund",
    detail: "Each one also stays in the audit log.",
    who: "Admins",
    email: false,
  },
  {
    key: "unpaid_month",
    label: "Month unpaid after the reminder days",
    detail: "Once per month and student, after the bill day plus the days set in Settings → Billing.",
    who: "Admins",
    email: true,
  },
  {
    key: "absence_streak",
    label: "Student absent several classes in a row",
    detail: "Once per run of absences, when it reaches the number below.",
    who: "Admins",
    email: true,
  },
  {
    key: "attendance_missing",
    label: "Attendance not taken for a class today",
    detail: "Classes on today's routine with students and no attendance by the evening check.",
    who: "Admins",
    email: true,
  },
  {
    key: "daily_summary",
    label: "Daily summary",
    detail: "Counts only, no personal details: registrations, payments, awaiting review, outstanding.",
    who: "Admins",
    email: true,
  },
  {
    key: "backup",
    label: "Backup failed or working again",
    detail: "Every failure, and the first success after a failure.",
    who: "Super Admins",
    email: true,
  },
];

export const DEFAULT_CHANNELS: Record<EventKey, Channels> = {
  applications: { in_app: true, email: true },
  money_actions: { in_app: true, email: false },
  unpaid_month: { in_app: true, email: false },
  absence_streak: { in_app: true, email: false },
  attendance_missing: { in_app: true, email: false },
  daily_summary: { in_app: true, email: true },
  backup: { in_app: true, email: true },
};

export const DEFAULT_BIRTHDAY_ADULT =
  "Assalamu alaikum {name}! Happy birthday from everyone at {school}. May Allah bless your new year with good health, beneficial knowledge and happiness.";
export const DEFAULT_BIRTHDAY_CHILD =
  "Assalamu alaikum {guardian}! Happy birthday to {name}, who turns {age} today. Everyone at {school} wishes {name} a blessed year full of learning and joy. May Allah protect and guide {name} always.";

/** The evening job's time (vercel.json). Hobby runs it within this hour. */
export const EVENING_JOB_TIME = "21:00";

export type NotificationSettings = {
  absence_threshold: number;
  unpaid_family_email: boolean;
  birthday_adult: string;
  birthday_child: string;
  events: Record<EventKey, Channels>;
};

export function toNotificationSettings(value: unknown): NotificationSettings {
  const v = (value ?? {}) as Record<string, unknown>;
  const events = (v.events ?? {}) as Record<string, Partial<Channels> | undefined>;
  const threshold = Number(v.absence_threshold);
  return {
    absence_threshold: Number.isInteger(threshold) && threshold >= 2 && threshold <= 20 ? threshold : 3,
    unpaid_family_email: v.unpaid_family_email === true,
    birthday_adult: typeof v.birthday_adult === "string" && v.birthday_adult ? v.birthday_adult : DEFAULT_BIRTHDAY_ADULT,
    birthday_child: typeof v.birthday_child === "string" && v.birthday_child ? v.birthday_child : DEFAULT_BIRTHDAY_CHILD,
    events: Object.fromEntries(
      EVENTS.map((e) => {
        const d = DEFAULT_CHANNELS[e.key];
        const got = events[e.key] ?? {};
        return [
          e.key,
          {
            in_app: typeof got.in_app === "boolean" ? got.in_app : d.in_app,
            email: e.email ? (typeof got.email === "boolean" ? got.email : d.email) : false,
          },
        ];
      }),
    ) as Record<EventKey, Channels>,
  };
}

export const BIRTHDAY_PLACEHOLDERS = ["{name}", "{age}", "{guardian}", "{school}"] as const;

/** Fill a birthday message. {guardian} falls back to "family" when no guardian is recorded. */
export function fillBirthdayMessage(
  template: string,
  values: { name: string; age: number; guardian: string | null; school: string },
): string {
  return template
    .replaceAll("{name}", values.name)
    .replaceAll("{age}", String(values.age))
    .replaceAll("{guardian}", values.guardian?.trim() || "family")
    .replaceAll("{school}", values.school);
}
