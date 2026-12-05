"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Select } from "@/components/ui/field";
import { formatMonthLong } from "@/lib/format";

/** Choose a month (kept in the URL as ?month=YYYY-MM; the newest month has no param). */
export function MonthPicker({ months, value, label = "Month" }: { months: string[]; value: string; label?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  return (
    <Select
      aria-label={label}
      value={value}
      className="md:w-48"
      onChange={(e) => {
        const next = new URLSearchParams(params.toString());
        next.delete("page");
        if (e.target.value === months[0]) next.delete("month");
        else next.set("month", e.target.value.slice(0, 7));
        const qs = next.toString();
        router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
      }}
    >
      {months.map((m) => (
        <option key={m} value={m}>
          {formatMonthLong(m)}
        </option>
      ))}
    </Select>
  );
}
