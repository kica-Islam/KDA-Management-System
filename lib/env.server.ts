import "server-only";
import { z } from "zod";

const optional = (schema: z.ZodString) => schema.optional();

const serverSchema = z.object({
  SUPABASE_SECRET_KEY: z.string().min(1),
  CRON_SECRET: optional(z.string().min(32)),
  BACKUP_TOKEN: optional(z.string().min(32)),
  /** Apps Script web app address for "Back up now" (Settings → Backup). Optional. */
  BACKUP_TRIGGER_URL: z.url().optional(),
  /** Turnstile secret for the public form. Without it the form refuses submissions. */
  TURNSTILE_SECRET_KEY: optional(z.string().min(1)),
  /** Key for HMAC of IPs, emails and submit ids (rate limits, double-submit guard). */
  SUBMISSION_HASH_SECRET: optional(z.string().min(32)),
  /** Email (Resend). Without both, emails are logged instead of sent. */
  RESEND_API_KEY: optional(z.string().min(1)),
  EMAIL_FROM: optional(z.string().min(3)),
  /** Public address of the app, for links in admin emails. */
  APP_URL: z.url().optional(),
});

type ServerEnv = z.infer<typeof serverSchema>;
let cached: ServerEnv | null = null;

/** Server-only secrets. Read lazily so a missing optional value never breaks the build. */
export function serverEnv(): ServerEnv {
  cached ??= serverSchema.parse({
    SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY,
    CRON_SECRET: process.env.CRON_SECRET || undefined,
    BACKUP_TOKEN: process.env.BACKUP_TOKEN || undefined,
    BACKUP_TRIGGER_URL: process.env.BACKUP_TRIGGER_URL || undefined,
    TURNSTILE_SECRET_KEY: process.env.TURNSTILE_SECRET_KEY || undefined,
    SUBMISSION_HASH_SECRET: process.env.SUBMISSION_HASH_SECRET || undefined,
    RESEND_API_KEY: process.env.RESEND_API_KEY || undefined,
    EMAIL_FROM: process.env.EMAIL_FROM || undefined,
    APP_URL: process.env.APP_URL || undefined,
  });
  return cached;
}
