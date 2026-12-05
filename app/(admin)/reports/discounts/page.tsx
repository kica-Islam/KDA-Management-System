import type { Metadata } from "next";
import { ReportPage } from "@/components/reports/report-view";

export const metadata: Metadata = { title: "Discounts · Reports" };

export default function Page({ searchParams }: PageProps<"/reports/discounts">) {
  return <ReportPage slug="discounts" searchParams={searchParams} />;
}
