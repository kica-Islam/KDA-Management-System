import type { NextRequest } from "next/server";
import { findCurrentAdmin } from "@/lib/auth";
import { FUND_LABEL, ledgerTotals, loadLedger, readLedgerFilters, REASON_LABEL } from "@/lib/discounts";
import { type Cell, fileResponse, fileStamp, toCsv, toXlsx } from "@/lib/export";
import { rangeLabel, readRange, yearStart } from "@/lib/period";
import { currentMonth } from "@/lib/student-profile";
import { createClient } from "@/lib/supabase/server";

const HEADERS = [
  "Month",
  "Student ID",
  "Student",
  "Guardian",
  "Course",
  "Discount kind",
  "Coupon",
  "Fund",
  "Standard fee (KRW)",
  "Discount (KRW)",
  "Charged (KRW)",
];

/** The discount ledger for a range of months (spec 9.3), with the fund totals. Admins only. */
export async function GET(request: NextRequest) {
  if (!(await findCurrentAdmin())) return new Response("Not signed in.", { status: 401 });
  const sp = Object.fromEntries(request.nextUrl.searchParams.entries());
  const format = sp.format === "csv" ? "csv" : "xlsx";
  const current = currentMonth();
  const range = readRange(sp, current, yearStart(current));
  const supabase = await createClient();
  const rows = await loadLedger(supabase, range, readLedgerFilters(sp));
  const t = ledgerTotals(rows);

  const cells: Cell[][] = rows.map((r) => [
    r.month.slice(0, 7),
    r.student_no,
    r.full_name,
    r.guardian_name,
    r.course_name + (r.track_name ? ` · ${r.track_name}` : ""),
    REASON_LABEL[r.reason] ?? r.reason,
    r.coupon_code,
    FUND_LABEL[r.fund],
    r.standard_amount,
    r.amount,
    r.charged_amount,
  ]);
  cells.push([null, null, "Total", null, null, null, null, null, null, t.total, null]);

  const name = `discount-ledger-${range.from.slice(0, 7)}-to-${range.to.slice(0, 7)}-${fileStamp()}`;
  if (format === "csv") return fileResponse(toCsv(HEADERS, cells), `${name}.csv`, "csv");
  return fileResponse(
    toXlsx([
      {
        name: "Totals",
        headers: ["Period", "Zakat (KRW)", "Special (KRW)", "No fund set (KRW)", "Total (KRW)", "Students"],
        rows: [[rangeLabel(range), t.zakat, t.special, t.notSet, t.total, t.students]],
        widths: [24, 14, 14, 16, 14, 10],
      },
      { name: "Ledger", headers: HEADERS, rows: cells, widths: [9, 10, 24, 20, 22, 14, 22, 12, 16, 14, 14] },
    ]),
    `${name}.xlsx`,
    "xlsx",
  );
}
