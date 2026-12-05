import { TriangleAlert } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/cn";
import type { Weekday } from "@/lib/enrollment";
import { DAY_ORDER, dayLong, dayShort } from "@/lib/teaching";

export type TimetableItem = {
  key: string;
  day: Weekday;
  starts_at: string;
  ends_at: string;
  title: string;
  href?: string;
  lines: string[];
  /** Shown as warnings, e.g. "Teacher booked twice". */
  flags?: string[];
};

/**
 * Weekly timetable, days × time (spec 7.2). Rows are the distinct time ranges in
 * use, columns the days with classes. On phones it becomes a list per day; in
 * print the table is always used.
 */
export function WeekTimetable({ items, caption, allDays = false }: { items: TimetableItem[]; caption: string; allDays?: boolean }) {
  const days = DAY_ORDER.filter((d) => allDays || items.some((i) => i.day === d));
  const ranges = Array.from(new Set(items.map((i) => `${i.starts_at}|${i.ends_at}`))).sort();
  const at = (day: Weekday, range: string) =>
    items.filter((i) => i.day === day && `${i.starts_at}|${i.ends_at}` === range).sort((a, b) => a.title.localeCompare(b.title));

  return (
    <>
      <div className="hidden overflow-x-auto rounded-md border border-gray-200 bg-white md:block print:block print:overflow-visible print:border-gray-400">
        <table className="w-full border-collapse text-body">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className="border-b border-gray-200 bg-gray-50 text-left print:border-gray-400">
              <th scope="col" className="w-28 px-3 py-2 text-caption font-medium text-gray-600">
                Time
              </th>
              {days.map((d) => (
                <th key={d} scope="col" className="min-w-40 border-l border-gray-200 px-3 py-2 text-caption font-medium text-gray-700 print:border-gray-400">
                  {dayLong(d)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ranges.map((range) => {
              const [start, end] = range.split("|");
              return (
                <tr key={range} className="border-b border-gray-200 align-top last:border-0 print:break-inside-avoid print:border-gray-400">
                  <th scope="row" className="px-3 py-2 text-left font-medium whitespace-nowrap text-gray-900 tabular">
                    {start}–{end}
                  </th>
                  {days.map((d) => (
                    <td key={d} className="border-l border-gray-200 p-1.5 print:border-gray-400">
                      <div className="flex flex-col gap-1.5">
                        {at(d, range).map((i) => (
                          <Block key={i.key} item={i} />
                        ))}
                      </div>
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex flex-col gap-4 md:hidden print:hidden">
        {days.map((d) => {
          const list = items.filter((i) => i.day === d).sort((a, b) => a.starts_at.localeCompare(b.starts_at) || a.title.localeCompare(b.title));
          return (
            <section key={d} aria-label={dayLong(d)} className="flex flex-col gap-1.5">
              <h3 className="text-h3 text-gray-900">{dayLong(d)}</h3>
              {list.length ? (
                list.map((i) => <Block key={i.key} item={i} showTime />)
              ) : (
                <p className="text-small text-gray-500">No classes.</p>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}

function Block({ item, showTime }: { item: TimetableItem; showTime?: boolean }) {
  const flagged = Boolean(item.flags?.length);
  return (
    <div
      className={cn(
        "rounded-sm border-l-2 px-2.5 py-1.5 print:border print:border-l-4",
        flagged ? "border-danger-text bg-danger-bg print:border-gray-500" : "border-primary-600 bg-primary-50 print:border-gray-400",
      )}
    >
      {showTime ? (
        <p className="text-small font-medium text-gray-700 tabular">
          {dayShort(item.day)} {item.starts_at}–{item.ends_at}
        </p>
      ) : null}
      {item.href ? (
        <Link href={item.href} className="font-medium text-gray-900 hover:text-primary-700 hover:underline print:no-underline">
          {item.title}
        </Link>
      ) : (
        <p className="font-medium text-gray-900">{item.title}</p>
      )}
      {item.lines.filter(Boolean).map((l, n) => (
        <p key={n} className="text-small text-gray-600">
          {l}
        </p>
      ))}
      {item.flags?.map((f) => (
        <p key={f} className="mt-0.5 flex items-center gap-1 text-small font-medium text-danger-text">
          <TriangleAlert aria-hidden="true" className="size-3.5 shrink-0" />
          {f}
        </p>
      ))}
    </div>
  );
}
