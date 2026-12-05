import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ClassForm } from "@/components/classes/class-form";
import { PageHeader } from "@/components/ui/page-header";
import { getCurrentAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { loadClassFormData } from "../class-form-data";

export const metadata: Metadata = { title: "New Class · Classes" };

export default function NewClassPage() {
  return (
    <div className="flex flex-col gap-5">
      <Link
        href="/classes"
        className="-ml-2 inline-flex h-9 items-center gap-1.5 self-start rounded-sm px-2 text-body text-gray-600 hover:bg-gray-100 hover:text-gray-900"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        Back
      </Link>
      <PageHeader title="New class" subtitle="After saving, add students from the class page or from a student's Courses & Schedule tab." />
      <Suspense fallback={<div className="h-[640px] animate-pulse rounded-md bg-gray-100" />}>
        <Content />
      </Suspense>
    </div>
  );
}

async function Content() {
  const [supabase] = await Promise.all([createClient(), getCurrentAdmin()]);
  const data = await loadClassFormData(supabase);
  return (
    <ClassForm
      classId={null}
      hasMembers={false}
      cancelHref="/classes"
      {...data}
      defaults={{ name: "", course_id: "", track_id: "", teacher_id: "", room_id: "", capacity: "", status: "active", note: "", slots: [] }}
    />
  );
}
