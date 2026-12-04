import { ScrollText } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { SectionHeader } from "@/components/shell/section-header";
import { type Column, DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { Pager } from "@/components/ui/pager";
import { ACTION_LABELS, type AuditRow, describeAudit } from "@/lib/audit";
import { getCurrentAdmin } from "@/lib/auth";
import { formatDateTime, formatWon } from "@/lib/format";
import { readPage, type SearchParams } from "@/lib/pagination";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Audit Log · Settings" };

type Row = AuditRow;
const describe = describeAudit;

export default function AuditLogPage({ searchParams }: PageProps<"/settings/audit-log">) {
  return (
    <div className="flex flex-col gap-6">
      <SectionHeader
        sectionSlug="settings"
        title="Audit Log"
        subtitle="Every money action and sensitive change: who, when, what, amount and reason. It cannot be edited or deleted."
      />
      <Suspense fallback={<div className="h-80 animate-pulse rounded-md bg-gray-100" />}>
        <AuditContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function AuditContent({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [, params, supabase] = await Promise.all([getCurrentAdmin(), searchParams, createClient()]);
  const page = readPage(params);

  const { data, count } = await supabase
    .from("audit_log")
    .select("id, created_at, actor_email, action, entity_type, entity_id, amount, reason, details", { count: "exact" })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(page.from, page.to);

  const columns: Column<Row>[] = [
    {
      key: "what",
      header: "What",
      cell: (r) => (
        <span className="flex min-w-52 flex-col">
          <span className="font-medium text-gray-900">{ACTION_LABELS[r.action] ?? r.action}</span>
          <span className="text-small text-gray-500">{describe(r)}</span>
          <span className="mt-0.5 text-small text-gray-500 tabular md:hidden">
            {formatDateTime(r.created_at)} · {r.actor_email ?? "System"}
          </span>
        </span>
      ),
    },
    {
      key: "when",
      header: "When",
      className: "hidden md:table-cell",
      cell: (r) => <span className="whitespace-nowrap text-gray-600 tabular">{formatDateTime(r.created_at)}</span>,
    },
    {
      key: "who",
      header: "Who",
      className: "hidden md:table-cell",
      cell: (r) => <span className="whitespace-nowrap">{r.actor_email ?? "System"}</span>,
    },
    {
      key: "amount",
      header: "Amount",
      align: "right",
      cell: (r) => (r.amount === null ? <span className="text-gray-500">—</span> : formatWon(r.amount)),
    },
    { key: "reason", header: "Reason", cell: (r) => <span className="line-clamp-2 min-w-40">{r.reason ?? "—"}</span> },
  ];

  return (
    <DataTable
      caption="Audit log, newest first"
      columns={columns}
      rows={(data ?? []) as Row[]}
      rowKey={(r) => r.id}
      empty={<EmptyState icon={ScrollText} title="Nothing recorded yet." />}
      footer={<Pager state={page} total={count ?? 0} params={params} />}
    />
  );
}
