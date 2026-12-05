"use client";

import { Wallet } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { setTeacherSalary } from "@/app/(admin)/teachers/actions";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { describedBy, Field, Input, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";

/** Super Admin only (checked again on the server and in the database). Adds a new salary entry. */
export function SalaryButton({ teacherId, teacherName, today, hasSalary }: { teacherId: string; teacherName: string; today: string; hasSalary: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [amount, setAmount] = useState("");
  const [from, setFrom] = useState(today);
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string>();

  const close = () => {
    if (pending) return;
    setOpen(false);
    setErrors({});
    setError(undefined);
  };

  const submit = () =>
    start(async () => {
      const res = await setTeacherSalary(teacherId, { amount, effective_from: from, reason });
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {});
        setError(res.fieldErrors ? undefined : res.error);
        return;
      }
      toast.success(res.message ?? "Salary saved.");
      setOpen(false);
      setAmount("");
      setReason("");
      router.refresh();
    });

  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)} icon={<Wallet aria-hidden="true" className="size-4" />}>
        {hasSalary ? "Change salary" : "Set salary"}
      </Button>
      <Dialog
        open={open}
        onClose={close}
        busy={pending}
        title={`${hasSalary ? "Change" : "Set"} salary for ${teacherName}`}
        description="A new entry is added to the history; earlier entries are never changed. The audit log records the change without the amount."
        footer={
          <>
            <Button variant="secondary" onClick={close} disabled={pending}>
              Cancel
            </Button>
            <Button onClick={submit} pending={pending}>
              Save salary
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          {error ? (
            <p role="alert" className="text-body text-danger-text">
              {error}
            </p>
          ) : null}
          <Field id="sal-amount" label="Monthly salary (₩)" required error={errors.amount} hint="Whole won, e.g. 1500000">
            <Input id="sal-amount" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} invalid={Boolean(errors.amount)} {...describedBy("sal-amount", errors.amount, true)} />
          </Field>
          <Field id="sal-from" label="Takes effect on" required error={errors.effective_from}>
            <Input id="sal-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} invalid={Boolean(errors.effective_from)} {...describedBy("sal-from", errors.effective_from)} />
          </Field>
          <Field id="sal-reason" label="Reason" error={errors.reason} hint="Optional, e.g. Yearly raise. Seen only by Super Admins.">
            <Textarea id="sal-reason" rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} invalid={Boolean(errors.reason)} {...describedBy("sal-reason", errors.reason, true)} />
          </Field>
        </div>
      </Dialog>
    </>
  );
}
