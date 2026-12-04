import type { Metadata } from "next";
import { StudentListPage } from "../student-list";

export const metadata: Metadata = { title: "Archived · Students" };

export default function Page({ searchParams }: PageProps<"/students/archived">) {
  return <StudentListPage view="archived" searchParams={searchParams} />;
}
