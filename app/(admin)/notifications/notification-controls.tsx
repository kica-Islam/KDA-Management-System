"use client";

import { Check, CheckCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { markNotificationsRead, resolveSecondCourse } from "./actions";

function useAction() {
  const [pending, startTransition] = useTransition();
  const toast = useToast();
  const router = useRouter();
  const run = (fn: () => Promise<{ ok: boolean; error?: string; message?: string }>, after?: () => void) =>
    startTransition(async () => {
      const result = await fn();
      if (!result.ok) {
        toast.error(result.error ?? "Something went wrong.");
        return;
      }
      after?.();
      if (result.message) toast.success(result.message);
      router.refresh();
    });
  return { pending, run };
}

export function MarkAllReadButton({ disabled }: { disabled: boolean }) {
  const { pending, run } = useAction();
  return (
    <Button
      variant="secondary"
      pending={pending}
      disabled={disabled}
      icon={<CheckCheck aria-hidden="true" className="size-4" />}
      onClick={() => run(() => markNotificationsRead(null))}
    >
      Mark all as read
    </Button>
  );
}

export function MarkReadButton({ id, title }: { id: string; title: string }) {
  const { pending, run } = useAction();
  return (
    <Button
      variant="ghost"
      size="sm"
      pending={pending}
      aria-label={`Mark as read: ${title}`}
      icon={<Check aria-hidden="true" className="size-4" />}
      onClick={() => run(() => markNotificationsRead([id]))}
    >
      Mark read
    </Button>
  );
}

/** Close / Keep both for "Close the previous course?" (spec 5.4). */
export function SecondCourseActions({
  id,
  studentName,
  previous,
  newCourse,
  monthLabel,
}: {
  id: string;
  studentName: string;
  previous: string[];
  newCourse: string;
  monthLabel: string;
}) {
  const { pending, run } = useAction();
  const [confirming, setConfirming] = useState(false);
  const previousLabel = previous.length > 0 ? previous.join(", ") : "the previous course";
  return (
    <div className="flex flex-wrap gap-2">
      <Button size="sm" onClick={() => setConfirming(true)} disabled={pending}>
        Close previous course
      </Button>
      <Button size="sm" variant="secondary" pending={pending && !confirming} onClick={() => run(() => resolveSecondCourse(id, "keep"))}>
        Keep both
      </Button>
      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title={`Close ${previousLabel} for ${studentName}?`}
        body={
          <>
            {previousLabel} ends with {monthLabel}. If it has started, it is billed up to {monthLabel} and not after. {newCourse}{" "}
            stays open.
          </>
        }
        confirmLabel="Close previous course"
        pending={pending}
        onConfirm={() => run(() => resolveSecondCourse(id, "close"), () => setConfirming(false))}
      />
    </div>
  );
}
