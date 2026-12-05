import type { Metadata } from "next";
import { ReportPage } from "@/components/reports/report-view";

export const metadata: Metadata = { title: "Collections by method · Reports" };

export default function Page({ searchParams }: PageProps<"/reports/collections">) {
  return <ReportPage slug="collections" searchParams={searchParams} />;
}
