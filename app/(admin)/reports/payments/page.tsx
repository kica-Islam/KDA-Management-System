import type { Metadata } from "next";
import { ReportPage } from "@/components/reports/report-view";

export const metadata: Metadata = { title: "Payments · Reports" };

export default function Page({ searchParams }: PageProps<"/reports/payments">) {
  return <ReportPage slug="payments" searchParams={searchParams} />;
}
