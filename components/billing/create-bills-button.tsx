"use client";

import { FilePlus2 } from "lucide-react";
import { useState, useTransition } from "react";
import { createBillsNow } from "@/app/(admin)/billing/actions";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";

/** Run the monthly bill job now (before the bill day, or to bill late starters). */
export function CreateBillsButton({ monthLabel, early, existing }: { monthLabel: string; early: boolean; existing: number }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const toast = useToast();
  return (
    <>
      <Button
        variant={existing === 0 ? "primary" : "secondary"}
        icon={<FilePlus2 aria-hidden="true" className="size-4" />}
        onClick={() => setOpen(true)}
      >
        {existing === 0 ? `Create ${monthLabel} bills` : "Bill new starters"}
      </Button>
      <ConfirmDialog
        open={open}
        onClose={() => {
          setError(undefined);
          setOpen(false);
        }}
        title={existing === 0 ? `Create the ${monthLabel} bills now?` : `Check ${monthLabel} bills again?`}
        body={
          existing === 0
            ? `Every enrolled student with a started course gets a bill for ${monthLabel}, from today's fees and discounts.${early ? " This is before the bill day set in Settings → Billing." : ""} Bills are snapshots: they are never recalculated.`
            : `Students who are not billed yet for ${monthLabel} get their bill, and new courses get their lines. Existing lines never change.`
        }
        confirmLabel={existing === 0 ? "Create bills" : "Check and bill"}
        pending={pending}
        error={error}
        onConfirm={() =>
          startTransition(async () => {
            const result = await createBillsNow();
            if (!result.ok) return setError(result.error);
            toast.success(result.message ?? "Done.");
            setOpen(false);
          })
        }
      />
    </>
  );
}
