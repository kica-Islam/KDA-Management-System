"use client";

import { CircleCheck, TicketPercent } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";
import { ChoiceGroup } from "@/components/students/fields";
import { Button, buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CopyButton } from "@/components/ui/copy-button";
import { describedBy, Field, Input, Select, Textarea } from "@/components/ui/field";
import type { ActionResult } from "@/lib/action-result";
import { formatWon } from "@/lib/format";
import { keepValuesOnSubmit } from "@/lib/form";
import { type CreatedCoupon, createCoupon } from "../actions";

type CourseLite = { id: string; code: string; name: string; fee: number };

export function NewCouponForm({ courses, today }: { courses: CourseLite[]; today: string }) {
  const [round, setRound] = useState(0);
  return <NewCouponRound key={round} courses={courses} today={today} onAnother={() => setRound((r) => r + 1)} />;
}

function NewCouponRound({ courses, today, onAnother }: { courses: CourseLite[]; today: string; onAnother: () => void }) {
  const [state, dispatch, pending] = useActionState(createCoupon, null as ActionResult<CreatedCoupon> | null);
  const [courseId, setCourseId] = useState("");
  const [kind, setKind] = useState<"percent" | "fixed">("percent");
  const [value, setValue] = useState("");
  const errors = state && !state.ok ? (state.fieldErrors ?? {}) : {};

  if (state?.ok) {
    return (
      <Card>
        <div className="flex flex-col items-start gap-4 px-4 py-8 md:px-6">
          <p className="flex items-center gap-2 text-h3 text-gray-900">
            <CircleCheck aria-hidden="true" className="size-6 text-success-text" />
            Coupon created for {state.data.occasion}.
          </p>
          <div className="flex flex-wrap items-center gap-3 rounded-md border border-gray-200 bg-gray-50 px-4 py-3">
            <span className="font-mono text-h2 tracking-wide text-gray-900 select-all">{state.data.code}</span>
            <CopyButton text={state.data.code} label={`Copy code ${state.data.code}`} size="sm">
              Copy code
            </CopyButton>
          </div>
          <p className="max-w-prose text-body text-gray-700">
            Send this code to the family. It has no look-alike characters, so it is easy to type from a WhatsApp message.
          </p>
          <div className="flex flex-wrap gap-2">
            <Link href="/scholarships" className={buttonClass("primary")}>
              View coupons
            </Link>
            <Button variant="secondary" icon={<TicketPercent aria-hidden="true" className="size-4" />} onClick={onAnother}>
              Create another coupon
            </Button>
          </div>
        </div>
      </Card>
    );
  }

  const course = courses.find((c) => c.id === courseId);
  const prefix = courseId === "all" ? "ALL" : (course?.code ?? "COURSE");
  const amount = Number(value.replace(/[\s,₩%]/g, ""));
  const validAmount = Number.isInteger(amount) && amount > 0 && (kind === "fixed" || amount <= 100);
  const stamp = `${today.slice(2, 4)}${today.slice(5, 7)}${today.slice(8, 10)}`;
  const codePreview = `${prefix}-${stamp}-····-${kind === "fixed" ? "F" : ""}${validAmount ? amount : "…"}`;
  const affected = courseId === "all" ? courses : course ? [course] : [];
  const fees = Array.from(new Set(affected.map((c) => c.fee)));
  const after = (fee: number) => Math.max(0, kind === "percent" ? fee - Math.round((fee * amount) / 100) : fee - amount);

  return (
    <Card>
      <form onSubmit={keepValuesOnSubmit(dispatch)} noValidate className="grid gap-x-8 gap-y-5 px-4 py-5 md:px-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="grid min-w-0 gap-4 sm:grid-cols-2">
          <Field id="cp-occasion" label="Occasion" required error={errors.occasion} hint="e.g. Ramadan 2027 Zakat" className="sm:col-span-2">
            <Input id="cp-occasion" name="occasion" maxLength={120} invalid={Boolean(errors.occasion)} {...describedBy("cp-occasion", errors.occasion, true)} />
          </Field>
          <Field id="cp-course" label="Applies to" required error={errors.course_id} className="sm:col-span-2">
            <Select
              id="cp-course"
              name="course_id"
              value={courseId}
              onChange={(e) => setCourseId(e.target.value)}
              invalid={Boolean(errors.course_id)}
              {...describedBy("cp-course", errors.course_id)}
            >
              <option value="">Choose a course</option>
              <option value="all">All courses</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <ChoiceGroup
            name="kind"
            legend="Discount type"
            type="radio"
            required
            value={kind}
            onChange={(v) => setKind(v as "percent" | "fixed")}
            options={[
              { value: "percent", label: "Percentage" },
              { value: "fixed", label: "Fixed amount (₩)" },
            ]}
            error={errors.kind}
            hint="100% is a full scholarship."
          />
          <Field
            id="cp-value"
            label={kind === "percent" ? "Discount (%)" : "Discount (₩ a month)"}
            required
            error={errors.value}
            hint={kind === "percent" ? "1 to 100" : "Whole won, e.g. 30000"}
          >
            <Input
              id="cp-value"
              name="value"
              inputMode="numeric"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              invalid={Boolean(errors.value)}
              {...describedBy("cp-value", errors.value, true)}
            />
          </Field>
          <ChoiceGroup
            name="fund"
            legend="Paid from"
            type="radio"
            required
            options={[
              { value: "zakat", label: "Zakat" },
              { value: "special", label: "Special discount" },
            ]}
            error={errors.fund}
            hint="Zakat coupons ask the family to confirm they qualify for Zakat."
          />
          <div className="hidden sm:block" />
          <Field id="cp-expires" label="Expiry date" error={errors.expires_on} hint="Optional. Usable until the end of this day.">
            <Input
              id="cp-expires"
              name="expires_on"
              type="date"
              min={today}
              invalid={Boolean(errors.expires_on)}
              {...describedBy("cp-expires", errors.expires_on, true)}
            />
          </Field>
          <Field id="cp-limit" label="Usage limit" required error={errors.usage_limit} hint="How many students can use it.">
            <Input
              id="cp-limit"
              name="usage_limit"
              inputMode="numeric"
              defaultValue="1"
              invalid={Boolean(errors.usage_limit)}
              {...describedBy("cp-limit", errors.usage_limit, true)}
            />
          </Field>
          <Field id="cp-desc" label="Description" error={errors.description} hint="Internal note. Families never see it." className="sm:col-span-2">
            <Textarea id="cp-desc" name="description" maxLength={500} {...describedBy("cp-desc", errors.description, true)} />
          </Field>
        </div>

        <aside className="flex flex-col gap-3 self-start rounded-md border border-gray-200 bg-gray-50 p-4" aria-label="Preview">
          <div>
            <p className="text-caption text-gray-500">Code format</p>
            <p className="mt-1 font-mono text-body break-all text-gray-900">{codePreview}</p>
            <p className="mt-1 text-small text-gray-500">The 4 random characters are added when you create it.</p>
          </div>
          <div>
            <p className="text-caption text-gray-500">Monthly tuition with this coupon</p>
            {validAmount && fees.length > 0 ? (
              <ul className="mt-1 flex flex-col gap-0.5 text-body text-gray-900 tabular">
                {fees.map((fee) => (
                  <li key={fee}>
                    <span className="text-gray-500 line-through">{formatWon(fee)}</span> → {formatWon(after(fee))}
                    {fees.length > 1 ? null : courseId === "all" ? <span className="text-small text-gray-500"> (every course)</span> : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-small text-gray-500">Choose the course and the discount.</p>
            )}
            <p className="mt-1 text-small text-gray-500">The final amount is calculated by the server when the coupon is used.</p>
          </div>
        </aside>

        <div className="flex flex-col gap-3 border-t border-gray-200 pt-4 md:flex-row md:items-center md:justify-end lg:col-span-2">
          {state && !state.ok ? (
            <p role="alert" className="text-small text-danger-text md:mr-auto">
              {state.error}
            </p>
          ) : null}
          <Link href="/scholarships" className={buttonClass("secondary")}>
            Cancel
          </Link>
          <Button type="submit" pending={pending} icon={<TicketPercent aria-hidden="true" className="size-4" />}>
            Create coupon
          </Button>
        </div>
      </form>
    </Card>
  );
}
