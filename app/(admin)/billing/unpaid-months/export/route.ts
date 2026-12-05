import type { NextRequest } from "next/server";
import { findCurrentAdmin } from "@/lib/auth";
import { billStatus } from "@/lib/billing";
import { type Cell, fileResponse, fileStamp, toCsv, toXlsx } from "@/lib/export";
import { formatPhone } from "@/lib/phone";
import { currentMonth } from "@/lib/student-profile";
import { createClient } from "@/lib/supabase/server";
import { loadUnpaid, readUnpaidFilters } from "@/lib/unpaid";

const HEADERS = ["Student ID", "Student", "Guardian", "Phone / WhatsApp", "Month", "Due (KRW)", "Paid (KRW)", "Balance (KRW)", "Status", "Archived"];

/** CSV or Excel of every unpaid month matching the filters (spec 8.4). */
export async function GET(request: NextRequest) {
  const admin = await findCurrentAdmin();
  if (!admin) return new Response("Not signed in.", { status: 401 });
  const sp = request.nextUrl.searchParams;
  const format = sp.get("format") === "csv" ? "csv" : "xlsx";
  const supabase = await createClient();
  const rows = await loadUnpaid(supabase, readUnpaidFilters(Object.fromEntries(sp.entries())), currentMonth());
  const cells: Cell[][] = rows.map((r) => [
    r.studentNo,
    r.name,
    r.guardian,
    formatPhone(r.phone),
    r.month.slice(0, 7),
    r.charges,
    r.paid,
    r.balance,
    billStatus(r.status).label,
    r.archived,
  ]);
  const total = rows.reduce((s, r) => s + r.balance, 0);
  cells.push([null, "Total", null, null, null, null, null, total, null, null]);
  const filename = `kda-unpaid-months-${fileStamp()}.${format}`;
  if (format === "csv") return fileResponse(toCsv(HEADERS, cells), filename, "csv");
  return fileResponse(
    toXlsx([{ name: "Unpaid months", headers: HEADERS, rows: cells, widths: [10, 24, 20, 18, 10, 12, 12, 12, 12, 9] }]),
    filename,
    "xlsx",
  );
}
