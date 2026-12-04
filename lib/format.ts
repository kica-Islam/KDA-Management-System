export const TIME_ZONE = "Asia/Seoul";

const wonFormatter = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

/** ₩100,000 — won sign, thousands separator, no decimals. */
export function formatWon(amount: number): string {
  const sign = amount < 0 ? "−" : "";
  return `${sign}₩${wonFormatter.format(Math.abs(Math.round(amount)))}`;
}

/** 4 Dec 2026, in Asia/Seoul. */
export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: TIME_ZONE,
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(d);
}

/** 4 Dec 2026, 14:05, in Asia/Seoul. */
export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  const date = formatDate(d);
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
  return `${date}, ${time}`;
}

/** "2026-12-01" (a bill month) → "December 2026". */
export function formatMonthLong(isoMonth: string): string {
  const [y, m] = isoMonth.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(y, m - 1, 1)),
  );
}

/** First day of the next month in Asia/Seoul, as "YYYY-MM-01". */
export function nextBillingMonth(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const year = Number(parts.find((p) => p.type === "year")?.value);
  const month = Number(parts.find((p) => p.type === "month")?.value);
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  return `${nextYear}-${String(nextMonth).padStart(2, "0")}-01`;
}
