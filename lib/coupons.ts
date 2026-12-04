import type { BadgeTone } from "@/components/ui/badge";
import { formatWon } from "@/lib/format";
import type { SearchParams } from "@/lib/pagination";

export type CouponStatus = "active" | "inactive" | "expired" | "used_up";
export type CouponKind = "percent" | "fixed";

export const COUPON_STATUSES: { value: CouponStatus; label: string; tone: BadgeTone }[] = [
  { value: "active", label: "Active", tone: "success" },
  { value: "inactive", label: "Inactive", tone: "neutral" },
  { value: "expired", label: "Expired", tone: "warning" },
  { value: "used_up", label: "Used up", tone: "info" },
];

export function couponStatusMeta(status: string) {
  return COUPON_STATUSES.find((s) => s.value === status) ?? COUPON_STATUSES[1];
}

/** "80%", "100% (full scholarship)" or "₩5,000". */
export function discountLabel(kind: CouponKind, value: number): string {
  if (kind === "fixed") return `${formatWon(value)} off`;
  return value === 100 ? "100% (full scholarship)" : `${value}% off`;
}

export const COUPON_FUNDS = { zakat: "Zakat", special: "Special discount" } as const;

export type CouponFilters = {
  q: string;
  status: CouponStatus | "";
  /** "all" = coupons for all courses; otherwise a course id. */
  course: string;
  fund: "zakat" | "special" | "";
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function one(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
}

export function readCouponFilters(params: SearchParams): CouponFilters {
  const status = one(params.status);
  const course = one(params.course);
  const fund = one(params.fund);
  return {
    q: one(params.q).slice(0, 80),
    status: COUPON_STATUSES.some((s) => s.value === status) ? (status as CouponStatus) : "",
    course: course === "all" || UUID.test(course) ? course : "",
    fund: fund === "zakat" || fund === "special" ? fund : "",
  };
}

type Query = {
  eq(column: string, value: unknown): Query;
  is(column: string, value: null): Query;
  ilike(column: string, pattern: string): Query;
};

export function applyCouponFilters<Q>(query: Q, f: CouponFilters): Q {
  let q = query as unknown as Query;
  if (f.status) q = q.eq("status", f.status);
  if (f.course === "all") q = q.is("course_id", null);
  else if (f.course) q = q.eq("course_id", f.course);
  if (f.fund) q = q.eq("fund", f.fund);
  const term = f.q.replace(/[%*,()"\\]/g, " ").trim().toLowerCase();
  if (term) q = q.ilike("search_text", `%${term}%`);
  return q as unknown as Q;
}
