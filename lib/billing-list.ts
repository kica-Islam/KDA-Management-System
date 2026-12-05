import type { SearchParams } from "@/lib/pagination";
import { searchTerm } from "@/lib/students";

/** Status pills of the Student Billing list (spec 8.9, plus the 8.11 transport flag). */
export const BILLING_PILLS = [
  { value: "", label: "All" },
  { value: "needs_course", label: "Needs course" },
  { value: "active", label: "Active" },
  { value: "unpaid", label: "Unpaid this month" },
  { value: "owes", label: "Owes earlier months" },
  { value: "scholarship", label: "Scholarship" },
  { value: "stopped", label: "Stopped" },
  { value: "transport", label: "Transport fee not set" },
] as const;

export type BillingPill = (typeof BILLING_PILLS)[number]["value"];
export type BillingFilters = { q: string; show: BillingPill };

function one(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
}

export function readBillingFilters(params: SearchParams): BillingFilters {
  const show = one(params.show);
  return {
    q: one(params.q).slice(0, 80),
    show: (BILLING_PILLS.some((p) => p.value === show) ? show : "") as BillingPill,
  };
}

type Query = {
  eq(column: string, value: unknown): Query;
  is(column: string, value: null): Query;
  not(column: string, op: string, value: unknown): Query;
  or(filters: string): Query;
  in(column: string, values: unknown[]): Query;
  gt(column: string, value: unknown): Query;
  ilike(column: string, pattern: string): Query;
};

/**
 * Apply a pill and the search to a student_billing query. "All" means every
 * student with something to do with billing: on billing, a bill, money owed,
 * or a course still to choose. Archived students are left out.
 */
export function applyBillingFilters<Q>(query: Q, f: Pick<BillingFilters, "show"> & { q?: string }): Q {
  let q = (query as unknown as Query).is("archived_at", null);
  switch (f.show) {
    case "needs_course":
      q = q.eq("needs_course", true);
      break;
    case "active":
      q = q.eq("on_billing", true).eq("stopped", false);
      break;
    case "unpaid":
      q = q.in("bill_status", ["unpaid", "partly_paid"]);
      break;
    case "owes":
      q = q.gt("owed_months", 0);
      break;
    case "scholarship":
      q = q.eq("scholarship", true);
      break;
    case "stopped":
      q = q.not("billing_stops_after", "is", null);
      break;
    case "transport":
      q = q.eq("transport_fee_not_set", true);
      break;
    default:
      q = q.or("on_billing.is.true,needs_course.is.true,owed_months.gt.0,bill_id.not.is.null");
  }
  const term = f.q ? searchTerm(f.q) : null;
  if (term) q = q.ilike("search_text", `%${term}%`);
  return q as unknown as Q;
}
