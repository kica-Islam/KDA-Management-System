import { addMonths, formatMonthShort } from "@/lib/billing";
import type { SearchParams } from "@/lib/pagination";

/** A range of whole months, both ends as "YYYY-MM-01" (from ≤ to). */
export type MonthRange = { from: string; to: string };

const YM = /^\d{4}-(0[1-9]|1[0-2])$/;

function one(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
}

/**
 * ?from=YYYY-MM&to=YYYY-MM from the URL. Missing ends default to the current
 * month (or `defaultFrom`); a reversed range is swapped; at most 60 months.
 */
export function readRange(
  params: SearchParams,
  current: string,
  defaultFrom: string = current,
  names: { from: string; to: string } = { from: "from", to: "to" },
): MonthRange {
  const f = one(params[names.from]);
  const t = one(params[names.to]);
  let from = YM.test(f) ? `${f}-01` : defaultFrom;
  let to = YM.test(t) ? `${t}-01` : current;
  if (from > to) [from, to] = [to, from];
  if (from < addMonths(to, -59)) from = addMonths(to, -59);
  return { from, to };
}

/** Months to offer in a range picker: newest first, a year ahead of nothing. */
export function rangeOptions(current: string, back = 36): string[] {
  return Array.from({ length: back }, (_, i) => addMonths(current, -i));
}

export function rangeLabel(r: MonthRange): string {
  return r.from === r.to ? formatMonthShort(r.from) : `${formatMonthShort(r.from)} – ${formatMonthShort(r.to)}`;
}

/** The last day of a month ("2026-12-01" → "2026-12-31"), for date filters. */
export function monthEnd(month: string): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m, 0));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

/** Every month from → to, oldest first. */
export function monthsIn(r: MonthRange): string[] {
  const out: string[] = [];
  for (let m = r.from; m <= r.to; m = addMonths(m, 1)) out.push(m);
  return out;
}

/** "2026-01" for the current year's January: the default start of year-to-date ranges. */
export function yearStart(current: string): string {
  return `${current.slice(0, 4)}-01-01`;
}
