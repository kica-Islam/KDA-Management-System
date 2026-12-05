import { CircleAlert, HandCoins, HeartHandshake, Users } from "lucide-react";
import type { ReactNode } from "react";
import { Card, CardHeader } from "@/components/ui/card";
import { ExportButton } from "@/components/ui/export-button";
import { KpiCard, KpiGrid } from "@/components/ui/kpi-card";
import type { DiscountTotals } from "@/lib/discounts";
import { formatWon } from "@/lib/format";

/**
 * "Total Discount Given" (spec 9.3): Zakat, Special and the number of students
 * for a range of months, from the discount ledger.
 */
export function DiscountTotalsPanel({
  totals,
  period,
  picker,
  exportHref,
  footer,
}: {
  totals: DiscountTotals;
  /** "Jan 2026 – Dec 2026" */
  period: string;
  picker: ReactNode;
  exportHref: string;
  footer?: ReactNode;
}) {
  return (
    <Card>
      <CardHeader
        title="Total discount given"
        description={`${period}. From the discount ledger, written with each month's bill and never recalculated.`}
        actions={<ExportButton href={exportHref} />}
      />
      <div className="flex flex-col gap-4 p-4 md:p-5">
        {picker}
        <KpiGrid className={totals.notSet > 0 ? "xl:grid-cols-4" : "xl:grid-cols-3"}>
          <KpiCard compact icon={HeartHandshake} label="Zakat" value={formatWon(totals.zakat)} />
          <KpiCard compact icon={HandCoins} label="Special" value={formatWon(totals.special)} />
          {totals.notSet > 0 ? (
            <KpiCard compact icon={CircleAlert} label="No fund set" value={formatWon(totals.notSet)} tone="alert" detail="Agreed fees without a fund" />
          ) : null}
          <KpiCard
            compact
            icon={Users}
            label="Students"
            value={totals.students}
            detail={`${formatWon(totals.total)} in all, ${totals.lines} bill ${totals.lines === 1 ? "line" : "lines"}`}
          />
        </KpiGrid>
        {footer}
      </div>
    </Card>
  );
}
