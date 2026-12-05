import { ArrowLeft, ChartColumn, Printer } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import Link from "next/link";
import { notFound } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import { BillStatusBadge, MethodBadge } from "@/components/billing/badges";
import { PrintButton } from "@/components/billing/receipt-toolbar";
import { SectionHeader } from "@/components/shell/section-header";
import { ButtonLink } from "@/components/ui/button";
import { type Column, DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { ExportButton } from "@/components/ui/export-button";
import { KpiCard, KpiGrid } from "@/components/ui/kpi-card";
import { MonthRangePicker } from "@/components/ui/month-range";
import { Pager } from "@/components/ui/pager";
import { addMonths, formatMonthShort } from "@/lib/billing";
import { cn } from "@/lib/cn";
import { formatDate, formatDateTime, formatWon } from "@/lib/format";
import { readPage, type SearchParams, withParams } from "@/lib/pagination";
import { type MonthRange, rangeLabel, rangeOptions, readRange, yearStart } from "@/lib/period";
import { type CellValue, cellText, findReport, type ReportColumn, type ReportDef, type ReportRow, type ReportTable } from "@/lib/reports";
import { currentMonth } from "@/lib/student-profile";
import { createClient } from "@/lib/supabase/server";

/** A billing report (spec 10): period, headline numbers, tables, export and a printable view. */
export function ReportPage({ slug, searchParams }: { slug: string; searchParams: Promise<SearchParams> }) {
  const def = findReport(slug);
  if (!def) notFound();
  return (
    <Suspense fallback={<div className="h-[640px] animate-pulse rounded-md bg-gray-100" />}>
      <Report def={def} searchParams={searchParams} />
    </Suspense>
  );
}

function rangeFor(def: ReportDef, params: SearchParams, current: string): MonthRange {
  const start = def.defaultFrom === "year" ? yearStart(current) : def.defaultFrom === "two_years" ? addMonths(current, -23) : current;
  return readRange(params, current, start);
}

async function Report({ def, searchParams }: { def: ReportDef; searchParams: Promise<SearchParams> }) {
  const [params, supabase] = await Promise.all([searchParams, createClient()]);
  const current = currentMonth();
  const range = rangeFor(def, params, current);
  const data = await def.load(supabase, range, current);
  const print = (Array.isArray(params.view) ? params.view[0] : params.view) === "print";
  const base = def.slug ? `/reports/${def.slug}` : "/reports";
  const periodParams = def.snapshot ? {} : { from: range.from.slice(0, 7), to: range.to.slice(0, 7) };
  const exportHref = `/reports/export${withParams({ report: def.slug || "students", ...periodParams }, {})}`;
  const printHref = `${base}${withParams({ ...periodParams, view: "print" }, {})}`;
  const period = def.snapshot ? `As of ${formatDate(new Date())}` : rangeLabel(range);

  if (print) {
    return (
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <Link
            href={`${base}${withParams(periodParams, {})}`}
            className="-ml-2 inline-flex h-9 items-center gap-1.5 rounded-sm px-2 text-body text-gray-600 hover:bg-gray-100 hover:text-gray-900"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            Back to the report
          </Link>
          <PrintButton />
        </div>
        <header className="flex items-start gap-3 border-b border-gray-200 pb-3">
          <Logo size={48} preload />
          <div className="min-w-0">
            <p className="text-small text-gray-500">Darul-Arqam Islamic School &amp; Culture Center · Report</p>
            <h1 className="text-h1 text-gray-900">{def.title}</h1>
            <p className="text-small text-gray-600">
              {period} · printed {formatDateTime(new Date())}
            </p>
          </div>
        </header>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {data.kpis.map((k) => (
            <div key={k.label} className="rounded-sm border border-gray-200 px-3 py-2">
              <dt className="text-small text-gray-500">{k.label}</dt>
              <dd className="text-h3 text-gray-900 tabular">{k.value}</dd>
              {k.detail ? <dd className="text-small text-gray-500">{k.detail}</dd> : null}
            </div>
          ))}
        </dl>
        {data.tables.map((t) => (
          <PrintTable key={t.id} table={t} />
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <SectionHeader
        sectionSlug="reports"
        title={def.title}
        subtitle={def.subtitle}
        actions={
          <>
            <ButtonLink href={printHref}>
              <Printer aria-hidden="true" className="size-4" />
              Printable view
            </ButtonLink>
            <ExportButton href={exportHref} />
          </>
        }
      />
      {def.snapshot ? (
        <p className="text-small text-gray-500">{period}. This report shows the state today, so it has no period.</p>
      ) : (
        <MonthRangePicker months={rangeOptions(current)} from={range.from} to={range.to} />
      )}
      <KpiGrid>
        {data.kpis.map((k) => (
          <KpiCard key={k.label} compact icon={ChartColumn} label={k.label} value={k.value} detail={k.detail} tone={k.alert ? "alert" : "default"} />
        ))}
      </KpiGrid>
      {data.tables.map((t) => (
        <ScreenTable key={t.id} table={t} params={params} />
      ))}
    </div>
  );
}

function render(col: ReportColumn, row: ReportRow): ReactNode {
  const v: CellValue = row[col.key] ?? null;
  if (v === null || v === undefined || v === "") return <span className="text-gray-400">—</span>;
  switch (col.kind) {
    case "won":
      return <span className="tabular">{formatWon(Number(v))}</span>;
    case "int":
      return <span className="tabular">{String(v)}</span>;
    case "percent":
      return <span className="tabular">{v}%</span>;
    case "month":
      return <span className="whitespace-nowrap">{/^\d{4}-\d{2}/.test(String(v)) ? formatMonthShort(String(v)) : String(v)}</span>;
    case "date":
      return <span className="whitespace-nowrap tabular">{/^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? formatDate(`${v}T12:00:00+09:00`) : String(v)}</span>;
    case "bill_status":
      return <BillStatusBadge status={String(v)} />;
    case "method":
      return <MethodBadge method={String(v)} />;
    case "student":
      return row._href ? (
        <Link href={row._href} className="font-medium text-gray-900 hover:text-primary-700 hover:underline">
          {String(v)}
        </Link>
      ) : (
        <span className="font-medium text-gray-900">{String(v)}</span>
      );
    default:
      return String(v);
  }
}

const numeric = (c: ReportColumn) => c.kind === "won" || c.kind === "int" || c.kind === "percent";
/** A totals or print cell: won formatted, percent with its sign. */
const plain = (c: ReportColumn, v: CellValue | undefined) =>
  v === undefined || v === null ? "" : c.kind === "won" ? formatWon(Number(v)) : c.kind === "percent" ? `${v}%` : String(v);

function ScreenTable({ table, params }: { table: ReportTable; params: SearchParams }) {
  const page = readPage(params);
  const rows = table.paged ? table.rows.slice(page.from, page.to + 1) : table.rows;
  const withTotals = table.totals && table.rows.length > 0 && (!table.paged || page.to + 1 >= table.rows.length) ? [...rows, { ...table.totals, _total: true }] : rows;
  const columns: Column<ReportRow & { _total?: boolean }>[] = table.columns.map((c) => ({
    key: c.key,
    header: c.label,
    align: numeric(c) ? "right" : "left",
    cell: (r) =>
      r._total ? (
        <span className="font-semibold text-gray-900">
          {plain(c, r[c.key])}
        </span>
      ) : (
        <span className={cn(r._muted && "text-gray-400 line-through")}>{render(c, r)}</span>
      ),
  }));
  return (
    <section aria-labelledby={`${table.id}-heading`} className="flex flex-col gap-2">
      <div>
        <h2 id={`${table.id}-heading`} className="text-h3 text-gray-900">
          {table.title}
        </h2>
        {table.description ? <p className="text-small text-gray-500">{table.description}</p> : null}
      </div>
      <DataTable
        caption={table.title}
        columns={columns}
        rows={withTotals}
        rowKey={(r) => (r._total ? "total" : `${r._href ?? ""}|${table.columns.map((c) => String(r[c.key] ?? "")).join("|")}`)}
        footer={table.paged && table.rows.length > 10 ? <Pager state={page} total={table.rows.length} params={params} /> : undefined}
        empty={<EmptyState icon={ChartColumn} title={table.empty} />}
      />
    </section>
  );
}

function PrintTable({ table }: { table: ReportTable }) {
  return (
    <section className="flex flex-col gap-1.5 break-inside-avoid-page">
      <h2 className="text-h3 text-gray-900">{table.title}</h2>
      {table.rows.length === 0 ? (
        <p className="text-small text-gray-500">{table.empty}</p>
      ) : (
        <div className="relative overflow-x-auto print:overflow-visible">
          <table className="w-full border-collapse text-small">
            <thead>
              <tr className="border-b border-gray-300">
                {table.columns.map((c) => (
                  <th key={c.key} scope="col" className={cn("px-1.5 py-1 font-medium text-gray-600", numeric(c) ? "text-right" : "text-left")}>
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...table.rows, ...(table.totals && table.rows.length > 0 ? [table.totals] : [])].map((r, i) => (
                <tr key={i} className={cn("border-b border-gray-100", i === table.rows.length && "font-semibold", r._muted && "text-gray-400")}>
                  {table.columns.map((c) => {
                    const v = cellText(c, r[c.key] ?? null);
                    return (
                      <td key={c.key} className={cn("px-1.5 py-1 align-top", numeric(c) ? "text-right tabular" : "text-left")}>
                        {plain(c, v)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
