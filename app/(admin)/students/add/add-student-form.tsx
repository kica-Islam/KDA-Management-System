"use client";

import { CircleCheck, UserPlus } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";
import { ContactFields, CourseFields, ReferralFields, StudentDetailsFields, YesNo } from "@/components/students/fields";
import { Button, buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { describedBy, Field, Input, Select, Textarea } from "@/components/ui/field";
import type { ActionResult } from "@/lib/action-result";
import type { CourseOption } from "@/lib/enrollment";
import { keepValuesOnSubmit } from "@/lib/form";
import { type AddedStudent, addStudent } from "../actions";

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-4 border-t border-gray-200 px-4 py-5 first:border-t-0 md:px-6 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-8">
      <div>
        <h2 className="text-h3 text-gray-900">{title}</h2>
        {description ? <p className="mt-1 text-small text-gray-500">{description}</p> : null}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

/** Add a student by hand (spec 5.6): same fields as the public form, plus status, agreed fee and a note. */
export function AddStudentForm({
  courses,
  countries,
  phoneCountries,
  currentYear,
}: {
  courses: CourseOption[];
  countries: string[];
  phoneCountries: { code: string; label: string }[];
  currentYear: number;
}) {
  const [round, setRound] = useState(0);
  return <AddStudentRound key={round} {...{ courses, countries, phoneCountries, currentYear }} onAnother={() => setRound((r) => r + 1)} />;
}

function AddStudentRound({
  courses,
  countries,
  phoneCountries,
  currentYear,
  onAnother,
}: {
  courses: CourseOption[];
  countries: string[];
  phoneCountries: { code: string; label: string }[];
  currentYear: number;
  onAnother: () => void;
}) {
  const [state, dispatch, pending] = useActionState(addStudent, null as ActionResult<AddedStudent> | null);
  const [transport, setTransport] = useState<"yes" | "no">("no");
  const [agreed, setAgreed] = useState("");
  const [existing, setExisting] = useState<"yes" | "no">("yes");
  const [chargeAdmission, setChargeAdmission] = useState(false);
  const errors = state && !state.ok ? (state.fieldErrors ?? {}) : {};

  if (state?.ok) {
    return (
      <Card>
        <div className="flex flex-col items-start gap-4 px-4 py-8 md:px-6">
          <p className="flex items-center gap-2 text-h3 text-gray-900">
            <CircleCheck aria-hidden="true" className="size-6 text-success-text" />
            {state.data.name} was added as #{state.data.studentNo}.
          </p>
          <p className="text-body text-gray-700">No email was sent. The record is saved to the audit log.</p>
          <div className="flex flex-wrap gap-2">
            <Link href={`/students/${state.data.id}?from=${encodeURIComponent("/students")}`} className={buttonClass("primary")}>
              Open profile
            </Link>
            <Button variant="secondary" icon={<UserPlus aria-hidden="true" className="size-4" />} onClick={onAnother}>
              Add another student
            </Button>
          </div>
        </div>
      </Card>
    );
  }

  return (
    <Card>
      <form onSubmit={keepValuesOnSubmit(dispatch)} noValidate>
        <Section title="Student" description="Date of birth, gender and the other details are optional here.">
          <StudentDetailsFields strict={false} errors={errors} countries={countries} idPrefix="add-" currentYear={currentYear} />
        </Section>
        <Section title="Guardian and contact" description="Email and phone are required.">
          <ContactFields
            guardianRequired={false}
            addressRequired={transport === "yes"}
            errors={errors}
            phoneCountries={phoneCountries}
            idPrefix="add-"
          />
        </Section>
        <Section title="Course and schedule" description="One course. Add more courses from the profile.">
          <div className="flex flex-col gap-4">
            <CourseFields courses={courses} strict={false} errors={errors} idPrefix="add-" />
            <div className="grid gap-4 sm:grid-cols-2">
              <YesNo name="needs_transport" legend="Uses school transport?" value={transport} onChange={setTransport} />
              <YesNo
                name="existing_student"
                legend="Already a Darul-Arqam student?"
                value={existing}
                onChange={(v) => {
                  setExisting(v);
                  setChargeAdmission(v === "no");
                }}
                hint="Students who studied here before the system started usually do not pay the admission fee."
              />
            </div>
            <label className="flex min-h-6 items-start gap-2.5 text-body text-gray-900">
              <input
                type="checkbox"
                name="charge_admission"
                checked={chargeAdmission}
                onChange={(e) => setChargeAdmission(e.target.checked)}
                className="mt-1 size-4 accent-primary-600"
              />
              <span>
                Charge admission fee
                <span className="block text-small text-gray-500">
                  Added to this course&apos;s first bill. Includes books and a school bag.
                </span>
              </span>
            </label>
            <ReferralFields strict={false} errors={errors} idPrefix="add-" />
          </div>
        </Section>
        <Section title="Status and fee" description="The fee is calculated from Settings unless you set an agreed fee.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="add-status" label="Status" required error={errors.status} hint="Enrolled starts the course this month.">
              <Select id="add-status" name="status" defaultValue="enrolled" {...describedBy("add-status", errors.status, true)}>
                <option value="enrolled">Enrolled</option>
                <option value="contacted">Contacted</option>
                <option value="pending">Pending</option>
              </Select>
            </Field>
            <div className="hidden sm:block" />
            <Field id="add-agreed" label="Agreed monthly fee (₩)" error={errors.agreed_fee} hint="Optional. Leave empty for the standard fee.">
              <Input
                id="add-agreed"
                name="agreed_fee"
                inputMode="numeric"
                value={agreed}
                onChange={(e) => setAgreed(e.target.value)}
                invalid={Boolean(errors.agreed_fee)}
                {...describedBy("add-agreed", errors.agreed_fee, true)}
              />
            </Field>
            <Field id="add-fund" label="Discount covered by" required={Boolean(agreed.trim())} error={errors.agreed_fee_fund}>
              <Select
                id="add-fund"
                name="agreed_fee_fund"
                defaultValue=""
                disabled={!agreed.trim()}
                invalid={Boolean(errors.agreed_fee_fund)}
                {...describedBy("add-fund", errors.agreed_fee_fund)}
              >
                <option value="">Choose a fund</option>
                <option value="zakat">Zakat</option>
                <option value="special">Special discount</option>
              </Select>
            </Field>
            <Field id="add-note" label="Note" hint="Optional. Saved to Notes & History." className="sm:col-span-2">
              <Textarea id="add-note" name="note" maxLength={2000} {...describedBy("add-note", undefined, true)} />
            </Field>
          </div>
        </Section>
        <div className="flex flex-col gap-3 border-t border-gray-200 px-4 py-4 md:flex-row md:items-center md:justify-end md:px-6">
          {state && !state.ok ? (
            <p role="alert" className="text-small text-danger-text md:mr-auto">
              {state.error}
            </p>
          ) : null}
          <Link href="/students" className={buttonClass("secondary")}>
            Cancel
          </Link>
          <Button type="submit" pending={pending} icon={<UserPlus aria-hidden="true" className="size-4" />}>
            Add student
          </Button>
        </div>
      </form>
    </Card>
  );
}
