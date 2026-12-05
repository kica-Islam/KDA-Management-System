import { connection } from "next/server";
import { BACKUP_TABLES } from "@/lib/backup";
import { hasBearer } from "@/lib/bearer";
import { serverEnv } from "@/lib/env.server";
import { createAdminClient } from "@/lib/supabase/admin";

const PAGE = 1000;

/**
 * Nightly backup source for the Google Apps Script (scripts/backup).
 * Returns every row of every table in BACKUP_TABLES. Bearer BACKUP_TOKEN only.
 */
export async function GET(request: Request) {
  // Never run at build time: this route needs the request and server secrets.
  await connection();
  if (!hasBearer(request, serverEnv().BACKUP_TOKEN)) {
    return Response.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const supabase = createAdminClient();
  const tables: Record<string, unknown[]> = {};

  for (const { name, orderBy, thenBy } of BACKUP_TABLES) {
    const rows: unknown[] = [];
    for (let from = 0; ; from += PAGE) {
      let query = supabase
        .from(name as "settings")
        .select("*")
        .order(orderBy);
      if (thenBy) query = query.order(thenBy);
      const { data, error } = await query.range(from, from + PAGE - 1);
      if (error) {
        return Response.json({ ok: false, error: `Could not read ${name}` }, { status: 500 });
      }
      rows.push(...(data ?? []));
      if (!data || data.length < PAGE) break;
    }
    tables[name] = rows;
  }

  return Response.json(
    { ok: true, generated_at: new Date().toISOString(), time_zone: "Asia/Seoul", tables },
    { headers: { "Cache-Control": "no-store" } },
  );
}
