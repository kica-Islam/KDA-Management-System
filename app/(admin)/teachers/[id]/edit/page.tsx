import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/ui/page-header";
import { TeacherForm } from "@/components/teachers/teacher-form";
import { seoulToday, toIsoDate } from "@/lib/age";
import { getCurrentAdmin } from "@/lib/auth";
import { loadCourses } from "@/lib/courses";
import { createClient } from "@/lib/supabase/server";
import { loadTeacher } from "@/lib/teachers";

export const metadata: Metadata = { title: "Edit Teacher · Teachers" };

export default function EditTeacherPage({ params }: PageProps<"/teachers/[id]/edit">) {
  return (
    <Suspense fallback={<div className="h-[640px] animate-pulse rounded-md bg-gray-100" />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: PageProps<"/teachers/[id]/edit">["params"] }) {
  const [{ id }, supabase] = await Promise.all([params, createClient(), getCurrentAdmin()]);
  const teacher = await loadTeacher(supabase, id);
  if (!teacher) notFound();
  const courses = await loadCourses(supabase, { includeInactive: true });
  const name = `${teacher.first_name} ${teacher.last_name}`;
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title={`Edit ${name}`} subtitle="Changes are saved in the audit log. Salary is changed on the profile, by a Super Admin." />
      <TeacherForm
        teacherId={teacher.id}
        today={toIsoDate(seoulToday())}
        canSetSalary={false}
        cancelHref={`/teachers/${teacher.id}`}
        courses={courses.map((c) => ({ id: c.id, name: c.name, tracks: c.tracks.map((t) => ({ id: t.id, name: t.name })) }))}
        defaults={{
          first_name: teacher.first_name,
          last_name: teacher.last_name,
          gender: teacher.gender,
          phone: teacher.phone ?? "",
          email: teacher.email ?? "",
          address: teacher.address ?? "",
          languages: teacher.languages.join(", "),
          joined_on: teacher.joined_on,
          employment_type: teacher.employment_type,
          status: teacher.status,
          left_on: teacher.left_on ?? "",
          notes: teacher.notes ?? "",
          teaches: teacher.courses.map((c) => (c.track_id ? `track:${c.course_id}:${c.track_id}` : `course:${c.course_id}`)),
        }}
      />
    </div>
  );
}
