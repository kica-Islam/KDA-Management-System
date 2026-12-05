import type { Metadata } from "next";
import { ReportPage } from "@/components/reports/report-view";

export const metadata: Metadata = { title: "Admission · Reports" };

export default function Page({ searchParams }: PageProps<"/reports/admission">) {
  return <ReportPage slug="admission" searchParams={searchParams} />;
}
