import { HeartHandshake, Users, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SectionHeader } from "@/components/shell/section-header";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { type Column, DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { ExportButton } from "@/components/ui/export-button";
import { FilterBar } from "@/components/ui/filter-bar";
import { KpiCard, KpiGrid } from "@/components/ui/kpi-card";
import { Pager } from "@/components/ui/pager";
import { formatMonthShort } from "@/lib/billing";
import { type DiscountStudent, FUND_LABEL, groupStudents, loadLedger, readLedgerFilters, REASON_LABEL } from "@/lib/discounts";
import { formatWon } from "@/lib/format";
import { readPage, type SearchParams, withParams } from "@/lib/pagination";
import { formatPhone } from "@/lib/phone";
import { statusMeta, type StudentStatus, studentNo } from "@/lib/students";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Zakat & Discount Students · Scholarships" };

export default function DiscountStudentsPage({ searchParams }: PageProps<"/scholarships/students">) {
  return (
    <div className="flex flex-col gap-5">
      <SectionHeader
        sectionSlug="scholarships"
        title="Zakat & Discount Students"
        subtitle="Every student who has received a discount on a monthly bill, with the months counted and the total given."
      />
      <Suspense fallback={<div className="h-[560px] animate-pulse rounded-md bg-gray-100" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const FUND_TONE = { zakat: "primary", special: "info", not_set: "warning" } as const;

function one(v: string | string[] | undefined) {
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

async function Content({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [params, supabase] = await Promise.all([searchParams, createClient()]);
  const filters = readLedgerFilters(params);
  const status = one(params.status) === "current" || one(params.status) === "past" ? one(params.status) : "";
  const page = readPage(params);
  const grouped = groupStudents(await loadLedger(supabase, null, filters)).filter((g) =>
    status === "current" ? g.status === "enrolled" : status === "past" ? g.status !== "enrolled" : true,
  );
  const visible = grouped.slice(page.from, page.to + 1);
  const total = grouped.reduce((s, g) => s + g.total, 0);
  const zakat = grouped.filter((g) => g.fund === "zakat").reduce((s, g) => s + g.total, 0);
  const filtered = Boolean(filters.q || filters.fund || filters.reason || status);
  const exportParams = withParams(params, { page: null, size: null });
  const here = `/scholarships/students${withParams(params, {}).replace(/^\?$/, "")}`;
  const from = `from=${encodeURIComponent(here)}`;

  const columns: Column<DiscountStudent>[] = [
    {
      key: "student",
      header: "Student",
      cell: (g) => (
        <span className="flex min-w-40 flex-col">
          <span className="flex items-baseline gap-1.5">
            <Link href={`/students/${g.studentId}/billing?${from}`} className="font-medium text-gray-900 hover:text-primary-700 hover:underline">
              {g.name}
            </Link>
            <span className="text-small text-gray-500 tabular">{studentNo(g.studentNo)}</span>
          </span>
          <span className="text-small text-gray-500 tabular">
            {[g.guardian, g.age !== null ? `age ${g.age}` : null, formatPhone(g.phone)].filter(Boolean).join(" · ")}
          </span>
        </span>
      ),
    },
    { key: "course", header: "Course", cell: (g) => <span className="text-small">{g.course}</span> },
    {
      key: "kind",
      header: "Discount",
      cell: (g) => (
        <span className="flex flex-col items-start gap-0.5">
          <span className="text-small text-gray-900">{g.kind}</span>
          <Badge tone={FUND_TONE[g.fund]}>{FUND_LABEL[g.fund]}</Badge>
        </span>
      ),
    },
    { key: "monthly", header: "Monthly", align: "right", cell: (g) => formatWon(g.monthly) },
    {
      key: "months",
      header: "Months counted",
      cell: (g) => (
        <span className="flex flex-col whitespace-nowrap text-small">
          <span className="text-gray-900">
            {g.months} {g.months === 1 ? "month" : "months"}
          </span>
          <span className="text-gray-500">
            {g.firstMonth === g.lastMonth ? formatMonthShort(g.firstMonth) : `${formatMonthShort(g.firstMonth)} – ${formatMonthShort(g.lastMonth)}`}
          </span>
        </span>
      ),
    },
    { key: "total", header: "Total given", align: "right", cell: (g) => <span className="font-medium text-gray-900">{formatWon(g.total)}</span> },
    {
      key: "status",
      header: "Status",
      cell: (g) => {
        if (g.archived) return <Badge>Archived</Badge>;
        const meta = statusMeta(g.status as StudentStatus);
        return <Badge tone={meta.tone}>{meta.label}</Badge>;
      },
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <KpiGrid className="xl:grid-cols-3">
        <KpiCard icon={Users} label="Students" value={new Set(grouped.map((g) => g.studentId)).size} />
        <KpiCard icon={HeartHandshake} label="Zakat given" value={formatWon(zakat)} />
        <KpiCard icon={Wallet} label="Total given" value={formatWon(total)} detail={filtered ? "For these filters" : "All time"} />
      </KpiGrid>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <FilterBar
          searchLabel="Search discount students"
          searchPlaceholder="Student, guardian, phone, ID or coupon"
          searchValue={filters.q}
          keep={{ size: params.size as string | undefined }}
          selects={[
            {
              name: "fund",
              label: "Fund",
              allLabel: "All funds",
              value: filters.fund,
              options: Object.entries(FUND_LABEL).map(([value, label]) => ({ value, label })),
            },
            {
              name: "reason",
              label: "Discount kind",
              allLabel: "All discount kinds",
              value: filters.reason,
              options: Object.entries(REASON_LABEL).map(([value, label]) => ({ value, label })),
            },
            {
              name: "status",
              label: "Student status",
              allLabel: "Any status",
              value: status,
              options: [
                { value: "current", label: "Enrolled now" },
                { value: "past", label: "Left, archived or other" },
              ],
            },
          ]}
        />
        <ExportButton href={`/scholarships/students/export${exportParams === "?" ? "" : exportParams}`} />
      </div>
      <DataTable
        caption="Zakat and discount students"
        columns={columns}
        rows={visible}
        rowKey={(g) => g.key}
        footer={<Pager state={page} total={grouped.length} params={params} />}
        empty={
          <EmptyState
            icon={HeartHandshake}
            title={filtered ? "No students match these filters." : "No discounts have been billed yet."}
            action={
              filtered ? (
                <ButtonLink href="/scholarships/students" variant="secondary" size="sm">
                  Clear filters
                </ButtonLink>
              ) : undefined
            }
          />
        }
      />
    </div>
  );
}
