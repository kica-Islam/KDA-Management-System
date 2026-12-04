import { History, NotebookPen } from "lucide-react";
import type { Metadata } from "next";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Pager } from "@/components/ui/pager";
import { ACTION_LABELS, type AuditRow, describeAudit } from "@/lib/audit";
import { formatDateTime, formatWon } from "@/lib/format";
import { readPage, type SearchParams } from "@/lib/pagination";
import type { StudentProfile } from "@/lib/student-profile";
import { createClient } from "@/lib/supabase/server";
import { ProfileShell } from "../profile-shell";
import { NoteForm } from "./note-form";

export const metadata: Metadata = { title: "Notes & History · Student" };

export default function StudentHistoryPage({ params, searchParams }: PageProps<"/students/[id]/history">) {
  return (
    <ProfileShell params={params} searchParams={searchParams} tab="history">
      {({ profile }) => <HistoryTab profile={profile} searchParams={searchParams} />}
    </ProfileShell>
  );
}

async function HistoryTab({ profile, searchParams }: { profile: StudentProfile; searchParams: Promise<SearchParams> }) {
  const id = profile.student.id;
  const [params, supabase] = await Promise.all([searchParams, createClient()]);
  const page = readPage(params);

  const [{ data: notes }, audit] = await Promise.all([
    supabase
      .from("student_notes")
      .select("id, body, created_at, profiles(full_name)")
      .eq("student_id", id)
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("audit_log")
      .select("id, created_at, actor_email, action, entity_type, entity_id, amount, reason, details", { count: "exact" })
      .eq("entity_type", "student")
      .eq("entity_id", id)
      .order("created_at", { ascending: false })
      .range(page.from, page.to),
  ]);
  const rows = (audit.data ?? []) as AuditRow[];

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <Card>
        <CardHeader title="Notes" description="Visible to all admins. Notes cannot be edited or deleted." />
        <CardBody className="flex flex-col gap-5">
          <NoteForm studentId={id} />
          {notes && notes.length > 0 ? (
            <ol className="flex flex-col divide-y divide-gray-100">
              {notes.map((n) => (
                <li key={n.id} className="py-3 first:pt-0">
                  <p className="text-body whitespace-pre-line text-gray-900">{n.body}</p>
                  <p className="mt-1 text-small text-gray-500">
                    {(n.profiles as { full_name: string } | null)?.full_name ?? "System"} · {formatDateTime(n.created_at)}
                  </p>
                </li>
              ))}
            </ol>
          ) : (
            <EmptyState icon={NotebookPen} title="No notes yet." />
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="History" description="Every change to this student, newest first. From the audit log." />
        {rows.length === 0 ? (
          <EmptyState icon={History} title="No history yet." />
        ) : (
          <>
            <ol className="divide-y divide-gray-100">
              {rows.map((r) => {
                const detail = describeAudit(r);
                return (
                  <li key={r.id} className="flex flex-col gap-0.5 px-4 py-3 md:px-5">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <p className="font-medium text-gray-900">{ACTION_LABELS[r.action] ?? r.action}</p>
                      <p className="text-small text-gray-500 tabular">{formatDateTime(r.created_at)}</p>
                    </div>
                    {detail ? <p className="text-body text-gray-700">{detail}</p> : null}
                    {r.amount !== null ? <p className="text-small text-gray-600 tabular">Amount: {formatWon(r.amount)}</p> : null}
                    {r.reason ? <p className="text-small text-gray-600">Reason: {r.reason}</p> : null}
                    <p className="text-small text-gray-500">{r.actor_email ?? "Website form or system"}</p>
                  </li>
                );
              })}
            </ol>
            <div className="border-t border-gray-200">
              <Pager state={page} total={audit.count ?? 0} params={params} />
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
