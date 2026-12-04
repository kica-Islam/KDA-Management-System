import "server-only";
import { z } from "zod";

const serverSchema = z.object({
  SUPABASE_SECRET_KEY: z.string().min(1),
  CRON_SECRET: z.string().min(32).optional(),
  BACKUP_TOKEN: z.string().min(32).optional(),
});

type ServerEnv = z.infer<typeof serverSchema>;
let cached: ServerEnv | null = null;

/** Server-only secrets. Read lazily so a missing optional value never breaks the build. */
export function serverEnv(): ServerEnv {
  cached ??= serverSchema.parse({
    SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY,
    CRON_SECRET: process.env.CRON_SECRET || undefined,
    BACKUP_TOKEN: process.env.BACKUP_TOKEN || undefined,
  });
  return cached;
}
