import type { Metadata } from "next";
import { Suspense } from "react";
import { SectionHeader } from "@/components/shell/section-header";
import { TeacherForm } from "@/components/teachers/teacher-form";
import { seoulToday, toIsoDate } from "@/lib/age";
import { getCurrentAdmin } from "@/lib/auth";
import { loadCourses } from "@/lib/courses";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Add Teacher · Teachers" };

export default function AddTeacherPage() {
  return (
    <div className="flex flex-col gap-5">
      <SectionHeader
        sectionSlug="teachers"
        title="Add Teacher"
        subtitle="A record for the office. The teacher does not get a login."
      />
      <Suspense fallback={<div className="h-[640px] animate-pulse rounded-md bg-gray-100" />}>
        <Content />
      </Suspense>
    </div>
  );
}

async function Content() {
  const [admin, supabase] = await Promise.all([getCurrentAdmin(), createClient()]);
  const courses = await loadCourses(supabase);
  const today = toIsoDate(seoulToday());
  return (
    <TeacherForm
      teacherId={null}
      today={today}
      canSetSalary={admin.isSuperAdmin}
      cancelHref="/teachers"
      courses={courses.map((c) => ({ id: c.id, name: c.name, tracks: c.tracks.map((t) => ({ id: t.id, name: t.name })) }))}
      defaults={{
        first_name: "",
        last_name: "",
        gender: "",
        phone: "",
        email: "",
        address: "",
        languages: "",
        joined_on: today,
        employment_type: "part_time",
        status: "active",
        left_on: "",
        notes: "",
        teaches: [],
      }}
    />
  );
}
