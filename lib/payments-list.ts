import { addMonths } from "@/lib/billing";
import type { SearchParams } from "@/lib/pagination";

export type PaymentFilters = {
  q: string;
  kind: "" | "payment" | "refund";
  state: "" | "active" | "voided";
  method: string;
  /** "YYYY-MM-01" or "" for every month. */
  month: string;
};

function one(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
}

export function readPaymentFilters(params: SearchParams): PaymentFilters {
  const kind = one(params.kind);
  const state = one(params.state);
  const month = one(params.month);
  return {
    q: one(params.q).slice(0, 80),
    kind: kind === "payment" || kind === "refund" ? kind : "",
    state: state === "active" || state === "voided" ? state : "",
    method: one(params.method).slice(0, 60),
    month: /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? `${month}-01` : "",
  };
}

type Query = {
  eq(column: string, value: unknown): Query;
  is(column: string, value: null): Query;
  not(column: string, op: string, value: unknown): Query;
  gte(column: string, value: unknown): Query;
  lt(column: string, value: unknown): Query;
  ilike(column: string, pattern: string): Query;
};

/** Apply the receipt filters to a payment_list query. */
export function applyPaymentFilters<Q>(query: Q, f: PaymentFilters): Q {
  let q = query as unknown as Query;
  if (f.kind) q = q.eq("kind", f.kind);
  if (f.state === "active") q = q.is("voided_at", null);
  if (f.state === "voided") q = q.not("voided_at", "is", null);
  if (f.method) q = q.eq("method", f.method);
  if (f.month) q = q.gte("paid_on", f.month).lt("paid_on", addMonths(f.month, 1));
  const term = f.q.replace(/[%*,()"\\]/g, " ").trim().toLowerCase().replace(/^#/, "");
  if (term) q = q.ilike("search_text", `%${term}%`);
  return q as unknown as Q;
}
