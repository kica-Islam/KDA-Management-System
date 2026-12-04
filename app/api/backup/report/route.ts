import { z } from "zod";
import { hasBearer } from "@/lib/bearer";
import { serverEnv } from "@/lib/env.server";
import { createAdminClient } from "@/lib/supabase/admin";

const schema = z.object({
  status: z.enum(["success", "error"]),
  message: z.string().max(500).optional(),
  tables: z.record(z.string().max(64), z.number().int().nonnegative()).optional(),
});

/** The Apps Script reports each run here; shown later on Settings → Backup. */
export async function POST(request: Request) {
  if (!hasBearer(request, serverEnv().BACKUP_TOKEN)) {
    return Response.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ ok: false, error: "Invalid report" }, { status: 400 });
  }

  const value = {
    last_run_at: new Date().toISOString(),
    status: parsed.data.status,
    message: parsed.data.message ?? null,
    tables: parsed.data.tables ?? null,
  };
  const { error } = await createAdminClient().from("settings").update({ value }).eq("key", "backup");
  if (error) {
    return Response.json({ ok: false, error: "Could not save the report" }, { status: 500 });
  }
  return Response.json({ ok: true });
}
