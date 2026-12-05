import type { Metadata } from "next";
import { ReportPage } from "@/components/reports/report-view";

export const metadata: Metadata = { title: "Attendance · Reports" };

export default function Page({ searchParams }: PageProps<"/reports/attendance">) {
  return <ReportPage slug="attendance" searchParams={searchParams} />;
}
