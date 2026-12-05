import type { Metadata } from "next";
import { ReportPage } from "@/components/reports/report-view";

export const metadata: Metadata = { title: "Reconciliation · Reports" };

export default function Page({ searchParams }: PageProps<"/reports/reconciliation">) {
  return <ReportPage slug="reconciliation" searchParams={searchParams} />;
}
