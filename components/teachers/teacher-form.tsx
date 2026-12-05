"use client";

import { Save } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { saveTeacher, type SavedTeacher } from "@/app/(admin)/teachers/actions";
import { ChoiceGroup } from "@/components/students/fields";
import { Button, buttonClass } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { describedBy, Field, Input, Select, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import type { ActionResult } from "@/lib/action-result";
import { cn } from "@/lib/cn";
import { keepValuesOnSubmit } from "@/lib/form";
import { EMPLOYMENT } from "@/lib/teaching";

export type CourseChoice = { id: string; name: string; tracks: { id: string; name: string }[] };

export type TeacherDefaults = {
  first_name: string;
  last_name: string;
  gender: "male" | "female" | "";
  phone: string;
  email: string;
  address: string;
  languages: string;
  joined_on: string;
  employment_type: string;
  status: "active" | "inactive";
  left_on: string;
  notes: string;
  /** "course:<id>" or "track:<course id>:<track id>". */
  teaches: string[];
};

export function TeacherForm({
  teacherId,
  defaults,
  courses,
  today,
  canSetSalary,
  cancelHref,
}: {
  teacherId: string | null;
  defaults: TeacherDefaults;
  courses: CourseChoice[];
  today: string;
  /** Super Admin adding a teacher: can enter the starting salary. */
  canSetSalary: boolean;
  cancelHref: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [state, dispatch, pending] = useActionState(
    saveTeacher.bind(null, teacherId),
    null as ActionResult<SavedTeacher> | null,
  );
  const [status, setStatus] = useState(defaults.status);
  const [joined, setJoined] = useState(defaults.joined_on);
  const [teaches, setTeaches] = useState<Set<string>>(() => new Set(defaults.teaches));
  const errors = state && !state.ok ? (state.fieldErrors ?? {}) : {};
  const id = (k: string) => `t-${k}`;

  useEffect(() => {
    if (!state) return;
    if (state.ok) {
      toast.success(state.message ?? "Saved.");
      router.push(`/teachers/${state.data.id}`);
    } else if (!state.fieldErrors) {
      toast.error(state.error);
    }
  }, [state, router, toast]);

  const toggle = (key: string, on: boolean) =>
    setTeaches((prev) => {
      const next = new Set(prev);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });

  return (
    <form onSubmit={keepValuesOnSubmit(dispatch)} noValidate className="flex flex-col gap-5">
      {state && !state.ok && state.fieldErrors ? (
        <p role="alert" className="rounded-sm border border-danger-text/30 bg-danger-bg px-3 py-2 text-body text-danger-text">
          {state.error}
        </p>
      ) : null}

      <Card>
        <CardHeader title="Details" description="Contact details are for the school only. Teachers never sign in." />
        <div className="grid gap-4 p-4 sm:grid-cols-2 md:p-5">
          <Field id={id("first")} label="First name" required error={errors.first_name}>
            <Input id={id("first")} name="first_name" defaultValue={defaults.first_name} maxLength={60} autoComplete="off" invalid={Boolean(errors.first_name)} {...describedBy(id("first"), errors.first_name)} />
          </Field>
          <Field id={id("last")} label="Last name" required error={errors.last_name}>
            <Input id={id("last")} name="last_name" defaultValue={defaults.last_name} maxLength={60} autoComplete="off" invalid={Boolean(errors.last_name)} {...describedBy(id("last"), errors.last_name)} />
          </Field>
          <ChoiceGroup
            name="gender"
            legend="Gender"
            type="radio"
            required
            defaultValue={defaults.gender}
            options={[
              { value: "male", label: "Male" },
              { value: "female", label: "Female" },
            ]}
            error={errors.gender}
            hint="Matched against the students' teacher preference."
          />
          <Field id={id("languages")} label="Languages" error={errors.languages} hint="Separate with commas, e.g. Bengali, English, Korean">
            <Input id={id("languages")} name="languages" defaultValue={defaults.languages} maxLength={300} invalid={Boolean(errors.languages)} {...describedBy(id("languages"), errors.languages, true)} />
          </Field>
          <Field id={id("phone")} label="Phone / WhatsApp" error={errors.phone}>
            <Input id={id("phone")} name="phone" type="tel" inputMode="tel" defaultValue={defaults.phone} maxLength={30} invalid={Boolean(errors.phone)} {...describedBy(id("phone"), errors.phone)} />
          </Field>
          <Field id={id("email")} label="Email" error={errors.email}>
            <Input id={id("email")} name="email" type="email" spellCheck={false} defaultValue={defaults.email} maxLength={254} invalid={Boolean(errors.email)} {...describedBy(id("email"), errors.email)} />
          </Field>
          <Field id={id("address")} label="Address" error={errors.address} className="sm:col-span-2">
            <Input id={id("address")} name="address" defaultValue={defaults.address} maxLength={300} invalid={Boolean(errors.address)} {...describedBy(id("address"), errors.address)} />
          </Field>
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Courses and tracks taught"
          description="Choose a whole course, or only some of its tracks. Classes warn when the teacher is not recorded for their course."
        />
        <div className="grid gap-4 p-4 md:grid-cols-2 md:p-5">
          {courses.map((c) => {
            const allKey = `course:${c.id}`;
            const all = teaches.has(allKey);
            return (
              <fieldset key={c.id} className="flex min-w-0 flex-col gap-1 rounded-md border border-gray-200 px-3 py-2">
                <legend className="px-1 text-body font-medium text-gray-900">{c.name}</legend>
                <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-sm px-1 text-body text-gray-800 hover:bg-gray-50 md:min-h-9">
                  <input type="checkbox" name="teaches" value={allKey} checked={all} onChange={(e) => toggle(allKey, e.target.checked)} className="size-4 shrink-0" />
                  {c.tracks.length ? "All tracks" : "Teaches this course"}
                </label>
                {c.tracks.length ? (
                  <div className="grid gap-x-4 sm:grid-cols-2">
                    {c.tracks.map((t) => {
                      const key = `track:${c.id}:${t.id}`;
                      return (
                        <label
                          key={t.id}
                          className={cn(
                            "flex min-h-11 items-center gap-2.5 rounded-sm px-1 text-body md:min-h-9",
                            all ? "cursor-not-allowed text-gray-500" : "cursor-pointer text-gray-800 hover:bg-gray-50",
                          )}
                        >
                          <input
                            type="checkbox"
                            name={all ? undefined : "teaches"}
                            value={key}
                            checked={all || teaches.has(key)}
                            disabled={all}
                            onChange={(e) => toggle(key, e.target.checked)}
                            className="size-4 shrink-0"
                          />
                          {t.name}
                        </label>
                      );
                    })}
                  </div>
                ) : null}
              </fieldset>
            );
          })}
          {errors.courses ? <p className="text-small text-danger-text md:col-span-2">{errors.courses}</p> : null}
        </div>
      </Card>

      <Card>
        <CardHeader title="Employment" />
        <div className="grid gap-4 p-4 sm:grid-cols-2 md:p-5">
          <Field id={id("joined")} label="Joining date" required error={errors.joined_on} hint="Service length is worked out from this date.">
            <Input
              id={id("joined")}
              name="joined_on"
              type="date"
              max={today}
              value={joined}
              onChange={(e) => setJoined(e.target.value)}
              invalid={Boolean(errors.joined_on)}
              {...describedBy(id("joined"), errors.joined_on, true)}
            />
          </Field>
          <Field id={id("type")} label="Employment type" required error={errors.employment_type}>
            <Select id={id("type")} name="employment_type" defaultValue={defaults.employment_type} invalid={Boolean(errors.employment_type)} {...describedBy(id("type"), errors.employment_type)}>
              {Object.entries(EMPLOYMENT).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          {teacherId ? (
            <>
              <Field id={id("status")} label="Status" required>
                <Select id={id("status")} name="status" value={status} onChange={(e) => setStatus(e.target.value as "active" | "inactive")}>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive (left the school)</option>
                </Select>
              </Field>
              {status === "inactive" ? (
                <Field id={id("left")} label="Leaving date" required error={errors.left_on}>
                  <Input id={id("left")} name="left_on" type="date" min={joined} defaultValue={defaults.left_on} invalid={Boolean(errors.left_on)} {...describedBy(id("left"), errors.left_on)} />
                </Field>
              ) : (
                <div className="hidden sm:block" />
              )}
            </>
          ) : (
            <input type="hidden" name="status" value="active" />
          )}
          {canSetSalary ? (
            <>
              <Field id={id("salary")} label="Monthly salary (₩)" error={errors.salary} hint="Optional. Only Super Admins see salaries.">
                <Input id={id("salary")} name="salary" inputMode="numeric" placeholder="e.g. 1500000" invalid={Boolean(errors.salary)} {...describedBy(id("salary"), errors.salary, true)} />
              </Field>
              <Field id={id("salary-from")} label="Salary from" error={errors.salary_from} hint="Leave empty to use the joining date.">
                <Input id={id("salary-from")} name="salary_from" type="date" invalid={Boolean(errors.salary_from)} {...describedBy(id("salary-from"), errors.salary_from, true)} />
              </Field>
            </>
          ) : null}
        </div>
      </Card>

      <Card>
        <CardHeader title="Notes" />
        <div className="p-4 md:p-5">
          <Field id={id("notes")} label="Notes" error={errors.notes}>
            <Textarea id={id("notes")} name="notes" defaultValue={defaults.notes} maxLength={2000} rows={4} invalid={Boolean(errors.notes)} {...describedBy(id("notes"), errors.notes)} />
          </Field>
        </div>
      </Card>

      <div className="flex flex-wrap justify-end gap-2">
        <Link href={cancelHref} className={buttonClass("secondary")}>
          Cancel
        </Link>
        <Button type="submit" pending={pending} icon={<Save aria-hidden="true" className="size-4" />}>
          {teacherId ? "Save changes" : "Add teacher"}
        </Button>
      </div>
    </form>
  );
}
