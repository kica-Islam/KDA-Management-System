"use client";

import { Pencil } from "lucide-react";
import { useActionState, useEffect, useState, useTransition } from "react";
import {
  type ContactDefaults,
  ContactFields,
  ReferralFields,
  type StudentDefaults,
  StudentDetailsFields,
} from "@/components/students/fields";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { describedBy, Field, Input, Select, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import type { ActionResult } from "@/lib/action-result";
import { seoulToday, toIsoDate } from "@/lib/age";
import { keepValuesOnSubmit } from "@/lib/form";
import { setAdmissionKit, setExistingStudent, setTransport, updateDetails } from "../actions";

// ---------------------------------------------------------------------------
// Edit details
// ---------------------------------------------------------------------------
export function EditDetailsButton({
  studentId,
  student,
  contact,
  referral,
  countries,
  phoneCountries,
  currentYear,
}: {
  studentId: string;
  student: StudentDefaults;
  contact: ContactDefaults;
  referral: { referral: string | null; referral_other: string | null };
  countries: string[];
  phoneCountries: { code: string; label: string }[];
  currentYear: number;
}) {
  const [open, setOpen] = useState(false);
  const [round, setRound] = useState(0);
  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        icon={<Pencil aria-hidden="true" className="size-4" />}
        onClick={() => {
          setRound((r) => r + 1);
          setOpen(true);
        }}
      >
        Edit
      </Button>
      {open ? (
        <EditDetailsDialog
          key={round}
          studentId={studentId}
          student={student}
          contact={contact}
          referral={referral}
          countries={countries}
          phoneCountries={phoneCountries}
          currentYear={currentYear}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

function EditDetailsDialog({
  studentId,
  student,
  contact,
  referral,
  countries,
  phoneCountries,
  currentYear,
  onClose,
}: {
  studentId: string;
  student: StudentDefaults;
  contact: ContactDefaults;
  referral: { referral: string | null; referral_other: string | null };
  countries: string[];
  phoneCountries: { code: string; label: string }[];
  currentYear: number;
  onClose: () => void;
}) {
  const [state, dispatch, pending] = useActionState(updateDetails.bind(null, studentId), null as ActionResult | null);
  const toast = useToast();
  const errors = state && !state.ok ? (state.fieldErrors ?? {}) : {};

  useEffect(() => {
    if (state?.ok) {
      toast.success(state.message ?? "Saved.");
      onClose();
    }
  }, [state, toast, onClose]);

  return (
    <Dialog
      open
      onClose={onClose}
      busy={pending}
      size="md"
      title="Edit student details"
      description="Changes are saved to the audit log."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" form="edit-details-form" pending={pending}>
            Save details
          </Button>
        </>
      }
    >
      <form id="edit-details-form" onSubmit={keepValuesOnSubmit(dispatch)} noValidate className="flex flex-col gap-6">
        <StudentDetailsFields
          strict={false}
          defaults={student}
          errors={errors}
          countries={countries}
          idPrefix="edit-"
          currentYear={currentYear}
        />
        <ContactFields
          guardianRequired={false}
          addressRequired={false}
          defaults={contact}
          errors={errors}
          phoneCountries={phoneCountries}
          idPrefix="edit-"
        />
        <ReferralFields strict={false} defaults={referral} errors={errors} idPrefix="edit-" />
        {state && !state.ok ? (
          <p role="alert" className="rounded-sm bg-danger-bg px-3 py-2 text-small text-danger-text">
            {state.error}
          </p>
        ) : null}
      </form>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Existing student
// ---------------------------------------------------------------------------
export function ExistingStudentToggle({ studentId, existing }: { studentId: string; existing: boolean }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const toast = useToast();
  const next = !existing;

  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => { setError(undefined); setOpen(true); }}>
        {existing ? "Mark as new student" : "Mark as existing student"}
      </Button>
      <ConfirmDialog
        open={open}
        onClose={() => setOpen(false)}
        title={next ? "Mark as an existing student?" : "Mark as a new student?"}
        body={
          next
            ? "The student is marked as studying here before this system. The admission fee is set on each course, under Courses & Schedule."
            : "The student is marked as new. The admission fee is set on each course, under Courses & Schedule."
        }
        confirmLabel={next ? "Mark as existing" : "Mark as new"}
        pending={pending}
        error={error}
        onConfirm={() =>
          startTransition(async () => {
            const result = await setExistingStudent(studentId, next);
            if (!result.ok) return setError(result.error);
            setOpen(false);
            toast.success(result.message ?? "Saved.");
          })
        }
      />
    </>
  );
}

// ---------------------------------------------------------------------------
// Admission kit (books and bag)
// ---------------------------------------------------------------------------
export function AdmissionKit({
  studentId,
  enrollmentId,
  booksGivenOn,
  bagGivenOn,
  includes,
}: {
  studentId: string;
  enrollmentId: string;
  booksGivenOn: string | null;
  bagGivenOn: string | null;
  includes: string[];
}) {
  const [books, setBooks] = useState(booksGivenOn ?? "");
  const [bag, setBag] = useState(bagGivenOn ?? "");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const toast = useToast();
  const dirty = books !== (booksGivenOn ?? "") || bag !== (bagGivenOn ?? "");
  const today = () => toIsoDate(seoulToday());

  const items = [
    { key: "books", label: includes.find((i) => /book/i.test(i)) ?? "Books", value: books, set: setBooks },
    { key: "bag", label: includes.find((i) => /bag/i.test(i)) ?? "School bag", value: bag, set: setBag },
  ];

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-2.5">
        {items.map((item) => {
          const id = `kit-${enrollmentId}-${item.key}`;
          return (
            <li key={item.key} className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <label htmlFor={id} className="flex min-h-11 min-w-40 cursor-pointer items-center gap-2.5 text-body text-gray-900 md:min-h-8">
                <input
                  id={id}
                  type="checkbox"
                  className="size-4 accent-primary-600"
                  checked={Boolean(item.value)}
                  onChange={(e) => item.set(e.target.checked ? today() : "")}
                />
                {item.label} given
              </label>
              {item.value ? (
                <Input
                  type="date"
                  aria-label={`Date ${item.label.toLowerCase()} given`}
                  value={item.value}
                  onChange={(e) => item.set(e.target.value)}
                  className="w-44!"
                />
              ) : (
                <span className="text-small text-gray-500">Not yet</span>
              )}
            </li>
          );
        })}
      </ul>
      {error ? (
        <p role="alert" className="text-small text-danger-text">
          {error}
        </p>
      ) : null}
      {dirty ? (
        <div className="flex gap-2">
          <Button
            size="sm"
            pending={pending}
            onClick={() =>
              startTransition(async () => {
                const result = await setAdmissionKit(studentId, enrollmentId, books || null, bag || null);
                if (!result.ok) return setError(result.error);
                setError(undefined);
                toast.success(result.message ?? "Saved.");
              })
            }
          >
            Save
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={pending}
            onClick={() => {
              setBooks(booksGivenOn ?? "");
              setBag(bagGivenOn ?? "");
              setError(undefined);
            }}
          >
            Undo
          </Button>
        </div>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Transport
// ---------------------------------------------------------------------------
export function TransportEditor({
  studentId,
  value,
  conditions,
}: {
  studentId: string;
  value: { uses: boolean; pickup_note: string; free: boolean; condition: string; fee: string; note: string };
  conditions: string[];
}) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(value);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  const openDialog = () => {
    setForm(value);
    setErrors({});
    setError(undefined);
    setOpen(true);
  };

  const save = () =>
    startTransition(async () => {
      const result = await setTransport(studentId, form);
      if (!result.ok) {
        setError(result.fieldErrors ? undefined : result.error);
        setErrors(result.fieldErrors ?? {});
        return;
      }
      setOpen(false);
      toast.success(result.message ?? "Saved.");
    });

  return (
    <>
      <Button variant="secondary" size="sm" icon={<Pencil aria-hidden="true" className="size-4" />} onClick={openDialog}>
        Edit
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        busy={pending}
        title="School transport"
        description="Free transport needs a condition. Paid transport uses this student's own monthly fee, from the next bill on. Changes are logged."
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={pending}>
              Cancel
            </Button>
            <Button onClick={save} pending={pending}>
              Save transport
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-body text-gray-900 md:min-h-8">
            <input
              type="checkbox"
              className="size-4 accent-primary-600"
              checked={form.uses}
              onChange={(e) => setForm({ ...form, uses: e.target.checked })}
            />
            Uses school transport
          </label>
          {form.uses ? (
            <>
              <Field id="transport-pickup" label="Pick-up note" hint="Optional. For example the pick-up point or time.">
                <Input
                  id="transport-pickup"
                  value={form.pickup_note}
                  maxLength={500}
                  onChange={(e) => setForm({ ...form, pickup_note: e.target.value })}
                  {...describedBy("transport-pickup", undefined, true)}
                />
              </Field>
              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-body text-gray-900 md:min-h-8">
                <input
                  type="checkbox"
                  className="size-4 accent-primary-600"
                  checked={form.free}
                  onChange={(e) => setForm({ ...form, free: e.target.checked })}
                />
                Free transport
              </label>
              {form.free ? (
                <Field id="transport-condition" label="Condition" required error={errors.condition}>
                    <Select
                      id="transport-condition"
                      value={form.condition}
                      invalid={Boolean(errors.condition)}
                      onChange={(e) => setForm({ ...form, condition: e.target.value })}
                      {...describedBy("transport-condition", errors.condition)}
                    >
                      <option value="">Choose a condition</option>
                      {conditions.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </Select>
                </Field>
              ) : (
                <Field
                  id="transport-fee"
                  label="Monthly transport fee (₩)"
                  error={errors.fee}
                  hint="Leave empty until it is agreed: the student is flagged 'Transport fee not set' and gets no transport line."
                >
                  <Input
                    id="transport-fee"
                    inputMode="numeric"
                    value={form.fee}
                    maxLength={12}
                    invalid={Boolean(errors.fee)}
                    onChange={(e) => setForm({ ...form, fee: e.target.value })}
                    className="tabular"
                    {...describedBy("transport-fee", errors.fee, true)}
                  />
                </Field>
              )}
              <Field id="transport-note" label="Note" hint="Optional. Saved in the history with this change.">
                <Textarea
                  id="transport-note"
                  value={form.note}
                  maxLength={500}
                  onChange={(e) => setForm({ ...form, note: e.target.value })}
                />
              </Field>
            </>
          ) : null}
          {error ? (
            <p role="alert" className="rounded-sm bg-danger-bg px-3 py-2 text-small text-danger-text">
              {error}
            </p>
          ) : null}
        </div>
      </Dialog>
    </>
  );
}
