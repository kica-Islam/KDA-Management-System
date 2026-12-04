import type { Metadata } from "next";
import { Suspense } from "react";
import { SectionHeader } from "@/components/shell/section-header";
import { seoulToday, toIsoDate } from "@/lib/age";
import { loadCourses } from "@/lib/courses";
import { createClient } from "@/lib/supabase/server";
import { NewCouponForm } from "./new-coupon-form";

export const metadata: Metadata = { title: "New Coupon · Scholarships" };

export default function NewCouponPage() {
  return (
    <div className="flex flex-col gap-5">
      <SectionHeader
        sectionSlug="scholarships"
        title="New Coupon"
        subtitle="The code is made for you. Give it to the family; they enter it on the enrollment form, or you apply it on the student's profile."
      />
      <Suspense fallback={<div className="h-[560px] animate-pulse rounded-md bg-gray-100" />}>
        <NewCouponContent />
      </Suspense>
    </div>
  );
}

async function NewCouponContent() {
  const courses = await loadCourses(await createClient());
  const today = toIsoDate(seoulToday());
  return (
    <NewCouponForm
      courses={courses.map((c) => ({ id: c.id, code: c.code, name: c.name, fee: c.monthly_fee }))}
      today={today}
    />
  );
}
