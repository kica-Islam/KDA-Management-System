import type { NextRequest } from "next/server";
import { findCurrentAdmin } from "@/lib/auth";
import { billStatus } from "@/lib/billing";
import { applyBillingFilters, readBillingFilters } from "@/lib/billing-list";
import { type Cell, fileResponse, fileStamp, toCsv, toXlsx } from "@/lib/export";
import { formatPhone } from "@/lib/phone";
import { statusMeta, type StudentStatus } from "@/lib/students";
import { createClient } from "@/lib/supabase/server";

const HEADERS = [
  "Student ID",
  "Student",
  "Status",
  "Guardian",
  "Phone / WhatsApp",
  "Family",
  "Courses",
  "Monthly fee (KRW)",
  "Discount (KRW)",
  "Monthly net (KRW)",
  "Due this month (KRW)",
  "Paid this month (KRW)",
  "Balance this month (KRW)",
  "Bill status",
  "Owed earlier (KRW)",
  "Months owed earlier",
  "Last payment",
  "Transport fee not set",
  "Billing stops after",
];

/** CSV or Excel of the whole filtered Student Billing list (spec 8.9), not just one page. */
export async function GET(request: NextRequest) {
  const admin = await findCurrentAdmin();
  if (!admin) return new Response("Not signed in.", { status: 401 });

  const sp = request.nextUrl.searchParams;
  const format = sp.get("format") === "csv" ? "csv" : "xlsx";
  const filters = readBillingFilters(Object.fromEntries(sp.entries()));
  const supabase = await createClient();
  const { data, error } = await applyBillingFilters(
    supabase
      .from("student_billing")
      .select(
        "student_no, full_name, status, guardian_name, phone, family_name, courses_label, on_billing, monthly_gross, monthly_discount, monthly_fee, bill_id, due_this_month, paid_this_month, balance_this_month, bill_status, owed_earlier, owed_months, last_paid_on, transport_fee_not_set, stopped, billing_stops_after",
      ),
    filters,
  )
    .order("full_name")
    .limit(5000);
  if (error) return new Response("The export could not be created.", { status: 500 });

  const rows: Cell[][] = (data ?? []).map((r) => [
    r.student_no,
    r.full_name,
    r.status ? statusMeta(r.status as StudentStatus).label : "",
    r.guardian_name,
    r.phone ? formatPhone(r.phone) : "",
    r.family_name,
    r.courses_label,
    r.on_billing ? r.monthly_gross : null,
    r.on_billing ? r.monthly_discount : null,
    r.on_billing ? r.monthly_fee : null,
    r.bill_id ? r.due_this_month : null,
    r.bill_id ? r.paid_this_month : null,
    r.bill_id ? r.balance_this_month : null,
    r.stopped ? "Stopped" : r.bill_status ? billStatus(r.bill_status).label : "Not billed",
    r.owed_earlier,
    r.owed_months,
    r.last_paid_on,
    Boolean(r.transport_fee_not_set),
    r.billing_stops_after ? r.billing_stops_after.slice(0, 7) : "",
  ]);

  const filename = `kda-student-billing-${fileStamp()}.${format}`;
  if (format === "csv") return fileResponse(toCsv(HEADERS, rows), filename, "csv");
  return fileResponse(
    toXlsx([{ name: "Student billing", headers: HEADERS, rows, widths: [10, 24, 12, 20, 18, 18, 32, 12, 12, 12, 12, 12, 12, 14, 12, 10, 12, 10, 12] }]),
    filename,
    "xlsx",
  );
}
