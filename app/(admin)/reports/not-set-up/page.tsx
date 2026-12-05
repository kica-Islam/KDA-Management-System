import type { Metadata } from "next";
import { ReportPage } from "@/components/reports/report-view";

export const metadata: Metadata = { title: "Not set up · Reports" };

export default function Page({ searchParams }: PageProps<"/reports/not-set-up">) {
  return <ReportPage slug="not-set-up" searchParams={searchParams} />;
}
