import type { BadgeTone } from "@/components/ui/badge";
import type { Database } from "@/lib/supabase/database.types";

export type BillStatus = "paid" | "partly_paid" | "unpaid" | "waived" | "scholarship";
export type AdmissionStatus = Database["public"]["Enums"]["admission_status"];
export type BillLineKind = Database["public"]["Enums"]["bill_line_kind"];

export const BILL_STATUS: Record<BillStatus, { label: string; tone: BadgeTone }> = {
  paid: { label: "Paid", tone: "success" },
  partly_paid: { label: "Partly paid", tone: "warning" },
  unpaid: { label: "Unpaid", tone: "danger" },
  waived: { label: "Waived", tone: "neutral" },
  scholarship: { label: "Scholarship (₩0)", tone: "accent" },
};

export function billStatus(value: string | null | undefined): { label: string; tone: BadgeTone } {
  return BILL_STATUS[(value ?? "unpaid") as BillStatus] ?? BILL_STATUS.unpaid;
}

/** How an enrollment's admission fee stands, for the Courses tab and reports (spec 8.11). */
export const ADMISSION_STATUS: Record<AdmissionStatus, { label: string; tone: BadgeTone }> = {
  not_charged: { label: "Not charged", tone: "neutral" },
  due: { label: "Due on the next bill", tone: "info" },
  billed: { label: "Billed", tone: "warning" },
  waived: { label: "Waived", tone: "neutral" },
};

export const LINE_KIND: Record<BillLineKind, string> = {
  course: "Course",
  admission: "Admission fee",
  transport: "Transport",
};

export type BillingSettings = {
  bill_day: number;
  payment_methods: string[];
  unpaid_reminder_days: number;
  receipt_prefix: string;
  family_size_limit: number;
};

export const DEFAULT_BILLING: BillingSettings = {
  bill_day: 1,
  payment_methods: ["Cash", "Bank deposit", "Bank transfer"],
  unpaid_reminder_days: 7,
  receipt_prefix: "DA",
  family_size_limit: 6,
};

/** Stored billing settings in their full shape, gaps filled with the defaults. */
export function toBilling(value: unknown): BillingSettings {
  const v = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const num = (x: unknown, d: number) => (typeof x === "number" && Number.isFinite(x) ? x : d);
  const methods = Array.isArray(v.payment_methods)
    ? v.payment_methods.filter((m): m is string => typeof m === "string" && m.trim() !== "")
    : [];
  return {
    bill_day: num(v.bill_day, DEFAULT_BILLING.bill_day),
    payment_methods: methods.length ? methods : DEFAULT_BILLING.payment_methods,
    unpaid_reminder_days: num(v.unpaid_reminder_days, DEFAULT_BILLING.unpaid_reminder_days),
    receipt_prefix: typeof v.receipt_prefix === "string" && v.receipt_prefix ? v.receipt_prefix : DEFAULT_BILLING.receipt_prefix,
    family_size_limit: num(v.family_size_limit, DEFAULT_BILLING.family_size_limit),
  };
}

/**
 * A won amount typed by an admin ("50,000", "₩50000", "50 000") as a whole
 * number, or null when it is not one. The server checks the range again.
 */
export function parseWon(input: string): number | null {
  const cleaned = input.replace(/[,\s₩]/g, "");
  if (!/^\d{1,9}$/.test(cleaned)) return null;
  return Number(cleaned);
}

/** "YYYY-MM-01" shifted by n months. */
export function addMonths(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-01`;
}

/** "2026-12-01" → "Dec 2026" (short, for tables). */
export function formatMonthShort(isoMonth: string): string {
  const [y, m] = isoMonth.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(y, m - 1, 1)),
  );
}

/** "2026-12" (as stored in payment_list.months) → "Dec 2026". */
export function formatYearMonth(ym: string): string {
  return formatMonthShort(`${ym}-01`);
}

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])-01$/;

/** The last `count` months up to `current`, newest first. */
export function recentMonths(current: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => addMonths(current, -i));
}

/** ?month=YYYY-MM from the URL as "YYYY-MM-01"; never later than `current`. */
export function readMonthParam(value: string | string[] | undefined, current: string): string {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw || !/^\d{4}-(0[1-9]|1[0-2])$/.test(raw)) return current;
  const month = `${raw}-01`;
  return month > current ? current : month;
}
