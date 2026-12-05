"use client";

import { Mail, Printer } from "lucide-react";
import { useTransition } from "react";
import { emailReceipt } from "@/app/(admin)/billing/actions";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

export function PrintButton() {
  return (
    <Button icon={<Printer aria-hidden="true" className="size-4" />} onClick={() => window.print()}>
      Print
    </Button>
  );
}

export function EmailReceiptButton({ paymentId, sentBefore, disabledReason }: { paymentId: string; sentBefore: boolean; disabledReason?: string }) {
  const [pending, startTransition] = useTransition();
  const toast = useToast();
  return (
    <Button
      variant="secondary"
      icon={<Mail aria-hidden="true" className="size-4" />}
      pending={pending}
      disabled={Boolean(disabledReason)}
      title={disabledReason}
      onClick={() =>
        startTransition(async () => {
          const result = await emailReceipt(paymentId);
          if (result.ok) toast.success(result.message ?? "Receipt emailed.");
          else toast.error(result.error);
        })
      }
    >
      {sentBefore ? "Email again" : "Email to family"}
    </Button>
  );
}
