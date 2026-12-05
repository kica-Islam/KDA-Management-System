"use client";

import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { type ClassWarning, warningText } from "@/lib/teaching";

/** Lists what save_class / assign_to_class flagged; "… anyway" sends the request again with force. */
export function WarningsDialog({
  warnings,
  title,
  confirmLabel,
  pending,
  onConfirm,
  onClose,
}: {
  warnings: ClassWarning[] | null;
  title: string;
  confirmLabel: string;
  pending: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={warnings !== null}
      onClose={onClose}
      busy={pending}
      title={title}
      description="Check these points. You can still go ahead; the audit log keeps what you confirmed."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Go back
          </Button>
          <Button onClick={onConfirm} pending={pending}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <ul className="flex flex-col gap-2">
        {(warnings ?? []).map((w, i) => (
          <li key={i} className="flex items-start gap-2 rounded-sm bg-warning-bg px-3 py-2 text-body text-warning-text">
            <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span>{warningText(w)}</span>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
