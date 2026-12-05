import { GraduationCap, Receipt, Search, UserRound } from "lucide-react";
import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { type ReactNode, Suspense } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page-header";
import { formatDate, formatWon } from "@/lib/format";
import { searchTerm, statusMeta, studentNo } from "@/lib/students";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Search" };

const LIMIT = 20;

function one(v: string | string[] | undefined): string {
  return ((Array.isArray(v) ? v[0] : v) ?? "").trim().slice(0, 80);
}

/** Global search (spec 12.1): students, teachers and receipts in one place. */
export default function SearchPage({ searchParams }: PageProps<"/search">) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Search" subtitle="Students, teachers and receipts. Search by name, ID, phone, email or receipt number." />
      <Suspense fallback={<SearchForm q="" />}>
        <SearchContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function SearchContent({ searchParams }: { searchParams: PageProps<"/search">["searchParams"] }) {
  const q = one((await searchParams).q);
  return (
    <>
      <SearchForm q={q} />
      {q.length < 2 ? (
        <p className="text-body text-gray-600">Type at least 2 characters.</p>
      ) : (
        <Suspense key={q} fallback={<div className="h-80 animate-pulse rounded-md bg-gray-100" />}>
          <Results q={q} />
        </Suspense>
      )}
    </>
  );
}

function SearchForm({ q }: { q: string }) {
  return (
    <Form action="/search" role="search" aria-label="Search the school records" className="flex max-w-xl gap-2">
      <div className="relative flex-1">
        <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gray-500" />
        <Input
          type="search"
          name="q"
          defaultValue={q}
          required
          minLength={2}
          maxLength={80}
          placeholder="Name, ID, phone, email or receipt number"
          aria-label="Search students, teachers and receipts"
          enterKeyHint="search"
          autoComplete="off"
          autoFocus={!q}
          className="pl-9"
        />
      </div>
      <Button type="submit">Search</Button>
    </Form>
  );
}

