import { hasBearer } from "@/lib/bearer";
import { serverEnv } from "@/lib/env.server";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Vercel Cron (vercel.json): a tiny query every two days so the free Supabase
 * project is never paused during school holidays.
 */
export async function GET(request: Request) {
  if (!hasBearer(request, serverEnv().CRON_SECRET)) {
    return Response.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const { error } = await createAdminClient().from("settings").select("key").limit(1);
  if (error) {
    return Response.json({ ok: false, error: "Database query failed" }, { status: 500 });
  }
  return Response.json({ ok: true, at: new Date().toISOString() });
}
