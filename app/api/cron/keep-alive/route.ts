import { connection } from "next/server";
import { hasBearer } from "@/lib/bearer";
import { cleanupGuard } from "@/lib/guard";
import { serverEnv } from "@/lib/env.server";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Vercel Cron (vercel.json): a tiny query every two days so the free Supabase
 * project is never paused during school holidays. Also clears old
 * public-form guard rows.
 */
export async function GET(request: Request) {
  // Never run at build time: this route needs the request and server secrets.
  await connection();
  if (!hasBearer(request, serverEnv().CRON_SECRET)) {
    return Response.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const { error } = await createAdminClient().from("settings").select("key").limit(1);
  if (error) {
    return Response.json({ ok: false, error: "Database query failed" }, { status: 500 });
  }
  // Housekeeping: drop public-form guard rows older than a day.
  await cleanupGuard();
  return Response.json({ ok: true, at: new Date().toISOString() });
}
