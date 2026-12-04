import { Users } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { SectionHeader } from "@/components/shell/section-header";
import { Badge } from "@/components/ui/badge";
import { type Column, DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { Pager } from "@/components/ui/pager";
import { ReadOnlyNote } from "@/components/ui/read-only-note";
import { getCurrentAdmin } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { readPage, type SearchParams } from "@/lib/pagination";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { AddAdminButton } from "./add-admin-button";
import { UserRowActions } from "./user-row-actions";

export const metadata: Metadata = { title: "Users & Roles · Settings" };

type Row = {
  id: string;
  full_name: string;
  email: string;
  role: "admin" | "super_admin";
  status: "active" | "inactive";
  lastSignIn: string | null;
  mustChange: boolean;
};

export default function UsersPage({ searchParams }: PageProps<"/settings/users">) {
  return (
    <div className="flex flex-col gap-6">
      <Suspense
        fallback={
          <SectionHeader sectionSlug="settings" title="Users & Roles" subtitle="People who can sign in to this system." />
        }
      >
        <UsersHeader />
      </Suspense>
      <Suspense fallback={<div className="h-80 animate-pulse rounded-md bg-gray-100" />}>
        <UsersContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function UsersHeader() {
  const admin = await getCurrentAdmin();
  return (
    <SectionHeader
      sectionSlug="settings"
      title="Users & Roles"
      subtitle="People who can sign in to this system. Teachers, students and families never sign in."
      actions={admin.isSuperAdmin ? <AddAdminButton /> : undefined}
    />
  );
}

async function UsersContent({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [admin, params, supabase] = await Promise.all([getCurrentAdmin(), searchParams, createClient()]);

  const { data: profiles } = await supabase
    .from("profiles")
    .select("id, full_name, email, role, status")
    .order("status")
    .order("role", { ascending: false })
    .order("full_name");

  // Sign-in times live in the auth schema; read them on the server only.
  const authInfo = new Map<string, { lastSignIn: string | null; mustChange: boolean }>();
  const { data: authList } = await createAdminClient().auth.admin.listUsers({ perPage: 1000 });
  for (const u of authList?.users ?? []) {
    authInfo.set(u.id, {
      lastSignIn: u.last_sign_in_at ?? null,
      mustChange: Boolean(u.app_metadata?.must_change_password),
    });
  }

  const rows: Row[] = (profiles ?? []).map((p) => ({
    ...p,
    lastSignIn: authInfo.get(p.id)?.lastSignIn ?? null,
    mustChange: authInfo.get(p.id)?.mustChange ?? false,
  }));

  const page = readPage(params);
  const pageRows = rows.slice(page.from, page.to + 1);

  const columns: Column<Row>[] = [
    {
      key: "name",
      header: "Name",
      cell: (r) => (
        <span className="flex flex-col whitespace-nowrap">
          <span className="font-medium text-gray-900">
            {r.full_name}
            {r.id === admin.id ? <span className="ml-1.5 text-small font-normal text-gray-500">(you)</span> : null}
          </span>
          <span className="text-small text-gray-500 md:hidden">{r.email}</span>
        </span>
      ),
    },
    { key: "email", header: "Email", className: "hidden md:table-cell", cell: (r) => r.email },
    {
      key: "role",
      header: "Role",
      cell: (r) => (r.role === "super_admin" ? <Badge tone="primary">Super Admin</Badge> : <Badge>Admin</Badge>),
    },
    {
      key: "status",
      header: "Status",
      cell: (r) => (
        <span className="flex flex-wrap gap-1.5">
          {r.status === "active" ? <Badge tone="success">Active</Badge> : <Badge tone="neutral">Inactive</Badge>}
          {r.status === "active" && r.mustChange ? <Badge tone="warning">Temporary password</Badge> : null}
        </span>
      ),
    },
    {
      key: "last",
      header: "Last sign-in",
      cell: (r) => (
        <span className="whitespace-nowrap text-gray-600 tabular">{r.lastSignIn ? formatDateTime(r.lastSignIn) : "Never"}</span>
      ),
    },
  ];

  if (admin.isSuperAdmin) {
    columns.push({
      key: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "right",
      cell: (r) =>
        r.id === admin.id ? null : (
          <UserRowActions user={{ id: r.id, name: r.full_name, role: r.role, status: r.status }} />
        ),
    });
  }

  return (
    <div className="flex flex-col gap-4">
      {admin.isSuperAdmin ? null : <ReadOnlyNote>View only. A Super Admin can add admins and change access.</ReadOnlyNote>}
      <DataTable
        caption="Admin users"
        columns={columns}
        rows={pageRows}
        rowKey={(r) => r.id}
        empty={<EmptyState icon={Users} title="No admins yet." />}
        footer={<Pager state={page} total={rows.length} params={params} />}
      />
    </div>
  );
}
