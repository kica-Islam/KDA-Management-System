import type { Metadata } from "next";
import { StudentListPage } from "../student-list";

export const metadata: Metadata = { title: "New Applications · Students" };

export default function Page({ searchParams }: PageProps<"/students/new-applications">) {
  return <StudentListPage view="new" searchParams={searchParams} />;
}