async function Results({ q }: { q: string }) {
  const supabase = await createClient();
  const term = searchTerm(q);
  const plain = q.toLowerCase().replace(/[%_,()"\\*]/g, " ").trim();
  const receiptTerm = q.replace(/[%*,()"\\]/g, " ").trim().toLowerCase().replace(/^#/, "");
  const here = `/search?q=${encodeURIComponent(q)}`;
  const from = `?from=${encodeURIComponent(here)}`;

  const [students, teachers, receipts] = await Promise.all([
    term
      ? supabase
          .from("student_list")
          .select("id, student_no, full_name, status, archived_at, courses_label, guardian_name", { count: "exact" })
          .ilike("search_text", `%${term}%`)
          .order("first_name")
          .order("last_name")
          .limit(LIMIT)
      : null,
    plain
      ? supabase
          .from("teacher_list")
          .select("id, full_name, status, courses_label", { count: "exact" })
          .ilike("search_text", `%${plain}%`)
          .order("status")
          .order("first_name")
          .limit(LIMIT)
      : null,
    receiptTerm
      ? supabase
          .from("payment_list")
          .select("id, receipt_no, kind, amount, paid_on, payer_name, voided_at", { count: "exact" })
          .ilike("search_text", `%${receiptTerm}%`)
          .order("paid_on", { ascending: false })
          .order("created_at", { ascending: false })
          .limit(LIMIT)
      : null,
  ]);

  const total = (students?.count ?? 0) + (teachers?.count ?? 0) + (receipts?.count ?? 0);
  if (total === 0) {
    return (
      <p role="status" className="rounded-md border border-gray-200 bg-white px-4 py-6 text-body text-gray-700">
        Nothing matches “{q}”. Check the spelling, or search by ID, phone or receipt number.
      </p>
    );
  }

  return (
    <div className="grid gap-5 xl:grid-cols-3">
      <p role="status" className="sr-only">
        {total} results for {q}
      </p>
      <ResultGroup
        title="Students"
        icon={GraduationCap}
        count={students?.count ?? 0}
        moreHref={`/students?q=${encodeURIComponent(q)}`}
        moreLabel="Open in the student list"
      >
        {(students?.data ?? []).map((s) => {
          const meta = statusMeta(s.status);
          return (
            <Row
              key={s.id}
              href={`/students/${s.id}${from}`}
              title={s.full_name ?? ""}
              detail={[studentNo(s.student_no), s.courses_label, s.guardian_name ? `Guardian: ${s.guardian_name}` : null].filter(Boolean).join(" · ")}
              badge={s.archived_at ? <Badge tone="neutral">Archived</Badge> : <Badge tone={meta.tone}>{meta.label}</Badge>}
            />
          );
        })}
      </ResultGroup>
      <ResultGroup
        title="Teachers"
        icon={UserRound}
        count={teachers?.count ?? 0}
        moreHref={`/teachers?q=${encodeURIComponent(q)}`}
        moreLabel="Open in the teacher list"
      >
        {(teachers?.data ?? []).map((t) => (
          <Row
            key={t.id}
            href={`/teachers/${t.id}${from}`}
            title={t.full_name ?? ""}
            detail={t.courses_label ?? "No courses yet"}
            badge={<Badge tone={t.status === "active" ? "success" : "neutral"}>{t.status === "active" ? "Active" : "Inactive"}</Badge>}
          />
        ))}
      </ResultGroup>
      <ResultGroup
        title="Receipts"
        icon={Receipt}
        count={receipts?.count ?? 0}
        moreHref={`/billing/receipts?q=${encodeURIComponent(q)}`}
        moreLabel="Open in the receipt list"
      >
        {(receipts?.data ?? []).map((r) => (
          <Row
            key={r.id}
            href={`/billing/receipts/${r.id}${from}`}
            title={r.receipt_no}
            detail={[formatDate(`${r.paid_on}T12:00:00+09:00`), r.payer_name].filter(Boolean).join(" · ")}
            badge={
              r.voided_at ? (
                <Badge tone="neutral">Voided</Badge>
              ) : (
                <span className="text-body font-medium whitespace-nowrap text-gray-900 tabular">
                  {r.kind === "refund" ? "−" : ""}
                  {formatWon(r.amount)}
                </span>
              )
            }
          />
        ))}
      </ResultGroup>
    </div>
  );
}

function ResultGroup({
  title,
  icon: Icon,
  count,
  moreHref,
  moreLabel,
  children,
}: {
  title: string;
  icon: typeof Search;
  count: number;
  moreHref: string;
  moreLabel: string;
  children: ReactNode;
}) {
  return (
    <Card className="min-w-0 self-start">
      <CardHeader
        title={
          <span className="flex items-center gap-2">
            <Icon aria-hidden="true" className="size-4 text-gray-500" />
            {title}
            <span className="text-small font-normal text-gray-500 tabular">{count}</span>
          </span>
        }
      />
      {count === 0 ? (
        <p className="px-4 pb-4 text-small text-gray-500">No matches.</p>
      ) : (
        <>
          <ul className="divide-y divide-gray-100 border-t border-gray-100">{children}</ul>
          {count > LIMIT ? (
            <p className="border-t border-gray-100 px-4 py-2.5 text-small text-gray-600">
              Showing {LIMIT} of {count}.{" "}
              <Link href={moreHref} className="text-primary-700 underline-offset-2 hover:underline">
                {moreLabel}
              </Link>
            </p>
          ) : null}
        </>
      )}
    </Card>
  );
}

function Row({ href, title, detail, badge }: { href: string; title: string; detail: string; badge: ReactNode }) {
  return (
    <li>
      <Link href={href} className="flex min-h-11 items-center gap-3 px-4 py-2 hover:bg-gray-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary-600">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-body font-medium text-gray-900">{title}</span>
          {detail ? <span className="block truncate text-small text-gray-500">{detail}</span> : null}
        </span>
        <span className="shrink-0">{badge}</span>
      </Link>
    </li>
  );
}
