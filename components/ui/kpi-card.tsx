import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * KPI card (DESIGN.md §8): icon on a 36px primary-100 square, number in
 * `display`, label in `small`, optional detail line. Lay out with KpiGrid.
 */
export function KpiCard({
  icon: Icon,
  label,
  value,
  detail,
  tone = "default",
  compact,
}: {
  icon: LucideIcon;
  label: string;
  value: ReactNode;
  detail?: ReactNode;
  /** "alert" colors the value when it needs attention (e.g. money owed). */
  tone?: "default" | "alert";
  /** Smaller number, for KPI rows inside a tab. */
  compact?: boolean;
}) {
  return (
    <div className="flex items-start gap-3 rounded-md border border-gray-200 bg-white p-4 shadow-sm">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-sm bg-primary-100 text-primary-700">
        <Icon aria-hidden="true" className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="text-small text-gray-600">{label}</p>
        <p
          className={cn(
            "tabular",
            compact ? "text-h2" : "text-display",
            tone === "alert" ? "text-danger-text" : "text-gray-900",
          )}
        >
          {value}
        </p>
        {detail ? <p className="mt-0.5 text-small text-gray-500">{detail}</p> : null}
      </div>
    </div>
  );
}

/** 4 per row on xl, 2 on md, 1 on mobile. */
export function KpiGrid({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("grid gap-4 md:grid-cols-2 xl:grid-cols-4", className)}>{children}</div>;
}
