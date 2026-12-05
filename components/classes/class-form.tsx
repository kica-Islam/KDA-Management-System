"use client";

import { Plus, Save, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { type ClassInput, saveClass } from "@/app/(admin)/classes/actions";
import { Button, buttonClass } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { describedBy, Field, Input, Select, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { WEEKDAYS } from "@/lib/enrollment";
import type { ClassWarning } from "@/lib/teaching";
import { WarningsDialog } from "./warnings-dialog";

export type Option = { id: string; name: string };
export type CourseOpt = Option & { tracks: Option[] };
type SlotDraft = { key: number; day: string; starts_at: string; ends_at: string };

export type ClassDefaults = {
  name: string;
  course_id: string;
  track_id: string;
  teacher_id: string;
  room_id: string;
  capacity: string;
  status: "active" | "closed";
  note: string;
  slots: { day: string; starts_at: string; ends_at: string }[];
};

let nextKey = 1;

export function ClassForm({
  classId,
  defaults,
  courses,
  teachers,
  rooms,
  hasMembers,
  cancelHref,
}: {
  classId: string | null;
  defaults: ClassDefaults;
  courses: CourseOpt[];
  teachers: (Option & { note?: string })[];
  rooms: (Option & { capacity: number | null })[];
  /** The course cannot change while students are in the class. */
  hasMembers: boolean;
  cancelHref: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [v, setV] = useState(() => ({ ...defaults }));
  const [slots, setSlots] = useState<SlotDraft[]>(() =>
    defaults.slots.length ? defaults.slots.map((s) => ({ ...s, key: nextKey++ })) : [{ key: nextKey++, day: "sat", starts_at: "", ends_at: "" }],
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string>();
  const [warnings, setWarnings] = useState<ClassWarning[] | null>(null);
  const course = courses.find((c) => c.id === v.course_id);
  const set = (k: keyof ClassDefaults) => (e: { target: { value: string } }) => setV((p) => ({ ...p, [k]: e.target.value }));
  const id = (k: string) => `c-${k}`;

  const input = (): ClassInput => ({
    name: v.name,
    course_id: v.course_id,
    track_id: v.track_id,
    teacher_id: v.teacher_id,
    room_id: v.room_id,
    capacity: v.capacity,
    status: v.status,
    note: v.note,
    slots: slots.filter((s) => s.starts_at || s.ends_at).map(({ day, starts_at, ends_at }) => ({ day, starts_at, ends_at })) as ClassInput["slots"],
  });

  const submit = (force: boolean) =>
    start(async () => {
      const res = await saveClass(classId, input(), force);
      if (!res.ok) {
        setWarnings(null);
        setErrors(res.fieldErrors ?? {});
        setFormError(res.error);
        if (!res.fieldErrors) toast.error(res.error);
        return;
      }
      setErrors({});
      setFormError(undefined);
      if (res.data.status === "needs_confirmation") {
        setWarnings(res.data.warnings);
        return;
      }
      setWarnings(null);
      toast.success(res.message ?? "Saved.");
      router.push(`/classes/${res.data.id}`);
    });

  const slotError = (i: number) => errors[`slots.${i}.ends_at`] ?? errors[`slots.${i}.starts_at`] ?? errors[`slots.${i}.day`];

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submit(false);
      }}
      className="flex flex-col gap-5"
    >
      {formError && Object.keys(errors).length ? (
        <p role="alert" className="rounded-sm border border-danger-text/30 bg-danger-bg px-3 py-2 text-body text-danger-text">
          {formError}
        </p>
      ) : null}

      <Card>
        <CardHeader title="Class" description="A teaching group: course and track, teacher, room and weekly times." />
        <div className="grid gap-4 p-4 sm:grid-cols-2 md:p-5">
          <Field id={id("name")} label="Class name" required error={errors.name} hint="e.g. Qur'an – Tajweed – Boys A" className="sm:col-span-2">
            <Input id={id("name")} value={v.name} onChange={set("name")} maxLength={120} invalid={Boolean(errors.name)} {...describedBy(id("name"), errors.name, true)} />
          </Field>
          <Field
            id={id("course")}
            label="Course"
            required
            error={errors.course_id}
            hint={hasMembers ? "Remove the students before changing the course." : undefined}
          >
            <Select
              id={id("course")}
              value={v.course_id}
              disabled={hasMembers}
              onChange={(e) => setV((p) => ({ ...p, course_id: e.target.value, track_id: "" }))}
              invalid={Boolean(errors.course_id)}
              {...describedBy(id("course"), errors.course_id, hasMembers)}
            >
              <option value="">Choose a course</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field id={id("track")} label="Track" error={errors.track_id} hint="Optional. Leave as Any for a mixed class.">
            <Select id={id("track")} value={v.track_id} onChange={set("track_id")} disabled={!course?.tracks.length} {...describedBy(id("track"), errors.track_id, true)}>
              <option value="">Any track</option>
              {course?.tracks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field id={id("teacher")} label="Teacher" error={errors.teacher_id}>
            <Select id={id("teacher")} value={v.teacher_id} onChange={set("teacher_id")} {...describedBy(id("teacher"), errors.teacher_id)}>
              <option value="">No teacher yet</option>
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                  {t.note ? ` (${t.note})` : ""}
                </option>
              ))}
            </Select>
          </Field>
          <Field id={id("room")} label="Room" error={errors.room_id}>
            <Select id={id("room")} value={v.room_id} onChange={set("room_id")} {...describedBy(id("room"), errors.room_id)}>
              <option value="">No room yet</option>
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                  {r.capacity ? ` (${r.capacity} seats)` : ""}
                </option>
              ))}
            </Select>
          </Field>
          <Field id={id("capacity")} label="Capacity" error={errors.capacity} hint="Optional. Adding a student to a full class asks first.">
            <Input id={id("capacity")} inputMode="numeric" value={v.capacity} onChange={set("capacity")} maxLength={3} invalid={Boolean(errors.capacity)} {...describedBy(id("capacity"), errors.capacity, true)} />
          </Field>
          {classId ? (
            <Field id={id("status")} label="Status" hint="A closed class keeps its history but leaves the routine and attendance.">
              <Select id={id("status")} value={v.status} onChange={set("status")} {...describedBy(id("status"), undefined, true)}>
                <option value="active">Active</option>
                <option value="closed">Closed</option>
              </Select>
            </Field>
          ) : null}
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Weekly times"
          description="Saving warns when the teacher or the room is already booked at an overlapping time."
          actions={
            <Button
              variant="secondary"
              size="sm"
              disabled={slots.length >= 14}
              onClick={() => setSlots((p) => [...p, { key: nextKey++, day: p.at(-1)?.day ?? "sat", starts_at: p.at(-1)?.starts_at ?? "", ends_at: p.at(-1)?.ends_at ?? "" }])}
              icon={<Plus aria-hidden="true" className="size-4" />}
            >
              Add time
            </Button>
          }
        />
        <div className="flex flex-col gap-3 p-4 md:p-5">
          {slots.length === 0 ? <p className="text-body text-gray-600">No times yet. The class will not appear in the routine or on the attendance list.</p> : null}
          {slots.map((s, i) => {
            const err = slotError(i);
            return (
              <fieldset key={s.key} className="flex flex-col gap-1" aria-describedby={err ? `${id(`slot-${s.key}`)}-error` : undefined}>
                <legend className="sr-only">Time {i + 1}</legend>
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2 sm:grid-cols-[12rem_9rem_9rem_auto]">
                  <label className="col-span-2 flex flex-col gap-1 text-small text-gray-700 sm:col-span-1">
                    Day
                    <Select value={s.day} onChange={(e) => setSlots((p) => p.map((x) => (x.key === s.key ? { ...x, day: e.target.value } : x)))}>
                      {WEEKDAYS.map((d) => (
                        <option key={d.value} value={d.value}>
                          {d.label}
                        </option>
                      ))}
                    </Select>
                  </label>
                  <div className="col-span-2 grid grid-cols-2 gap-2 sm:col-span-2">
                    <label className="flex flex-col gap-1 text-small text-gray-700">
                      Starts
                      <Input type="time" step={300} value={s.starts_at} invalid={Boolean(err)} onChange={(e) => setSlots((p) => p.map((x) => (x.key === s.key ? { ...x, starts_at: e.target.value } : x)))} />
                    </label>
                    <label className="flex flex-col gap-1 text-small text-gray-700">
                      Ends
                      <Input type="time" step={300} value={s.ends_at} invalid={Boolean(err)} onChange={(e) => setSlots((p) => p.map((x) => (x.key === s.key ? { ...x, ends_at: e.target.value } : x)))} />
                    </label>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove time ${i + 1}`}
                    className="col-start-2 row-start-1 self-end sm:col-start-auto sm:row-start-auto"
                    onClick={() => setSlots((p) => p.filter((x) => x.key !== s.key))}
                  >
                    <Trash2 aria-hidden="true" className="size-4" />
                  </Button>
                </div>
                <p id={`${id(`slot-${s.key}`)}-error`} aria-live="polite" className={err ? "text-small text-danger-text" : "sr-only"}>
                  {err ?? ""}
                </p>
              </fieldset>
            );
          })}
          {errors.slots ? <p className="text-small text-danger-text">{errors.slots}</p> : null}
        </div>
      </Card>

      <Card>
        <CardHeader title="Note" />
        <div className="p-4 md:p-5">
          <Field id={id("note")} label="Note" error={errors.note}>
            <Textarea id={id("note")} value={v.note} onChange={set("note")} rows={3} maxLength={1000} invalid={Boolean(errors.note)} {...describedBy(id("note"), errors.note)} />
          </Field>
        </div>
      </Card>

      <div className="flex flex-wrap justify-end gap-2">
        <Link href={cancelHref} className={buttonClass("secondary")}>
          Cancel
        </Link>
        <Button type="submit" pending={pending && warnings === null} icon={<Save aria-hidden="true" className="size-4" />}>
          {classId ? "Save class" : "Create class"}
        </Button>
      </div>

      <WarningsDialog
        warnings={warnings}
        title="Save this class?"
        confirmLabel="Save anyway"
        pending={pending}
        onClose={() => setWarnings(null)}
        onConfirm={() => submit(true)}
      />
    </form>
  );
}
