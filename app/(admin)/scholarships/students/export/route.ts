import type { NextRequest } from "next/server";
import { findCurrentAdmin } from "@/lib/auth";
import { FUND_LABEL, groupStudents, loadLedger, readLedgerFilters } from "@/lib/discounts";
import { type Cell, fileResponse, fileStamp, toCsv, toXlsx } from "@/lib/export";
import { formatPhone } from "@/lib/phone";
import { statusMeta, type StudentStatus } from "@/lib/students";
import { createClient } from "@/lib/supabase/server";

const HEADERS = [
  "Student ID",
  "Student",
  "Guardian",
  "Age",
  "Phone / WhatsApp",
  "Course",
  "Discount",
  "Fund",
  "Monthly (KRW)",
  "First month",
  "Last month",
  "Months counted",
  "Total given (KRW)",
  "Status",
];

/** Zakat & Discount students (spec 9.3) with a totals line. Admins only. */
export async function GET(request: NextRequest) {
  if (!(await findCurrentAdmin())) return new Response("Not signed in.", { status: 401 });
  const sp = Object.fromEntries(request.nextUrl.searchParams.entries());
  const format = sp.format === "csv" ? "csv" : "xlsx";
  const status = sp.status === "current" || sp.status === "past" ? sp.status : "";
  const supabase = await createClient();
  const grouped = groupStudents(await loadLedger(supabase, null, readLedgerFilters(sp))).filter((g) =>
    status === "current" ? g.status === "enrolled" : status === "past" ? g.status !== "enrolled" : true,
  );

  const cells: Cell[][] = grouped.map((g) => [
    g.studentNo,
    g.name,
    g.guardian,
    g.age,
    formatPhone(g.phone),
    g.course,
    g.kind,
    FUND_LABEL[g.fund],
    g.monthly,
    g.firstMonth.slice(0, 7),
    g.lastMonth.slice(0, 7),
    g.months,
    g.total,
    g.archived ? "Archived" : statusMeta(g.status as StudentStatus).label,
  ]);
  cells.push([
    null,
    "Total",
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    grouped.reduce((s, g) => s + g.months, 0),
    grouped.reduce((s, g) => s + g.total, 0),
    null,
  ]);

  const name = `zakat-discount-students-${fileStamp()}`;
  if (format === "csv") return fileResponse(toCsv(HEADERS, cells), `${name}.csv`, "csv");
  return fileResponse(
    toXlsx([{ name: "Discount students", headers: HEADERS, rows: cells, widths: [10, 24, 20, 6, 18, 22, 22, 12, 14, 11, 11, 10, 16, 12] }]),
    `${name}.xlsx`,
    "xlsx",
  );
}
