import type { Metadata } from "next";
import { ReportPage } from "@/components/reports/report-view";

export const metadata: Metadata = { title: "Transport · Reports" };

export default function Page({ searchParams }: PageProps<"/reports/transport">) {
  return <ReportPage slug="transport" searchParams={searchParams} />;
}
