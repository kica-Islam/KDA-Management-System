import type { Metadata } from "next";
import { ReportPage } from "@/components/reports/report-view";

export const metadata: Metadata = { title: "Outstanding · Reports" };

export default function Page({ searchParams }: PageProps<"/reports/outstanding">) {
  return <ReportPage slug="outstanding" searchParams={searchParams} />;
}
