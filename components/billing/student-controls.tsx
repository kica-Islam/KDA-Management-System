"use client";

import { BadgeMinus, CirclePause, CirclePlay, GraduationCap } from "lucide-react";
import { useId, useState, useTransition } from "react";
import { endScholarship, resumeBilling, stopBilling } from "@/app/(admin)/billing/actions";
import { setAdmissionCharge, waiveAdmission } from "@/app/(admin)/students/actions";
import { ReasonDialog } from "@/components/billing/reason-dialog";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field, Select } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { addMonths } from "@/lib/billing";
import { formatMonthLong, formatWon } from "@/lib/format";

// ---------------------------------------------------------------------------
// Stop / resume billing (spec 8.5)
// ---------------------------------------------------------------------------
export function StopBillingButton({
  studentId,
  studentName,
  currentMonth,
  stopsAfter,
  lastBilledMonth,
}: {
  studentId: string;
  studentName: string;
  currentMonth: string;
  /** The current stop, if any ("YYYY-MM-01"). */
  stopsAfter: string | null;
  /** The latest month already billed: a stop cannot be earlier. */
  lastBilledMonth: string | null;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const earliest = lastBilledMonth && lastBilledMonth > currentMonth ? lastBilledMonth : currentMonth;
  const [month, setMonth] = useState(earliest);
  const pendingStop = stopsAfter !== null && stopsAfter >= currentMonth;
  const stopped = stopsAfter !== null && stopsAfter < currentMonth;
  if (stopped) return null;

  if (pendingStop) {
    return (
      <>
        <Button variant="secondary" icon={<CirclePlay aria-hidden="true" className="size-4" />} onClick={() => setOpen(true)}>
          Cancel stop
        </Button>
        {open ? (
          <ReasonDialog
            title="Cancel the billing stop?"
            body={`${studentName} will be billed again after ${formatMonthLong(stopsAfter)}, as long as a course is open.`}
            confirmLabel="Cancel stop"
            optional
            reasonHint="Optional. Saved in the audit log."
            onConfirm={(reason) => resumeBilling(studentId, reason)}
            onClose={() => setOpen(false)}
          />
        ) : null}
      </>
    );
  }

  return (
    <>
      <Button variant="secondary" icon={<CirclePause aria-hidden="true" className="size-4" />} onClick={() => setOpen(true)}>
        Stop billing
      </Button>
      {open ? (
        <ReasonDialog
          title="Stop billing"
          body="Billing stops at the end of a month, never in the middle. Classes continue until then."
          confirmLabel="Stop billing"
          destructive
          onConfirm={(reason) => stopBilling(studentId, month, reason)}
          onClose={() => setOpen(false)}
        >
          <Field id={`${id}-month`} label="Last month billed" required>
            <Select id={`${id}-month`} value={month} onChange={(e) => setMonth(e.target.value)}>
              {Array.from({ length: 13 }, (_, i) => addMonths(earliest, i)).map((m) => (
                <option key={m} value={m}>
                  {formatMonthLong(m)}
                  {m === currentMonth ? " (this month)" : ""}
                </option>
              ))}
            </Select>
          </Field>
        </ReasonDialog>
      ) : null}
    </>
  );
}

// ---------------------------------------------------------------------------
// End scholarship (spec 8.5): a fully covered course pays from next month
// ---------------------------------------------------------------------------
export function EndScholarshipButton({
  studentId,
  enrollmentId,
  courseName,
  currentMonth,
  standardFee,
}: {
  studentId: string;
  enrollmentId: string;
  courseName: string;
  currentMonth: string;
  standardFee: number;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant="secondary" icon={<GraduationCap aria-hidden="true" className="size-4" />} onClick={() => setOpen(true)}>
        End scholarship
      </Button>
      {open ? (
        <ReasonDialog
          title={`End the scholarship for ${courseName}?`}
          body={`The scholarship covers ${formatMonthLong(currentMonth)}. From ${formatMonthLong(addMonths(currentMonth, 1))} the standard fee applies (${formatWon(standardFee)} today). The student stays enrolled.`}
          confirmLabel="End scholarship"
          destructive
          onConfirm={(reason) => endScholarship(studentId, enrollmentId, reason)}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

// ---------------------------------------------------------------------------
// Admission fee of one enrollment (spec 8.11)
// ---------------------------------------------------------------------------
export function AdmissionControls({
  studentId,
  enrollmentId,
  courseName,
  status,
  billSettled,
  amount,
  isSuperAdmin,
}: {
  studentId: string;
  enrollmentId: string;
  courseName: string;
  status: "not_charged" | "due" | "billed" | "waived";
  /** The bill holding the admission line is paid or waived. */
  billSettled: boolean;
  amount: number;
  isSuperAdmin: boolean;
}) {
  const [open, setOpen] = useState<"charge" | "waive" | null>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const toast = useToast();
  const canToggle = status === "not_charged" || status === "due";
  const canWaive = isSuperAdmin && (status === "due" || (status === "billed" && !billSettled));
  if (!canToggle && !canWaive) return null;
  const charge = status === "not_charged";

  return (
    <div className="flex flex-wrap gap-2">
      {canToggle ? (
        <Button size="sm" variant="secondary" onClick={() => setOpen("charge")}>
          {charge ? "Charge admission fee" : "Don't charge"}
        </Button>
      ) : null}
      {canWaive ? (
        <Button size="sm" variant="ghost" icon={<BadgeMinus aria-hidden="true" className="size-4" />} onClick={() => setOpen("waive")}>
          Waive
        </Button>
      ) : null}
      <ConfirmDialog
        open={open === "charge"}
        onClose={() => {
          setError(undefined);
          setOpen(null);
        }}
        title={charge ? `Charge the admission fee for ${courseName}?` : `Stop charging the admission fee for ${courseName}?`}
        body={
          charge
            ? `${formatWon(amount)} is added to this course's next bill.`
            : "The admission fee will not be billed for this course. You can charge it again until it is billed."
        }
        confirmLabel={charge ? "Charge fee" : "Don't charge"}
        pending={pending}
        error={error}
        onConfirm={() =>
          startTransition(async () => {
            const result = await setAdmissionCharge(studentId, enrollmentId, charge);
            if (!result.ok) return setError(result.error);
            toast.success(result.message ?? "Saved.");
            setOpen(null);
          })
        }
      />
      {open === "waive" ? (
        <ReasonDialog
          title={`Waive the admission fee for ${courseName}?`}
          body={
            status === "billed"
              ? `The ${formatWon(amount)} admission line on the bill is no longer owed. It stays on the bill, marked waived.`
              : "The admission fee will not be billed for this course."
          }
          confirmLabel="Waive fee"
          destructive
          onConfirm={(reason) => waiveAdmission(studentId, enrollmentId, reason)}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </div>
  );
}
