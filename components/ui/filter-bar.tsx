"use client";

import { Search, X } from "lucide-react";
import Form from "next/form";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { cn } from "@/lib/cn";
import { Input, Select } from "./field";

export type FilterSelect = {
  name: string;
  label: string;
  /** First option, meaning "no filter". */
  allLabel: string;
  options: { value: string; label: string }[];
  value: string;
};

/**
 * Search and filters kept in the URL (a GET form). Selects apply at once;
 * search applies on Enter. Changing a filter returns to page 1; the page size
 * is kept.
 */
export function FilterBar({
  searchName = "q",
  searchLabel,
  searchPlaceholder,
  searchValue,
  selects = [],
  keep = {},
  showSearch = true,
}: {
  searchName?: string;
  searchLabel: string;
  searchPlaceholder: string;
  searchValue: string;
  selects?: FilterSelect[];
  /** Other params to keep, e.g. { size: "20" }. */
  keep?: Record<string, string | undefined>;
  /** False for filter-only bars (searchLabel then names the form). */
  showSearch?: boolean;
}) {
  const pathname = usePathname();
  const formRef = useRef<HTMLFormElement>(null);
  const active = (showSearch && Boolean(searchValue)) || selects.some((s) => s.value);
  const keepEntries = Object.entries(keep).filter(([, v]) => v);
  const clearHref = keepEntries.length
    ? `${pathname}?${new URLSearchParams(keepEntries as [string, string][]).toString()}`
    : pathname;

  return (
    <Form
      ref={formRef}
      action={pathname}
      scroll={false}
      role="search"
      aria-label={searchLabel}
      className="flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center"
    >
      {keepEntries.map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {showSearch ? (
        <div className="relative md:w-72">
          <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gray-500" />
          <Input
            type="search"
            name={searchName}
            defaultValue={searchValue}
            placeholder={searchPlaceholder}
            aria-label={searchLabel}
            className="pl-9"
            enterKeyHint="search"
          />
        </div>
      ) : null}
      <div className="grid grid-cols-2 gap-2 md:flex md:flex-wrap">
        {selects.map((s) => (
          <Select
            key={s.name}
            name={s.name}
            aria-label={s.label}
            defaultValue={s.value}
            onChange={() => formRef.current?.requestSubmit()}
            className={cn("md:w-auto md:min-w-40", s.value && "border-primary-600 bg-primary-50")}
          >
            <option value="">{s.allLabel}</option>
            {s.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        ))}
      </div>
      {/* Lets Enter submit from the search box; hidden because selects submit on change. */}
      <button type="submit" className="sr-only">
        Search
      </button>
      {active ? (
        <Link
          href={clearHref}
          scroll={false}
          className="inline-flex h-10 items-center gap-1.5 self-start rounded-sm px-2.5 text-body text-gray-600 hover:bg-gray-100 hover:text-gray-900 md:h-9 md:self-auto"
        >
          <X aria-hidden="true" className="size-4" />
          Clear filters
        </Link>
      ) : null}
    </Form>
  );
}
