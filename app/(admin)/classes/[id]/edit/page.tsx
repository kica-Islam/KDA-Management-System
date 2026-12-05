import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ClassForm } from "@/components/classes/class-form";
import { PageHeader } from "@/components/ui/page-header";
import { getCurrentAdmin } from "@/lib/auth";
import { loadClass } from "@/lib/classes";
import { createClient } from "@/lib/supabase/server";
import { loadClassFormData } from "../../class-form-data";

export const metadata: Metadata = { title: "Edit Class · Classes" };

export default function EditClassPage({ params }: PageProps<"/classes/[id]/edit">) {
  return (
    <Suspense fallback={<div className="h-[640px] animate-pulse rounded-md bg-gray-100" />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: PageProps<"/classes/[id]/edit">["params"] }) {
  const [{ id }, supabase] = await Promise.all([params, createClient(), getCurrentAdmin()]);
  const cls = await loadClass(supabase, id);
  if (!cls) notFound();
  const data = await loadClassFormData(supabase, { teacherId: cls.teacher_id, roomId: cls.room_id, courseId: cls.course_id });
  return (
    <div className="flex flex-col gap-5">
      <Link
        href={`/classes/${cls.id}`}
        className="-ml-2 inline-flex h-9 items-center gap-1.5 self-start rounded-sm px-2 text-body text-gray-600 hover:bg-gray-100 hover:text-gray-900"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        Back
      </Link>
      <PageHeader title={`Edit ${cls.name}`} subtitle="Changes are saved in the audit log." />
      <ClassForm
        classId={cls.id}
        hasMembers={cls.members > 0}
        cancelHref={`/classes/${cls.id}`}
        {...data}
        defaults={{
          name: cls.name,
          course_id: cls.course_id,
          track_id: cls.track_id ?? "",
          teacher_id: cls.teacher_id ?? "",
          room_id: cls.room_id ?? "",
          capacity: cls.capacity ? String(cls.capacity) : "",
          status: cls.status,
          note: cls.note ?? "",
          slots: cls.slots,
        }}
      />
    </div>
  );
}
