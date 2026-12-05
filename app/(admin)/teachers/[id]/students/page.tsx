import { Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { type Column, DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { studentNo } from "@/lib/students";
import { createClient } from "@/lib/supabase/server";
import { formatDay } from "@/lib/teaching";
import { loadTeacherStudents, type TeacherStudent } from "@/lib/teachers";
import { TeacherShell } from "../teacher-shell";

export const metadata: Metadata = { title: "Students · Teacher" };

export default function TeacherStudentsPage({ params, searchParams }: PageProps<"/teachers/[id]/students">) {
  return (
    <TeacherShell params={params} searchParams={searchParams} tab="students">
      {({ teacher }) => <Content teacherId={teacher.id} />}
    </TeacherShell>
  );
}

async function Content({ teacherId }: { teacherId: string }) {
  const students = await loadTeacherStudents(await createClient(), teacherId);
  const from = `from=${encodeURIComponent(`/teachers/${teacherId}/students`)}`;
  const columns: Column<TeacherStudent>[] = [
    {
      key: "student",
      header: "Student",
      cell: (s) => (
        <span className="flex flex-col">
          <Link href={`/students/${s.student_id}?${from}`} className="font-medium text-gray-900 hover:text-primary-700 hover:underline">
            {s.student_name}
          </Link>
          <span className="text-small text-gray-500 tabular">{studentNo(s.student_no)}</span>
        </span>
      ),
    },
    { key: "gender", header: "Gender", cell: (s) => (s.gender === "male" ? "Male" : s.gender === "female" ? "Female" : "—") },
    {
      key: "classes",
      header: "Classes",
      cell: (s) => (
        <ul className="flex flex-col gap-0.5">
          {s.classes.map((c) => (
            <li key={c.id}>
              <Link href={`/classes/${c.id}?${from}`} className="hover:text-primary-700 hover:underline">
                {c.name}
              </Link>
              <span className="text-small text-gray-500"> · since {formatDay(c.joined_on)}</span>
            </li>
          ))}
        </ul>
      ),
    },
  ];
  return (
    <DataTable
      caption="Students in this teacher's classes"
      columns={columns}
      rows={students}
      rowKey={(s) => s.student_id}
      footer={
        students.length ? (
          <p className="px-4 py-3 text-small text-gray-600">
            {students.length} {students.length === 1 ? "student" : "students"} in active classes
          </p>
        ) : undefined
      }
      empty={<EmptyState icon={Users} title="No students in this teacher's active classes." />}
    />
  );
}
