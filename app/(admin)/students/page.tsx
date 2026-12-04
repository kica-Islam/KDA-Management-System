import type { Metadata } from "next";
import { StudentListPage } from "./student-list";

export const metadata: Metadata = { title: "All Students · Students" };

export default function Page({ searchParams }: PageProps<"/students">) {
  return <StudentListPage view="all" searchParams={searchParams} />;
}
