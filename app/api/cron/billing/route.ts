import { connection } from "next/server";
import { hasBearer } from "@/lib/bearer";
import { serverEnv } from "@/lib/env.server";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Vercel Cron (vercel.json), daily just after midnight in Seoul. The database
 * decides: it creates this month's bills from the bill day in Settings →
 * Billing on (and is a no-op once every student is billed), and tidies
 * scholarships that ended last month. Safe to run any number of times.
 */
export async function GET(request: Request) {
  // Never run at build time: this route needs the request and server secrets.
  await connection();
  if (!hasBearer(request, serverEnv().CRON_SECRET)) {
    return Response.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }
  const { data, error } = await createAdminClient().rpc("generate_monthly_bills", { p_force: false });
  if (error) {
    console.error("[cron:billing]", error.code, error.message);
    return Response.json({ ok: false, error: "Billing run failed" }, { status: 500 });
  }
  return Response.json({ ok: true, result: data });
}
