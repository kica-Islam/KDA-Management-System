import type { Metadata } from "next";
import { ReportPage } from "@/components/reports/report-view";

export const metadata: Metadata = { title: "Enrollment · Reports" };

export default function Page({ searchParams }: PageProps<"/reports/enrollment">) {
  return <ReportPage slug="enrollment" searchParams={searchParams} />;
}
