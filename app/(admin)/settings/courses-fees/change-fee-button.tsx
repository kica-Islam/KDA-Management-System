"use client";

import { Pencil } from "lucide-react";
import { useActionState, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { describedBy, Field, Input, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import type { ActionResult } from "@/lib/action-result";
import { keepValuesOnSubmit } from "@/lib/form";
import { formatWon } from "@/lib/format";
import { changeFee } from "./actions";

type Props = {
  feeType: "tuition" | "admission" | "transport";
  courseId?: string;
  /** e.g. "Qur'an monthly tuition" */
  feeLabel: string;
  currentAmount: number;
  /** e.g. "January 2027" */
  effectiveLabel: string;
};

export function ChangeFeeButton({ feeType, courseId, feeLabel, currentAmount, effectiveLabel }: Props) {
  const [open, setOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);

  return (
    <>
      <Button variant="secondary" size="sm" icon={<Pencil aria-hidden="true" className="size-4" />} onClick={() => setOpen(true)}>
        Change<span className="sr-only"> {feeLabel}</span>
      </Button>
      <Dialog
        open={open}
        onClose={() => {
          setOpen(false);
          setFormKey((k) => k + 1);
        }}
        title={`Change ${feeLabel.toLowerCase()}`}
        description={
          <>
            Current fee: <span className="font-medium text-gray-900 tabular">{formatWon(currentAmount)}</span>
          </>
        }
      >
        <ChangeFeeForm
          key={formKey}
          feeType={feeType}
          courseId={courseId}
          currentAmount={currentAmount}
          effectiveLabel={effectiveLabel}
          onDone={() => {
            setOpen(false);
            setFormKey((k) => k + 1);
          }}
        />
      </Dialog>
    </>
  );
}

function ChangeFeeForm({
  feeType,
  courseId,
  currentAmount,
  effectiveLabel,
  onDone,
}: Omit<Props, "feeLabel"> & { onDone: () => void }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(changeFee, null);
  const [amount, setAmount] = useState(String(currentAmount));
  const toast = useToast();
  const fieldErrors = state && !state.ok ? state.fieldErrors : undefined;
  const formError = state && !state.ok && !fieldErrors ? state.error : undefined;

  useEffect(() => {
    if (state?.ok) {
      toast.success(`Fee changed. It applies from ${effectiveLabel}.`);
      onDone();
    }
  }, [state, toast, onDone, effectiveLabel]);

  const digits = amount.replace(/[\s,₩]/g, "");
  const preview = /^\d{1,8}$/.test(digits) ? formatWon(Number(digits)) : null;

  return (
    <form onSubmit={keepValuesOnSubmit(action)} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="fee_type" value={feeType} />
      <input type="hidden" name="course_id" value={courseId ?? ""} />
      <p className="rounded-sm bg-info-bg px-3 py-2 text-small text-info-text">
        The new fee applies from <span className="font-medium">{effectiveLabel}</span>. Bills already created do not
        change.
      </p>
      {formError ? (
        <p role="alert" className="rounded-sm bg-danger-bg px-3 py-2 text-small text-danger-text">
          {formError}
        </p>
      ) : null}
      <Field
        id="amount"
        label="New fee (won)"
        required
        hint={preview ? `Will show as ${preview}` : "Whole won, no decimals."}
        error={fieldErrors?.amount}
      >
        <Input
          id="amount"
          name="amount"
          inputMode="numeric"
          autoComplete="off"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="tabular"
          invalid={Boolean(fieldErrors?.amount)}
          {...describedBy("amount", fieldErrors?.amount, true)}
        />
      </Field>
      <Field
        id="reason"
        label="Reason"
        required
        hint="Saved in the audit log, e.g. “Board decision, 1 Dec 2026”."
        error={fieldErrors?.reason}
      >
        <Textarea
          id="reason"
          name="reason"
          rows={2}
          maxLength={500}
          invalid={Boolean(fieldErrors?.reason)}
          {...describedBy("reason", fieldErrors?.reason, true)}
        />
      </Field>
      <div className="flex flex-col-reverse gap-2 border-t border-gray-200 pt-4 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onDone} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" pending={pending}>
          Save new fee
        </Button>
      </div>
    </form>
  );
}
