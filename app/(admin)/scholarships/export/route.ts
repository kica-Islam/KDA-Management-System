import type { NextRequest } from "next/server";
import { findCurrentAdmin } from "@/lib/auth";
import { applyCouponFilters, COUPON_FUNDS, type CouponKind, couponStatusMeta, readCouponFilters } from "@/lib/coupons";
import { type Cell, fileResponse, fileStamp, toCsv, toXlsx } from "@/lib/export";
import { createClient } from "@/lib/supabase/server";

const HEADERS = [
  "Code",
  "Occasion",
  "Course",
  "Discount type",
  "Value",
  "Fund",
  "Expires",
  "Uses",
  "Usage limit",
  "Total discount given (KRW)",
  "Bill lines discounted",
  "Status",
  "Description",
  "Created (Korea time)",
];

/** CSV or Excel of the whole filtered coupon list (spec 9.1). Admins only. */
export async function GET(request: NextRequest) {
  if (!(await findCurrentAdmin())) return new Response("Not signed in.", { status: 401 });
  const sp = request.nextUrl.searchParams;
  const format = sp.get("format") === "csv" ? "csv" : "xlsx";
  const filters = readCouponFilters(Object.fromEntries(sp.entries()));

  const supabase = await createClient();
  const { data, error } = await applyCouponFilters(
    supabase
      .from("coupon_list")
      .select("code, occasion, course_name, kind, value, fund, expires_on, uses, usage_limit, total_given, months_counted, status, description, created_at"),
    filters,
  )
    .order("created_at", { ascending: false })
    .limit(5000);
  if (error) return new Response("The export could not be created.", { status: 500 });

  const seoul = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
  const rows: Cell[][] = (data ?? []).map((c) => [
    c.code,
    c.occasion,
    c.course_name,
    (c.kind as CouponKind) === "percent" ? "Percentage" : "Fixed amount (KRW)",
    c.value,
    COUPON_FUNDS[c.fund as keyof typeof COUPON_FUNDS] ?? c.fund,
    c.expires_on ?? "No expiry",
    c.uses,
    c.usage_limit,
    c.total_given,
    c.months_counted,
    couponStatusMeta(c.status ?? "").label,
    c.description,
    c.created_at ? seoul.format(new Date(c.created_at)) : "",
  ]);

  const name = `coupons-${fileStamp()}`;
  if (format === "csv") return fileResponse(toCsv(HEADERS, rows), `${name}.csv`, "csv");
  return fileResponse(
    toXlsx([{ name: "Coupons", headers: HEADERS, rows, widths: [24, 28, 16, 18, 10, 16, 12, 8, 11, 18, 12, 10, 40, 18] }]),
    `${name}.xlsx`,
    "xlsx",
  );
}
