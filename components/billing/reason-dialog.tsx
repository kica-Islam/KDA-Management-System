"use client";

import { type ReactNode, useId, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { describedBy, Field, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import type { ActionResult } from "@/lib/action-result";

/**
 * A confirmation that records a reason (waive, void, stop billing, end
 * scholarship…). The reason goes to the audit log with the action.
 */
export function ReasonDialog({
  title,
  body,
  confirmLabel,
  destructive,
  reasonLabel = "Reason",
  reasonHint = "Saved in the audit log.",
  optional,
  onConfirm,
  onClose,
  children,
}: {
  title: string;
  body: ReactNode;
  confirmLabel: string;
  destructive?: boolean;
  reasonLabel?: string;
  reasonHint?: string;
  optional?: boolean;
  onConfirm: (reason: string) => Promise<ActionResult>;
  onClose: () => void;
  /** Extra fields above the reason. */
  children?: ReactNode;
}) {
  const id = useId();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string>();
  const [fieldError, setFieldError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  const submit = () =>
    startTransition(async () => {
      const result = await onConfirm(reason);
      if (!result.ok) {
        const message = result.fieldErrors?.reason;
        setFieldError(message);
        setError(message ? undefined : result.error);
        return;
      }
      toast.success(result.message ?? "Done.");
      onClose();
    });

  return (
    <Dialog
      open
      onClose={onClose}
      busy={pending}
      title={title}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button variant={destructive ? "danger" : "primary"} pending={pending} onClick={submit}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4 text-body text-gray-700">
        <div>{body}</div>
        {children}
        <Field id={`${id}-reason`} label={reasonLabel} required={!optional} hint={reasonHint} error={fieldError}>
          <Textarea
            id={`${id}-reason`}
            value={reason}
            maxLength={500}
            invalid={Boolean(fieldError)}
            onChange={(e) => setReason(e.target.value)}
            {...describedBy(`${id}-reason`, fieldError, true)}
          />
        </Field>
        {error ? (
          <p role="alert" className="rounded-sm bg-danger-bg px-3 py-2 text-small text-danger-text">
            {error}
          </p>
        ) : null}
      </div>
    </Dialog>
  );
}
