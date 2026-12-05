"use client";

import { BarChart3, Table2 } from "lucide-react";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { formatWon } from "@/lib/format";

/** DESIGN.md chart palette, in its fixed order (validated; never reorder). */
export const CHART_COLORS = ["#257DE0", "#F47230", "#00B894", "#F2A600", "#EE7FAC", "#008A17", "#6A4CE2", "#EC4647"] as const;
/** Single-series charts use primary-600. */
/** Single-series charts use the brand primary (DESIGN.md §2). */
export const SINGLE_SERIES = "var(--color-primary-600)";

/** How values are written. A plain string, so Server Components can pass it. */
export type ChartUnit = "won" | "count";

const formatValue = (unit: ChartUnit, v: number) => (unit === "won" ? formatWon(v) : v.toLocaleString("en-US"));

export type ChartTable = { headers: string[]; rows: ReactNode[][]; numeric?: boolean[] };

/**
 * Chart card with a "View as table" switch (spec 12.4; DESIGN.md §11). The
 * table carries the same numbers as the chart.
 */
export function ChartCard({
  title,
  description,
  table,
  children,
}: {
  title: string;
  description?: string;
  table: ChartTable;
  children: ReactNode;
}) {
  const [asTable, setAsTable] = useState(false);
  const id = useId();
  return (
    <section aria-labelledby={`${id}-title`} className="flex flex-col rounded-md border border-gray-200 bg-white shadow-sm">
      <div className="flex items-start justify-between gap-3 border-b border-gray-200 px-4 py-3 md:px-5">
        <div className="min-w-0 flex-1">
          <h2 id={`${id}-title`} className="text-h3 text-gray-900">
            {title}
          </h2>
          {description ? <p className="mt-0.5 text-small text-gray-500">{description}</p> : null}
        </div>
        <button
          type="button"
          onClick={() => setAsTable((v) => !v)}
          aria-pressed={asTable}
          className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-sm px-2.5 text-body whitespace-nowrap text-gray-700 hover:bg-gray-100 md:h-8"
        >
          {asTable ? <BarChart3 aria-hidden="true" className="size-4" /> : <Table2 aria-hidden="true" className="size-4" />}
          {asTable ? "View as chart" : "View as table"}
        </button>
      </div>
      <div className="p-4 md:p-5">
        {asTable ? (
          <div className="relative overflow-x-auto">
            <table className="w-full border-collapse text-body">
              <caption className="sr-only">{title}</caption>
              <thead>
                <tr className="bg-gray-100">
                  {table.headers.map((h, i) => (
                    <th
                      key={h}
                      scope="col"
                      className={cn("h-9 px-3 text-left text-caption text-gray-600", table.numeric?.[i] && "text-right")}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.rows.map((row, r) => (
                  <tr key={r}>
                    {row.map((cell, c) => (
                      <td
                        key={c}
                        className={cn(
                          "h-10 border-t border-gray-200 px-3 text-gray-700",
                          table.numeric?.[c] && "text-right tabular",
                        )}
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          children
        )}
      </div>
    </section>
  );
}

function niceMax(value: number, unit: ChartUnit = "won"): number {
  // Whole counts get whole ticks (0, 1, 2, 3, 4 at least).
  if (unit === "count") return value <= 4 ? 4 : Math.ceil(value / 4) * 4;
  if (value <= 0) return 1;
  const pow = 10 ** Math.floor(Math.log10(value));
  const n = value / pow;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return step * pow;
}

/** "₩1.2M" / "₩350K" for axis ticks. */
function compactWon(v: number): string {
  if (v >= 1_000_000) return `₩${(v / 1_000_000).toFixed(v % 1_000_000 === 0 ? 0 : 1)}M`;
  if (v >= 1_000) return `₩${Math.round(v / 1_000)}K`;
  return `₩${v}`;
}

/**
 * Vertical grouped bars on one axis (same unit for every series). Legend above;
 * hover any bar for its exact value. Series take CHART_COLORS in order, so a
 * series keeps its color; Server Components cannot read the palette from this
 * client module, so the chart assigns it here. Drawn at its real width, so the
 * axis text stays 12px at any size.
 */
export function GroupedBarChart({
  categories,
  series,
  unit,
  height = 220,
  label,
}: {
  categories: string[];
  series: { name: string; values: number[] }[];
  unit: ChartUnit;
  height?: number;
  /** What the chart shows, for screen readers. Defaults to "<series> by month". */
  label?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(280, Math.round(entry.contentRect.width))));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  // One series needs no identity colour: it takes the brand colour, like the bar lists.
  const colored = series.map((s, i) => ({ ...s, color: series.length === 1 ? SINGLE_SERIES : CHART_COLORS[i % CHART_COLORS.length] }));
  const pad = { top: 8, right: 8, bottom: 26, left: unit === "count" ? 32 : 52 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const max = niceMax(Math.max(0, ...series.flatMap((s) => s.values)), unit);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max);
  const group = plotW / Math.max(1, categories.length);
  const gap = 2;
  // Every other month label when they would collide; the latest month always shows.
  const labelEvery = group < 36 ? 2 : 1;
  const barW = Math.max(3, Math.min(28, (group * 0.7 - gap * (series.length - 1)) / series.length));
  const y = (v: number) => pad.top + plotH - (v / max) * plotH;

  return (
    <div ref={box} className="flex flex-col gap-3">
      {series.length > 1 ? (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-small text-gray-700" aria-label="Legend">
          {colored.map((s) => (
            <li key={s.name} className="flex items-center gap-1.5">
              <span aria-hidden="true" className="size-2.5 rounded-[2px]" style={{ background: s.color }} />
              {s.name}
            </li>
          ))}
        </ul>
      ) : null}
      <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} className="block max-w-full" role="img" aria-label={`${label ?? `${series.map((s) => s.name).join(" and ")} by month`}. Use View as table for the numbers.`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.left} x2={width - pad.right} y1={y(t)} y2={y(t)} stroke="#e5e7eb" strokeWidth={1} />
            <text x={pad.left - 6} y={y(t)} textAnchor="end" dominantBaseline="middle" fontSize={12} fill="#6b7280">
              {unit === "won" ? compactWon(t) : t.toLocaleString("en-US")}
            </text>
          </g>
        ))}
        {categories.map((c, ci) => {
          const gx = pad.left + ci * group + (group - (barW * series.length + gap * (series.length - 1))) / 2;
          return (
            <g key={c}>
              {colored.map((s, si) => {
                const v = s.values[ci] ?? 0;
                const h = Math.max(0, pad.top + plotH - y(v));
                const x = gx + si * (barW + gap);
                const r = Math.min(4, barW / 2, h);
                const top = pad.top + plotH - h;
                // Rounded data end, square at the baseline.
                const d =
                  h <= 0
                    ? ""
                    : `M${x},${pad.top + plotH} V${top + r} Q${x},${top} ${x + r},${top} H${x + barW - r} Q${x + barW},${top} ${x + barW},${top + r} V${pad.top + plotH} Z`;
                return d ? (
                  <path key={s.name} d={d} fill={s.color} className="transition-opacity duration-150 hover:opacity-80">
                    <title>{`${c} · ${s.name}: ${formatValue(unit, v)}`}</title>
                  </path>
                ) : null;
              })}
              {(categories.length - 1 - ci) % labelEvery !== 0 ? null : (
                <text x={pad.left + ci * group + group / 2} y={height - 8} textAnchor="middle" fontSize={12} fill="#6b7280">
                  {c}
                </text>
              )}
            </g>
          );
        })}
        <line x1={pad.left} x2={width - pad.right} y1={pad.top + plotH} y2={pad.top + plotH} stroke="#d1d5db" strokeWidth={1} />
      </svg>
    </div>
  );
}

/** Horizontal bars, one series, value labels at the end of each bar. */
export function BarList({
  items,
  unit,
  color = SINGLE_SERIES,
  empty = "No data for this month.",
}: {
  items: { label: string; value: number; detail?: string }[];
  unit: ChartUnit;
  color?: string;
  empty?: string;
}) {
  const max = Math.max(0, ...items.map((i) => i.value));
  if (items.length === 0 || max === 0) return <p className="py-6 text-center text-body text-gray-600">{empty}</p>;
  return (
    <ul className="flex flex-col gap-3">
      {items.map((i) => (
        <li key={i.label} className="flex flex-col gap-1" title={`${i.label}: ${formatValue(unit, i.value)}${i.detail ? ` · ${i.detail}` : ""}`}>
          <div className="flex items-baseline justify-between gap-3 text-body">
            <span className="text-gray-700">{i.label}</span>
            <span className="text-gray-900 tabular">
              {formatValue(unit, i.value)}
              {i.detail ? <span className="ml-1.5 text-small text-gray-500">{i.detail}</span> : null}
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-gray-100">
            <div
              className="h-full rounded-full"
              style={{ width: `${i.value > 0 ? Math.max(2, (i.value / max) * 100) : 0}%`, background: color }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
