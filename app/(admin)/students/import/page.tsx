import type { Metadata } from "next";
import { SectionHeader } from "@/components/shell/section-header";
import { ImportForm } from "./import-form";

export const metadata: Metadata = { title: "Import · Students" };

export default function ImportStudentsPage() {
  return (
    <div className="flex flex-col gap-5">
      <SectionHeader
        sectionSlug="students"
        title="Import Students"
        subtitle="Add many existing students at once from a CSV or Excel file. Nothing is saved until you press Import."
      />
      <ImportForm />
    </div>
  );
}
