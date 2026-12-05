import type { NextRequest } from "next/server";
import { addMonths } from "@/lib/billing";
import { findCurrentAdmin } from "@/lib/auth";
import { type Cell, fileResponse, fileStamp, type Sheet, toCsv, toXlsx } from "@/lib/export";
import { readRange, yearStart } from "@/lib/period";
import { cellText, findReport, type ReportTable } from "@/lib/reports";
import { currentMonth } from "@/lib/student-profile";
import { createClient } from "@/lib/supabase/server";

function cells(table: ReportTable): Cell[][] {
  const rows = table.totals && table.rows.length > 0 ? [...table.rows, table.totals] : table.rows;
  return rows.map((r) => table.columns.map((c) => cellText(c, r[c.key] ?? null)));
}

const headers = (t: ReportTable) => t.columns.map((c) => (c.kind === "won" ? `${c.label} (KRW)` : c.label));

/**
 * CSV or Excel of a billing report (spec 10). Excel has one sheet per table;
 * CSV has the main table. Admins only; RLS applies to every query.
 */
export async function GET(request: NextRequest) {
  if (!(await findCurrentAdmin())) return new Response("Not signed in.", { status: 401 });
  const sp = Object.fromEntries(request.nextUrl.searchParams.entries());
  const slug = sp.report === "students" ? "" : (sp.report ?? "");
  const def = findReport(slug);
  if (!def) return new Response("Unknown report.", { status: 404 });
  const format = sp.format === "csv" ? "csv" : "xlsx";
  const current = currentMonth();
  const start = def.defaultFrom === "year" ? yearStart(current) : def.defaultFrom === "two_years" ? addMonths(current, -23) : current;
  const range = readRange(sp, current, start);

  const supabase = await createClient();
  const data = await def.load(supabase, range, current);
  const period = def.snapshot ? fileStamp() : `${range.from.slice(0, 7)}-to-${range.to.slice(0, 7)}`;
  const name = `report-${def.slug || "students"}-${period}`;

  if (format === "csv") {
    const main = data.tables.find((t) => t.paged) ?? data.tables[0];
    return fileResponse(toCsv(headers(main), cells(main)), `${name}.csv`, "csv");
  }
  const sheets: Sheet[] = [
    { name: "Summary", headers: ["Figure", "Value", "Note"], rows: data.kpis.map((k) => [k.label, k.value, k.detail ?? null]), widths: [30, 18, 36] },
    ...data.tables.map((t) => ({ name: t.title, headers: headers(t), rows: cells(t), widths: t.columns.map((c) => c.width ?? 14) })),
  ];
  return fileResponse(toXlsx(sheets), `${name}.xlsx`, "xlsx");
}
