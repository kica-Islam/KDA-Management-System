import { ArrowLeft } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EmailReceiptButton, PrintButton } from "@/components/billing/receipt-toolbar";
import { cn } from "@/lib/cn";
import { UUID_RE } from "@/lib/billing";
import { formatDate, formatDateTime, formatMonthLong, formatWon } from "@/lib/format";
import { loadReceipt } from "@/lib/receipts";
import { safeReturnPath } from "@/lib/students";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Receipt · Billing" };

export default function ReceiptPage({ params, searchParams }: PageProps<"/billing/receipts/[id]">) {
  return (
    <Suspense fallback={<div className="mx-auto h-[600px] max-w-[640px] animate-pulse rounded-md bg-gray-100" />}>
      <ReceiptContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function ReceiptContent({
  params,
  searchParams,
}: {
  params: PageProps<"/billing/receipts/[id]">["params"];
  searchParams: PageProps<"/billing/receipts/[id]">["searchParams"];
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  if (!UUID_RE.test(id)) notFound();
  const supabase = await createClient();
  const r = await loadReceipt(supabase, id);
  if (!r) notFound();

  const paper = (Array.isArray(sp.paper) ? sp.paper[0] : sp.paper) === "a4" ? "a4" : "a5";
  const fromRaw = Array.isArray(sp.from) ? sp.from[0] : sp.from;
  const back = fromRaw
    ? safeReturnPath(fromRaw, "/billing/receipts")
    : r.studentId
      ? `/students/${r.studentId}/billing`
      : r.familyId
        ? `/billing/families/${r.familyId}`
        : "/billing/receipts";
  const org = r.organization;
  const refund = r.kind === "refund";
  const several = new Set(r.months.map((m) => m.studentName)).size > 1;
  const paidOn = formatDate(`${r.paidOn}T12:00:00+09:00`);
  const keep = fromRaw ? `&from=${encodeURIComponent(fromRaw)}` : "";

  return (
    <div className="flex flex-col gap-5">
      {/* Paper size for the browser's print dialog. */}
      <style>{`@page { size: ${paper === "a4" ? "A4" : "A5"}; margin: 12mm; }`}</style>

      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          href={back}
          className="-ml-2 inline-flex h-9 items-center gap-1.5 rounded-sm px-2 text-body text-gray-600 hover:bg-gray-100 hover:text-gray-900"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          Back
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Paper size" className="flex rounded-sm border border-gray-300 bg-white p-0.5">
            {(["a5", "a4"] as const).map((p) => (
              <Link
                key={p}
                href={`?paper=${p}${keep}`}
                replace
                scroll={false}
                aria-current={paper === p ? "true" : undefined}
                className={cn(
                  "inline-flex h-10 min-w-11 items-center justify-center rounded-[4px] px-2.5 text-body md:h-8",
                  paper === p ? "bg-primary-100 font-medium text-primary-700" : "text-gray-600 hover:bg-gray-50",
                )}
              >
                {p.toUpperCase()}
              </Link>
            ))}
          </div>
          {!refund ? (
            <EmailReceiptButton
              paymentId={r.id}
              sentBefore={r.emailCount > 0}
              disabledReason={r.voidedAt ? "This payment is voided." : !r.email ? "No email address on file." : undefined}
            />
          ) : null}
          <PrintButton />
        </div>
      </div>

      {r.emailCount > 0 ? (
        <p className="text-small text-gray-500 print:hidden">
          Emailed {r.emailCount === 1 ? "once" : `${r.emailCount} times`}, last on {formatDateTime(r.emailedAt)}.
        </p>
      ) : null}

      <article
        aria-label={`Receipt ${r.receiptNo}`}
        className={cn(
          "relative mx-auto w-full rounded-md border border-gray-200 bg-white p-6 shadow-sm md:p-8 print:rounded-none print:border-0 print:p-0 print:shadow-none",
          paper === "a4" ? "max-w-[760px]" : "max-w-[560px]",
        )}
      >
        {r.voidedAt ? (
          <p className="mb-4 rounded-sm border border-danger-text px-3 py-2 text-center text-body font-semibold text-danger-text uppercase">
            Void · {r.voidReason}
          </p>
        ) : null}

        <header className="flex flex-col gap-4 border-b border-gray-200 pb-4 sm:flex-row sm:items-start sm:justify-between print:flex-row print:items-start print:justify-between">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <Logo size={64} preload />
            <div className="min-w-0">
              <p className="text-h2 text-primary-900">{org.name || "Darul-Arqam"}</p>
              {org.name_arabic ? (
                <p className="text-body text-gray-700">
                  <span lang="ar" dir="rtl">
                    {org.name_arabic}
                  </span>
                </p>
              ) : null}
              <p className="mt-1 text-small text-gray-600">{org.address_english || org.address}</p>
              <p className="text-small text-gray-600">
                {[org.phone, org.email, org.website].filter(Boolean).join(" · ")}
              </p>
            </div>
          </div>
          <div className="shrink-0 sm:text-right print:text-right">
            <h1 className="text-h3 text-gray-900">
              {refund ? "Refund" : "Receipt"}
              <span className="sr-only"> {r.receiptNo}</span>
            </h1>
            <p className="text-body font-medium text-gray-900 tabular">{r.receiptNo}</p>
            <p className="text-small text-gray-600">{paidOn}</p>
          </div>
        </header>

        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 border-b border-gray-200 py-4 text-body">
          <dt className="text-gray-600">{several ? "Family" : "Student"}</dt>
          <dd className="text-gray-900">
            {r.payerName}
            {!several && r.months[0]?.studentNo ? <span className="text-gray-500 tabular"> #{r.months[0].studentNo}</span> : null}
          </dd>
          <dt className="text-gray-600">Method</dt>
          <dd className="text-gray-900">
            {r.method}
            {r.reference ? <span className="text-gray-600"> · {r.reference}</span> : null}
          </dd>
          {r.receivedBy ? (
            <>
              <dt className="text-gray-600">{refund ? "Recorded by" : "Received by"}</dt>
              <dd className="text-gray-900">{r.receivedBy}</dd>
            </>
          ) : null}
        </dl>

        <table className="mt-4 w-full border-collapse text-body">
          <caption className="sr-only">Months covered by this {refund ? "refund" : "payment"}</caption>
          <thead>
            <tr className="border-b border-gray-200 text-left text-caption text-gray-600">
              <th scope="col" className="py-2 pr-3 font-medium">
                Item
              </th>
              <th scope="col" className="py-2 pl-3 text-right font-medium">
                Amount
              </th>
            </tr>
          </thead>
          {r.months.map((m) => (
            <tbody key={m.billId} className="border-b border-gray-200">
              <tr>
                <th scope="rowgroup" colSpan={2} className="pt-3 pb-1 text-left font-semibold text-gray-900">
                  {formatMonthLong(m.month)}
                  {several ? <span className="font-normal text-gray-600"> · {m.studentName}</span> : null}
                </th>
              </tr>
              {m.lines.map((l, i) => (
                <tr key={i} className="text-gray-700">
                  <td className="py-0.5 pr-3">
                    <span className={l.waived ? "line-through" : undefined}>{l.label}</span>
                    {l.waived ? <span className="text-small text-gray-500"> (waived)</span> : null}
                    {l.discount > 0 ? (
                      <span className="block text-small text-gray-500">
                        {formatWon(l.standard)} less a discount of {formatWon(l.discount)}
                      </span>
                    ) : null}
                  </td>
                  <td className="py-0.5 pl-3 text-right tabular">{formatWon(l.waived ? 0 : l.amount)}</td>
                </tr>
              ))}
              <tr className="text-gray-900">
                <td className="pt-1 pr-3 text-small text-gray-600">Month total</td>
                <td className="pt-1 pl-3 text-right text-small tabular">{formatWon(m.charges)}</td>
              </tr>
              <tr className="font-medium text-gray-900">
                <td className="pr-3 pb-3">{refund ? "Refunded for this month" : "Paid with this receipt"}</td>
                <td className="pb-3 pl-3 text-right tabular">{formatWon(m.allocated)}</td>
              </tr>
            </tbody>
          ))}
        </table>

        <dl className="mt-4 flex flex-col gap-1 text-body">
          <div className="flex justify-between gap-4">
            <dt className="text-h3 text-gray-900">{refund ? "Amount refunded" : "Amount paid"}</dt>
            <dd className="text-h3 text-gray-900 tabular">{formatWon(Math.abs(r.amount))}</dd>
          </div>
          {!refund ? (
            <div className="flex justify-between gap-4 text-gray-700">
              <dt>Balance remaining (all months)</dt>
              <dd className="tabular">{formatWon(r.outstanding)}</dd>
            </div>
          ) : null}
        </dl>

        {r.note ? <p className="mt-4 text-small text-gray-600">Note: {r.note}</p> : null}
        {org.receipt_footer ? (
          <p className="mt-6 border-t border-gray-200 pt-3 text-center text-small text-gray-600">{org.receipt_footer}</p>
        ) : null}
      </article>
    </div>
  );
}
