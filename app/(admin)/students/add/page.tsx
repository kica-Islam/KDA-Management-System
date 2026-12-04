import type { Metadata } from "next";
import { Suspense } from "react";
import { SectionHeader } from "@/components/shell/section-header";
import { seoulToday } from "@/lib/age";
import { getCurrentAdmin } from "@/lib/auth";
import { countryNames } from "@/lib/countries";
import { loadCourses } from "@/lib/courses";
import { phoneCountries } from "@/lib/phone";
import { createClient } from "@/lib/supabase/server";
import { AddStudentForm } from "./add-student-form";

export const metadata: Metadata = { title: "Add Student · Students" };

export default function AddStudentPage() {
  return (
    <div className="flex flex-col gap-5">
      <SectionHeader
        sectionSlug="students"
        title="Add Student"
        subtitle="For students who enroll at the office. No email is sent. A student with the same name and email is refused."
      />
      <Suspense fallback={<div className="h-[640px] animate-pulse rounded-md bg-gray-100" />}>
        <AddStudentContent />
      </Suspense>
    </div>
  );
}

async function AddStudentContent() {
  await getCurrentAdmin();
  const supabase = await createClient();
  const courses = await loadCourses(supabase);
  return (
    <AddStudentForm
      courses={courses}
      countries={countryNames()}
      phoneCountries={phoneCountries()}
      currentYear={seoulToday().y}
    />
  );
}
