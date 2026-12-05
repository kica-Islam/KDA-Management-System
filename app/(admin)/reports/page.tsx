import type { Metadata } from "next";
import { ReportPage } from "@/components/reports/report-view";

export const metadata: Metadata = { title: "Students · Reports" };

export default function Page({ searchParams }: PageProps<"/reports">) {
  return <ReportPage slug="" searchParams={searchParams} />;
}
