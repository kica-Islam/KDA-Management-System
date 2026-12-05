import { TIME_ZONE } from "./format";

export type YMD = { y: number; m: number; d: number };

/** Today's date in Asia/Seoul. */
export function seoulToday(now: Date = new Date()): YMD {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { y: get("year"), m: get("month"), d: get("day") };
}

export function toIsoDate({ y, m, d }: YMD): string {
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function parseIsoDate(value: string): YMD | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return { y, m, d };
}

function isLeap(y: number) {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

/** The birthday's month and day in a given year (29 Feb → 28 Feb outside leap years). */
function birthdayIn(dob: YMD, year: number): { m: number; d: number } {
  if (dob.m === 2 && dob.d === 29 && !isLeap(year)) return { m: 2, d: 28 };
  return { m: dob.m, d: dob.d };
}

/** Whole years of age on a date; the birthday counts from its day (29 Feb → 28 Feb). */
export function ageOn(dobIso: string, on: YMD = seoulToday()): number | null {
  const dob = parseIsoDate(dobIso);
  if (!dob) return null;
  const b = birthdayIn(dob, on.y);
  const hadBirthday = on.m > b.m || (on.m === b.m && on.d >= b.d);
  return on.y - dob.y - (hadBirthday ? 0 : 1);
}

/** Birthday today? Returns the age turned, or null. */
export function birthdayToday(dobIso: string | null | undefined, on: YMD = seoulToday()): number | null {
  if (!dobIso) return null;
  const dob = parseIsoDate(dobIso);
  if (!dob) return null;
  const b = birthdayIn(dob, on.y);
  return b.m === on.m && b.d === on.d ? on.y - dob.y : null;
}

/**
 * The next birthday on or after `on`: its date, days until it (0 = today) and
 * the age turned. 29 Feb birthdays fall on 28 Feb outside leap years.
 */
export function nextBirthday(dobIso: string | null | undefined, on: YMD = seoulToday()): { date: YMD; inDays: number; turns: number } | null {
  if (!dobIso) return null;
  const dob = parseIsoDate(dobIso);
  if (!dob) return null;
  const today = Date.UTC(on.y, on.m - 1, on.d);
  for (const year of [on.y, on.y + 1]) {
    const b = birthdayIn(dob, year);
    const t = Date.UTC(year, b.m - 1, b.d);
    if (t >= today) return { date: { y: year, m: b.m, d: b.d }, inDays: Math.round((t - today) / 86_400_000), turns: year - dob.y };
  }
  return null;
}
