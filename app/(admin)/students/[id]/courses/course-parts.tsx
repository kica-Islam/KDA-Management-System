"use client";

import { BadgePercent, CalendarCheck, CalendarX, Pencil, Plus, Ticket, X } from "lucide-react";
import { useActionState, useEffect, useState, useTransition } from "react";
import { type CourseDefaults, CourseFields } from "@/components/students/fields";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { describedBy, Field, Input, Select, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import type { ActionResult } from "@/lib/action-result";
import { type CourseOption, FUNDS, type Fund } from "@/lib/enrollment";
import { keepValuesOnSubmit } from "@/lib/form";
import { formatMonthLong } from "@/lib/format";
import {
  addCourse,
  applyCoupon,
  endCourse,
  removeCoupon,
  setAgreedFee,
  startCourse,
  updateCourse,
} from "../../actions";

/** "YYYY-MM-01" shifted by n months. */
function addMonths(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-01`;
}

function monthOptions(from: string, count: number) {
  return Array.from({ length: count }, (_, i) => addMonths(from, i));
}

function ErrorNote({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-sm bg-danger-bg px-3 py-2 text-small text-danger-text">
      {message}
    </p>
  );
}

// ---------------------------------------------------------------------------
// Schedule form (edit or add)
// ---------------------------------------------------------------------------
function ScheduleDialog({
  mode,
  enrollmentId,
  studentId,
  courses,
  defaults,
  lockCourse,
  onClose,
}: {
  mode: "edit" | "add";
  enrollmentId?: string;
  studentId: string;
  courses: CourseOption[];
  defaults?: CourseDefaults;
  lockCourse?: boolean;
  onClose: () => void;
}) {
  const action = mode === "edit" ? updateCourse.bind(null, enrollmentId as string) : addCourse.bind(null, studentId);
  const [state, dispatch, pending] = useActionState(action, null as ActionResult | null);
  const toast = useToast();
  const errors = state && !state.ok ? (state.fieldErrors ?? {}) : {};
  const formId = `schedule-${mode}-${enrollmentId ?? studentId}`;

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
      title={mode === "edit" ? "Edit course and schedule" : "Add a course"}
      description={mode === "add" ? "One course per enrollment. Its fee is calculated from Settings." : undefined}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" form={formId} pending={pending}>
            {mode === "edit" ? "Save schedule" : "Add course"}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={keepValuesOnSubmit(dispatch)} noValidate className="flex flex-col gap-5">
        <CourseFields
          courses={courses}
          strict={false}
          defaults={defaults}
          errors={errors}
          lockCourse={lockCourse}
          idPrefix={`${formId}-`}
        />
        {mode === "add" ? (
          <label className="flex min-h-11 cursor-pointer items-start gap-2.5 text-body text-gray-900 md:min-h-8">
            <input type="checkbox" name="start_now" defaultChecked className="mt-1 size-4 accent-primary-600" />
            <span>
              Start this month
              <span className="block text-small text-gray-500">Leave unticked to add it as an application that has not started.</span>
            </span>
          </label>
        ) : null}
        {mode === "add" ? (
          <label className="flex min-h-11 cursor-pointer items-start gap-2.5 text-body text-gray-900 md:min-h-8">
            <input type="checkbox" name="charge_admission" defaultChecked className="mt-1 size-4 accent-primary-600" />
            <span>
              Charge admission fee
              <span className="block text-small text-gray-500">
                Each new course has its own admission fee (books and a school bag), on its first bill.
              </span>
            </span>
          </label>
        ) : null}
        <ErrorNote message={state && !state.ok && !state.fieldErrors ? state.error : undefined} />
      </form>
    </Dialog>
  );
}

export function AddCourseButton({ studentId, courses }: { studentId: string; courses: CourseOption[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button icon={<Plus aria-hidden="true" className="size-4" />} onClick={() => setOpen(true)}>
        Add course
      </Button>
      {open ? <ScheduleDialog mode="add" studentId={studentId} courses={courses} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

// ---------------------------------------------------------------------------
// Per-course actions
// ---------------------------------------------------------------------------
type Dialogs = "schedule" | "start" | "end" | "fee" | "coupon" | "uncoupon" | null;

export function CourseActions({
  enrollment,
  studentId,
  courses,
  currentMonth,
}: {
  enrollment: {
    id: string;
    course_id: string | null;
    course_name: string | null;
    state: "not_started" | "active" | "ended";
    start_month: string | null;
    agreed_fee: number | null;
    agreed_fee_fund: Fund | null;
    coupon_code: string | null;
    defaults: CourseDefaults;
  };
  studentId: string;
  courses: CourseOption[];
  currentMonth: string;
}) {
  const [open, setOpen] = useState<Dialogs>(null);
  const close = () => setOpen(null);
  const e = enrollment;
  const ended = e.state === "ended";

  return (
    <div className="flex flex-wrap gap-2">
      {!ended ? (
        <Button size="sm" variant="secondary" icon={<Pencil aria-hidden="true" className="size-4" />} onClick={() => setOpen("schedule")}>
          {e.course_id ? "Edit schedule" : "Choose course"}
        </Button>
      ) : null}
      {e.state === "not_started" && e.course_id ? (
        <Button size="sm" variant="secondary" icon={<CalendarCheck aria-hidden="true" className="size-4" />} onClick={() => setOpen("start")}>
          Start course
        </Button>
      ) : null}
      {!ended && e.course_id ? (
        <>
          <Button size="sm" variant="secondary" icon={<BadgePercent aria-hidden="true" className="size-4" />} onClick={() => setOpen("fee")}>
            {e.agreed_fee !== null ? "Change agreed fee" : "Agreed fee"}
          </Button>
          {e.coupon_code ? (
            <Button size="sm" variant="secondary" icon={<X aria-hidden="true" className="size-4" />} onClick={() => setOpen("uncoupon")}>
              Remove coupon
            </Button>
          ) : e.agreed_fee === null ? (
            <Button size="sm" variant="secondary" icon={<Ticket aria-hidden="true" className="size-4" />} onClick={() => setOpen("coupon")}>
              Apply coupon
            </Button>
          ) : null}
        </>
      ) : null}
      {!ended ? (
        <Button size="sm" variant="ghost" icon={<CalendarX aria-hidden="true" className="size-4" />} onClick={() => setOpen("end")} className="text-danger-text hover:bg-danger-bg">
          End course
        </Button>
      ) : null}

      {open === "schedule" ? (
        <ScheduleDialog
          mode="edit"
          enrollmentId={e.id}
          studentId={studentId}
          courses={courses}
          defaults={e.defaults}
          lockCourse={Boolean(e.course_id)}
          onClose={close}
        />
      ) : null}
      {open === "start" ? <StartDialog enrollmentId={e.id} name={e.course_name ?? "course"} currentMonth={currentMonth} onClose={close} /> : null}
      {open === "end" ? (
        <EndDialog
          enrollmentId={e.id}
          name={e.course_name ?? "this course"}
          currentMonth={currentMonth}
          startMonth={e.start_month}
          onClose={close}
        />
      ) : null}
      {open === "fee" ? (
        <AgreedFeeDialog
          enrollmentId={e.id}
          name={e.course_name ?? "course"}
          amount={e.agreed_fee}
          fund={e.agreed_fee_fund}
          hasCoupon={Boolean(e.coupon_code)}
          onClose={close}
        />
      ) : null}
      {open === "coupon" ? <CouponDialog enrollmentId={e.id} name={e.course_name ?? "course"} onClose={close} /> : null}
      {open === "uncoupon" ? (
        <RemoveCouponDialog enrollmentId={e.id} studentId={studentId} code={e.coupon_code ?? ""} onClose={close} />
      ) : null}
    </div>
  );
}

function useAction() {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const toast = useToast();
  const run = (task: () => Promise<ActionResult>, onDone: () => void) =>
    startTransition(async () => {
      const result = await task();
      if (!result.ok) {
        setFieldErrors(result.fieldErrors ?? {});
        setError(result.fieldErrors ? undefined : result.error);
        return;
      }
      toast.success(result.message ?? "Saved.");
      onDone();
    });
  return { pending, error, fieldErrors, run };
}

function StartDialog({ enrollmentId, name, currentMonth, onClose }: { enrollmentId: string; name: string; currentMonth: string; onClose: () => void }) {
  const [month, setMonth] = useState(currentMonth);
  const { pending, error, run } = useAction();
  return (
    <Dialog
      open
      onClose={onClose}
      busy={pending}
      title={`Start ${name}?`}
      description="Billing for this course starts with the first month."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button pending={pending} onClick={() => run(() => startCourse(enrollmentId, month), onClose)}>
            Start course
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field id="start-month" label="First month" required>
          <Select id="start-month" value={month} onChange={(e) => setMonth(e.target.value)}>
            {monthOptions(addMonths(currentMonth, -2), 6).map((m) => (
              <option key={m} value={m}>
                {formatMonthLong(m)}
                {m === currentMonth ? " (this month)" : ""}
              </option>
            ))}
          </Select>
        </Field>
        <ErrorNote message={error} />
      </div>
    </Dialog>
  );
}

function EndDialog({
  enrollmentId,
  name,
  currentMonth,
  startMonth,
  onClose,
}: {
  enrollmentId: string;
  name: string;
  currentMonth: string;
  startMonth: string | null;
  onClose: () => void;
}) {
  const first = startMonth && startMonth > addMonths(currentMonth, -3) ? startMonth : addMonths(currentMonth, -3);
  const [month, setMonth] = useState(startMonth && startMonth > currentMonth ? startMonth : currentMonth);
  const [reason, setReason] = useState("");
  const { pending, error, run } = useAction();
  return (
    <Dialog
      open
      onClose={onClose}
      busy={pending}
      title={`End ${name}?`}
      description={
        startMonth
          ? "Billing stops after the last month. A month already started is billed in full."
          : "The course never started, so nothing is billed."
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button variant="danger" pending={pending} onClick={() => run(() => endCourse(enrollmentId, month, reason), onClose)}>
            End course
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {startMonth ? (
          <Field id="end-month" label="Last month billed" required>
            <Select id="end-month" value={month} onChange={(e) => setMonth(e.target.value)}>
              {monthOptions(first, 16).map((m) => (
                <option key={m} value={m}>
                  {formatMonthLong(m)}
                  {m === currentMonth ? " (this month)" : ""}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}
        <Field id="end-reason" label="Reason" hint="Optional. Saved to the audit log.">
          <Textarea id="end-reason" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} {...describedBy("end-reason", undefined, true)} />
        </Field>
        <ErrorNote message={error} />
      </div>
    </Dialog>
  );
}

function AgreedFeeDialog({
  enrollmentId,
  name,
  amount,
  fund,
  hasCoupon,
  onClose,
}: {
  enrollmentId: string;
  name: string;
  amount: number | null;
  fund: Fund | null;
  hasCoupon: boolean;
  onClose: () => void;
}) {
  const [value, setValue] = useState(amount !== null ? String(amount) : "");
  const [chosenFund, setChosenFund] = useState<string>(fund === "zakat" || fund === "special" ? fund : "");
  const { pending, error, fieldErrors, run } = useAction();
  return (
    <Dialog
      open
      onClose={onClose}
      busy={pending}
      title={`Agreed monthly fee for ${name}`}
      description="A fixed amount instead of the standard fee, from the next bill. Leave empty to go back to the standard fee."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button pending={pending} disabled={hasCoupon} onClick={() => run(() => setAgreedFee(enrollmentId, value, chosenFund), onClose)}>
            Save agreed fee
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {hasCoupon ? (
          <p className="rounded-sm bg-warning-bg px-3 py-2 text-small text-warning-text">
            This course has a coupon. Remove the coupon first: a course has one discount source.
          </p>
        ) : null}
        <Field id="agreed-amount" label="Agreed fee (₩ a month)" error={fieldErrors.amount} hint="Whole won, e.g. 50000. ₩0 is allowed.">
          <Input
            id="agreed-amount"
            inputMode="numeric"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            invalid={Boolean(fieldErrors.amount)}
            {...describedBy("agreed-amount", fieldErrors.amount, true)}
          />
        </Field>
        <Field id="agreed-fund" label="Discount covered by" required error={fieldErrors.fund}>
          <Select
            id="agreed-fund"
            value={chosenFund}
            onChange={(e) => setChosenFund(e.target.value)}
            invalid={Boolean(fieldErrors.fund)}
            {...describedBy("agreed-fund", fieldErrors.fund)}
          >
            <option value="">Choose a fund</option>
            {(["zakat", "special"] as const).map((f) => (
              <option key={f} value={f}>
                {FUNDS[f]}
              </option>
            ))}
          </Select>
        </Field>
        <ErrorNote message={error} />
      </div>
    </Dialog>
  );
}

function CouponDialog({ enrollmentId, name, onClose }: { enrollmentId: string; name: string; onClose: () => void }) {
  const [code, setCode] = useState("");
  const { pending, error, fieldErrors, run } = useAction();
  return (
    <Dialog
      open
      onClose={onClose}
      busy={pending}
      title={`Apply a coupon to ${name}`}
      description="The coupon must be active, not expired, not used up and valid for this course."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button pending={pending} disabled={!code.trim()} onClick={() => run(() => applyCoupon(enrollmentId, code), onClose)}>
            Apply coupon
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field id="apply-code" label="Coupon code" required error={fieldErrors.code}>
          <Input
            id="apply-code"
            value={code}
            autoComplete="off"
            spellCheck={false}
            placeholder="e.g. QUR-270115-X7K2-80"
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            invalid={Boolean(fieldErrors.code)}
            className="font-mono uppercase"
            {...describedBy("apply-code", fieldErrors.code)}
          />
        </Field>
        <ErrorNote message={error} />
      </div>
    </Dialog>
  );
}

function RemoveCouponDialog({ enrollmentId, studentId, code, onClose }: { enrollmentId: string; studentId: string; code: string; onClose: () => void }) {
  const [reason, setReason] = useState("");
  const { pending, error, run } = useAction();
  return (
    <Dialog
      open
      onClose={onClose}
      busy={pending}
      title={`Remove coupon ${code}?`}
      description="The standard fee applies from the next bill. The coupon use is freed."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button variant="danger" pending={pending} disabled={!reason.trim()} onClick={() => run(() => removeCoupon(enrollmentId, studentId, reason), onClose)}>
            Remove coupon
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field id="uncoupon-reason" label="Reason" required hint="Saved to the audit log.">
          <Textarea id="uncoupon-reason" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} {...describedBy("uncoupon-reason", undefined, true)} />
        </Field>
        <ErrorNote message={error} />
      </div>
    </Dialog>
  );
}
