"use client";

import { type ReactNode, useState } from "react";
import { Button } from "./button";
import { Dialog } from "./dialog";
import { Field, Input } from "./field";

type ConfirmDialogProps = {
  open: boolean;
  onClose: () => void;
  /** Receives the typed text when typedConfirmation is set. */
  onConfirm: (typed?: string) => void;
  /** States the action, e.g. "Deactivate Aisha Rahman?" */
  title: string;
  /** States the consequence. */
  body: ReactNode;
  confirmLabel: string;
  destructive?: boolean;
  pending?: boolean;
  /** When set, the user must type this exact text to confirm. */
  typedConfirmation?: string;
  error?: string;
};

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  body,
  confirmLabel,
  destructive,
  pending,
  typedConfirmation,
  error,
}: ConfirmDialogProps) {
  const [typed, setTyped] = useState("");
  const matches = !typedConfirmation || typed.trim() === typedConfirmation;

  const close = () => {
    setTyped("");
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      title={title}
      busy={pending}
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={pending}>
            Cancel
          </Button>
          <Button variant={destructive ? "danger" : "primary"} onClick={() => onConfirm(typedConfirmation ? typed.trim() : undefined)} pending={pending} disabled={!matches}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4 text-body text-gray-700">
        <div>{body}</div>
        {typedConfirmation ? (
          <Field id="confirm-typed" label={`Type "${typedConfirmation}" to confirm`}>
            <Input id="confirm-typed" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
          </Field>
        ) : null}
        {error ? (
          <p role="alert" className="rounded-sm bg-danger-bg px-3 py-2 text-small text-danger-text">
            {error}
          </p>
        ) : null}
      </div>
    </Dialog>
  );
}
