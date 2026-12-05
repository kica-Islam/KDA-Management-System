import { connection } from "next/server";
import { z } from "zod";
import { adminEmails, appLink, schoolInfo } from "@/lib/email/admin-mail";
import { sendEmail } from "@/lib/email/send";
import { adminAlertEmail } from "@/lib/email/templates";
import { hasBearer } from "@/lib/bearer";
import { serverEnv } from "@/lib/env.server";
import { createAdminClient } from "@/lib/supabase/admin";

const schema = z.object({
  status: z.enum(["success", "error"]),
  message: z.string().max(500).optional(),
  tables: z.record(z.string().max(64), z.number().int().nonnegative()).optional(),
});

/**
 * The Apps Script reports each run here (Settings → Backup shows it). The
 * database keeps the result and tells Super Admins about failures; this route
 * emails them when Settings → Notifications allows it.
 */
export async function POST(request: Request) {
  await connection();
  if (!hasBearer(request, serverEnv().BACKUP_TOKEN)) {
    return Response.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ ok: false, error: "Invalid report" }, { status: 400 });
  }

  const { data, error } = await createAdminClient().rpc("record_backup_result", { p: parsed.data });
  if (error) {
    console.error("[backup:report]", error.code, error.message);
    return Response.json({ ok: false, error: "Could not save the report" }, { status: 500 });
  }

  const result = data as { title: string | null; status: string; message: string | null; email: boolean } | null;
  if (result?.email && result.title) {
    const [school, to] = await Promise.all([schoolInfo(), adminEmails(true)]);
    if (to.length) {
      await sendEmail({
        to,
        ...adminAlertEmail(
          {
            title: result.title,
            intro:
              result.status === "error"
                ? "The nightly copy to the Google Sheet did not finish. The sheet still has the last good copy."
                : "The nightly copy to the Google Sheet finished again.",
            rows: result.message ? [["Details", result.message]] : [],
            link: appLink("/settings/backup"),
          },
          school,
        ),
      });
    }
  }
  return Response.json({ ok: true });
}
