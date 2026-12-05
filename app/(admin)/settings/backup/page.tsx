import { ChevronRight, CircleCheck, CircleX, ExternalLink, History } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { SectionHeader } from "@/components/shell/section-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ReadOnlyNote } from "@/components/ui/read-only-note";
import { getCurrentAdmin } from "@/lib/auth";
import { BACKUP_TABLES } from "@/lib/backup";
import { serverEnv } from "@/lib/env.server";
import { formatDateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { BackUpNowButton, SheetLinkForm } from "./backup-controls";

export const metadata: Metadata = { title: "Backup · Settings" };

type BackupState = {
  sheet_url?: string | null;
  last_run_at?: string | null;
  status?: "success" | "error" | null;
  message?: string | null;
  tables?: Record<string, number> | null;
};

export default function BackupSettingsPage() {
  return (
    <div className="flex flex-col gap-6">
      <SectionHeader
        sectionSlug="settings"
        title="Backup"
        subtitle="Every night at 02:00 Korea time, every table is copied to a private Google Sheet."
      />
      <Suspense fallback={<div className="h-96 animate-pulse rounded-md bg-gray-100" />}>
        <Content />
      </Suspense>
    </div>
  );
}

async function Content() {
  const [admin, supabase] = await Promise.all([getCurrentAdmin(), createClient()]);
  const { data } = await supabase.from("settings").select("value").eq("key", "backup").maybeSingle();
  const b = (data?.value ?? {}) as BackupState;
  const env = serverEnv();
  const ready = Boolean(env.BACKUP_TRIGGER_URL && env.BACKUP_TOKEN);
  const counts = Object.entries(b.tables ?? {});
  const rows = counts.reduce((s, [, n]) => s + n, 0);

  return (
    <div className="flex flex-col gap-5">
      {admin.isSuperAdmin ? null : <ReadOnlyNote>View only. A Super Admin can change the link and start a backup.</ReadOnlyNote>}

      <Card>
        <CardHeader
          title="Last backup"
          actions={
            b.sheet_url ? (
              <a
                href={b.sheet_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-11 items-center gap-1.5 rounded-sm px-2.5 text-body text-primary-700 hover:bg-primary-50 md:h-9"
              >
                Open the Sheet
                <ExternalLink aria-hidden="true" className="size-4" />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            ) : null
          }
        />
        <CardBody className="flex flex-col gap-4">
          {!b.last_run_at ? (
            <p className="flex items-center gap-2 text-body text-gray-700">
              <History aria-hidden="true" className="size-5 text-gray-500" />
              No backup has reported yet. Set up the script with scripts/backup/README.md.
            </p>
          ) : (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              {b.status === "success" ? (
                <Badge tone="success" icon={<CircleCheck aria-hidden="true" className="size-3" />}>
                  Succeeded
                </Badge>
              ) : (
                <Badge tone="danger" icon={<CircleX aria-hidden="true" className="size-3" />}>
                  Failed
                </Badge>
              )}
              <span className="text-body text-gray-900 tabular">{formatDateTime(b.last_run_at)}</span>
              {b.status === "success" ? (
                <span className="text-body text-gray-600 tabular">
                  {counts.length} tables · {rows.toLocaleString("en-US")} rows
                </span>
              ) : null}
            </div>
          )}
          {b.status === "error" && b.message ? (
            <p role="status" className="rounded-sm bg-danger-bg px-3 py-2 text-small text-danger-text">
              {b.message}
            </p>
          ) : null}
          {admin.isSuperAdmin ? (
            <div className="flex flex-col gap-2 border-t border-gray-200 pt-4">
              <BackUpNowButton ready={ready} />
              {ready ? null : (
                <p className="text-small text-gray-600">
                  To use this button, deploy the script as a web app and add BACKUP_TRIGGER_URL in Vercel (scripts/backup/README.md, “Back up
                  now”). Until then, run <span className="font-medium">runBackup</span> from the script editor.
                </p>
              )}
            </div>
          ) : null}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Where the backup goes" description="Each run replaces the tabs; the Sheet's version history keeps older copies." />
        <CardBody className="flex flex-col gap-5">
          {admin.isSuperAdmin ? (
            <SheetLinkForm initial={b.sheet_url ?? ""} />
          ) : (
            <p className="text-body text-gray-700">{b.sheet_url ? "The Sheet link is set." : "No Sheet link is saved yet."}</p>
          )}
          <details className="group">
            <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 text-body text-primary-700 md:min-h-9 [&::-webkit-details-marker]:hidden">
              <ChevronRight aria-hidden="true" className="size-4 transition-transform duration-150 group-open:rotate-90" />
              {BACKUP_TABLES.length} tables are copied
            </summary>
            <ul className="mt-2 grid gap-x-6 gap-y-1 text-small text-gray-700 sm:grid-cols-2 lg:grid-cols-3">
              {BACKUP_TABLES.map((t) => (
                <li key={t.name} className="flex justify-between gap-3 tabular">
                  <span>{t.name}</span>
                  {b.tables?.[t.name] !== undefined ? <span className="text-gray-500">{b.tables[t.name].toLocaleString("en-US")}</span> : null}
                </li>
              ))}
            </ul>
          </details>
        </CardBody>
      </Card>
    </div>
  );
}
