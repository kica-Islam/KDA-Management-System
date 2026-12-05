import type { NextRequest } from "next/server";
import { findCurrentAdmin } from "@/lib/auth";
import { type Cell, fileResponse, fileStamp, toCsv, toXlsx } from "@/lib/export";
import { applyPaymentFilters, readPaymentFilters } from "@/lib/payments-list";
import { createClient } from "@/lib/supabase/server";

const HEADERS = [
  "Receipt no.",
  "Type",
  "Date",
  "Student / family",
  "Student ID",
  "Month(s)",
  "Amount (KRW)",
  "Method",
  "Reference",
  "Received by",
  "Note",
  "Voided",
  "Void reason",
];

/** CSV or Excel of every payment matching the filters (Payments and Receipts screens). */
export async function GET(request: NextRequest) {
  const admin = await findCurrentAdmin();
  if (!admin) return new Response("Not signed in.", { status: 401 });
  const sp = request.nextUrl.searchParams;
  const format = sp.get("format") === "csv" ? "csv" : "xlsx";
  const filters = readPaymentFilters(Object.fromEntries(sp.entries()));
  const supabase = await createClient();
  const { data, error } = await applyPaymentFilters(
    supabase
      .from("payment_list")
      .select("receipt_no, kind, paid_on, payer_name, student_no, months, amount, method, reference, received_by_name, note, voided_at, void_reason"),
    filters,
  )
    .order("paid_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(10000);
  if (error) return new Response("The export could not be created.", { status: 500 });

  const rows: Cell[][] = (data ?? []).map((p) => [
    p.receipt_no,
    p.kind === "refund" ? "Refund" : "Payment",
    p.paid_on,
    p.payer_name,
    p.student_no,
    (p.months ?? []).join(", "),
    p.amount,
    p.method,
    p.reference,
    p.received_by_name,
    p.note,
    Boolean(p.voided_at),
    p.void_reason,
  ]);
  const name = filters.month ? `payments-${filters.month.slice(0, 7)}` : "payments";
  const filename = `kda-${name}-${fileStamp()}.${format}`;
  if (format === "csv") return fileResponse(toCsv(HEADERS, rows), filename, "csv");
  return fileResponse(
    toXlsx([{ name: "Payments", headers: HEADERS, rows, widths: [16, 9, 12, 24, 10, 18, 12, 14, 18, 18, 28, 8, 24] }]),
    filename,
    "xlsx",
  );
}
