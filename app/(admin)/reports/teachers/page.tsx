import type { Metadata } from "next";
import { ReportPage } from "@/components/reports/report-view";

export const metadata: Metadata = { title: "Teachers · Reports" };

export default function Page({ searchParams }: PageProps<"/reports/teachers">) {
  return <ReportPage slug="teachers" searchParams={searchParams} />;
}
