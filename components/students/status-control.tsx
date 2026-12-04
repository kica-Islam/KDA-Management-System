"use client";

import { useState, useTransition } from "react";
import { changeStatus } from "@/app/(admin)/students/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { describedBy, Field, Input, Select, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { seoulToday, toIsoDate } from "@/lib/age";
import { cn } from "@/lib/cn";
import { STATUSES, statusMeta, type StudentStatus } from "@/lib/students";

const CONSEQUENCE: Partial<Record<StudentStatus, string>> = {
  enrolled: "Courses that have not started yet start this month.",
  left: "Open courses end in the month of the date below. Billing stops after that month.",
  cancelled: "Courses that never started are closed.",
};

/**
 * Status select (spec 5.2). Choosing a new status opens a short confirmation
 * with an optional note; Left also asks for the date the student left.
 */
export function StatusControl({
  studentId,
  studentName,
  status,
  compact,
}: {
  studentId: string;
  studentName: string;
  status: StudentStatus;
  compact?: boolean;
}) {
  const [next, setNext] = useState<StudentStatus | null>(null);
  const [note, setNote] = useState("");
  const [leftOn, setLeftOn] = useState("");
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const toast = useToast();
  const meta = statusMeta(status);
  const selectId = `status-${studentId}`;

  const close = () => {
    if (pending) return;
    setNext(null);
    setError(undefined);
  };

  const confirm = () => {
    if (!next) return;
    startTransition(async () => {
      const result = await changeStatus(studentId, next, note, next === "left" ? leftOn : null);
      if (result.ok) {
        toast.success(result.message ?? "Status changed.");
        setNext(null);
        setNote("");
      } else {
        setError(result.error);
      }
    });
  };

  return (
    <>
      <Select
        id={selectId}
        aria-label={`Status of ${studentName}`}
        value={status}
        onChange={(e) => {
          const value = e.target.value as StudentStatus;
          if (value === status) return;
          setError(undefined);
          setNote("");
          setLeftOn(toIsoDate(seoulToday()));
          setNext(value);
        }}
        className={cn(
          "font-medium",
          compact ? "h-8! w-auto min-w-34 pl-2 text-small md:h-8!" : "w-full sm:w-52",
          toneClass[meta.tone],
        )}
      >
        {STATUSES.map((s) => (
          <option key={s.value} value={s.value}>
            {s.label}
          </option>
        ))}
      </Select>

      <Dialog
        open={next !== null}
        onClose={close}
        busy={pending}
        title={next ? `Change ${studentName} to ${statusMeta(next).label}?` : ""}
        description={
          <span className="flex items-center gap-1.5">
            Now <Badge tone={meta.tone}>{meta.label}</Badge>
          </span>
        }
        footer={
          <>
            <Button variant="secondary" onClick={close} disabled={pending}>
              Cancel
            </Button>
            <Button onClick={confirm} pending={pending} disabled={next === "left" && !leftOn}>
              Change status
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          {next && CONSEQUENCE[next] ? <p className="text-body text-gray-700">{CONSEQUENCE[next]}</p> : null}
          {next === "left" ? (
            <Field id={`${selectId}-left`} label="Date the student left" required>
              <Input
                id={`${selectId}-left`}
                type="date"
                value={leftOn}
                onChange={(e) => setLeftOn(e.target.value)}
                required
              />
            </Field>
          ) : null}
          <Field id={`${selectId}-note`} label="Note" hint="Optional. Saved to Notes & History.">
            <Textarea
              id={`${selectId}-note`}
              value={note}
              maxLength={2000}
              onChange={(e) => setNote(e.target.value)}
              {...describedBy(`${selectId}-note`, undefined, true)}
            />
          </Field>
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

const toneClass: Record<string, string> = {
  info: "border-info-text/30! bg-info-bg! text-info-text!",
  warning: "border-warning-text/30! bg-warning-bg! text-warning-text!",
  violet: "border-violet-text/30! bg-violet-bg! text-violet-text!",
  success: "border-success-text/30! bg-success-bg! text-success-text!",
  neutral: "border-gray-300! bg-gray-100! text-gray-700!",
};
