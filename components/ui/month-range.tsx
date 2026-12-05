"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useId, useTransition } from "react";
import { formatMonthLong } from "@/lib/format";
import { Select } from "./field";
import { Spinner } from "./spinner";

/**
 * Choose a range of months, kept in the URL (?from=YYYY-MM&to=YYYY-MM by
 * default). Changing either end returns to page 1 and keeps other filters.
 */
export function MonthRangePicker({
  months,
  from,
  to,
  names = { from: "from", to: "to" },
  label = "Period",
}: {
  /** Newest first, as "YYYY-MM-01". */
  months: string[];
  from: string;
  to: string;
  names?: { from: string; to: string };
  label?: string;
}) {
  const id = useId();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  const go = (key: string, value: string) => {
    const next = new URLSearchParams(params.toString());
    next.delete("page");
    next.set(key, value.slice(0, 7));
    const other = key === names.from ? names.to : names.from;
    if (!next.get(other)) next.set(other, (key === names.from ? to : from).slice(0, 7));
    startTransition(() => router.push(`${pathname}?${next.toString()}`, { scroll: false }));
  };

  // Keep the chosen months selectable even when outside the offered list.
  const options = [...new Set([from, to, ...months])].sort().reverse();

  return (
    <fieldset className="flex flex-wrap items-center gap-2" aria-busy={pending || undefined}>
      <legend className="sr-only">{label}</legend>
      <label htmlFor={`${id}-from`} className="text-small text-gray-600">
        From
      </label>
      <div className="w-44">
        <Select id={`${id}-from`} value={from} onChange={(e) => go(names.from, e.target.value)}>
          {options.map((m) => (
            <option key={m} value={m}>
              {formatMonthLong(m)}
            </option>
          ))}
        </Select>
      </div>
      <label htmlFor={`${id}-to`} className="text-small text-gray-600">
        to
      </label>
      <div className="w-44">
        <Select id={`${id}-to`} value={to} onChange={(e) => go(names.to, e.target.value)}>
          {options.map((m) => (
            <option key={m} value={m}>
              {formatMonthLong(m)}
            </option>
          ))}
        </Select>
      </div>
      {pending ? <Spinner /> : null}
    </fieldset>
  );
}
