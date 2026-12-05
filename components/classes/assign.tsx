"use client";

import { Plus, Search, UserMinus, UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { assignToClass, removeFromClass } from "@/app/(admin)/classes/actions";
import { ReasonDialog } from "@/components/billing/reason-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { TEACHER_PREFS } from "@/lib/enrollment";
import { type ClassWarning, dayShort } from "@/lib/teaching";
import { WarningsDialog } from "./warnings-dialog";

/** Assign with the "Assign anyway" step. `done` runs after a successful assignment. */
function useAssign(done: () => void) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [warn, setWarn] = useState<{ classId: string; enrollmentId: string; warnings: ClassWarning[] } | null>(null);

  const run = (classId: string, enrollmentId: string, force: boolean) => {
    setBusyKey(`${classId}:${enrollmentId}`);
    start(async () => {
      const res = await assignToClass(classId, enrollmentId, force);
      setBusyKey(null);
      if (!res.ok) {
        setWarn(null);
        toast.error(res.error);
        return;
      }
      if (res.data.status === "needs_confirmation") {
        setWarn({ classId, enrollmentId, warnings: res.data.warnings });
        return;
      }
      setWarn(null);
      toast.success(res.message ?? "Added to the class.");
      done();
      router.refresh();
    });
  };

  const dialog = (
    <WarningsDialog
      warnings={warn?.warnings ?? null}
      title="Add to this class?"
      confirmLabel="Assign anyway"
      pending={pending}
      onClose={() => setWarn(null)}
      onConfirm={() => warn && run(warn.classId, warn.enrollmentId, true)}
    />
  );
  return { run, pending, busyKey, dialog };
}

export type EligibleView = {
  enrollment_id: string;
  student_name: string;
  student_no: number;
  gender: "male" | "female" | null;
  track_name: string | null;
  preferred_days: string[];
  teacher_pref: "male" | "female" | "none";
  other_classes: string[];
};

/** Class page: pick students whose enrollment is for this class's course. */
export function AddStudentsButton({ classId, className, eligible, disabledReason }: { classId: string; className: string; eligible: EligibleView[]; disabledReason?: string }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const { run, busyKey, dialog } = useAssign(() => undefined);
  const term = q.trim().toLowerCase();
  const list = eligible.filter((e) => !term || e.student_name.toLowerCase().includes(term) || String(e.student_no).includes(term));

  return (
    <>
      <Button
        size="sm"
        onClick={() => setOpen(true)}
        disabled={Boolean(disabledReason)}
        title={disabledReason}
        icon={<UserPlus aria-hidden="true" className="size-4" />}
      >
        Add students
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        size="md"
        title={`Add students to ${className}`}
        description="Students enrolled in this course who are not in the class yet. You are warned if the class is full or the days, teacher or track do not match."
        footer={
          <Button variant="secondary" onClick={() => setOpen(false)}>
            Done
          </Button>
        }
      >
        <div className="flex flex-col gap-3">
          <div className="relative">
            <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gray-500" />
            <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or student number" aria-label="Search students" className="pl-9" />
          </div>
          {list.length === 0 ? (
            <p className="py-6 text-center text-body text-gray-600">
              {eligible.length === 0 ? "Every student enrolled in this course is already in the class." : "No students match."}
            </p>
          ) : (
            <ul className="-mx-1 flex max-h-[55vh] flex-col divide-y divide-gray-100 overflow-y-auto">
              {list.map((e) => (
                <li key={e.enrollment_id} className="flex items-center justify-between gap-3 px-1 py-2">
                  <div className="min-w-0">
                    <p className="font-medium text-gray-900">
                      {e.student_name} <span className="font-normal text-gray-500 tabular">#{e.student_no}</span>
                    </p>
                    <p className="text-small text-gray-600">
                      {[
                        e.gender === "male" ? "Male" : e.gender === "female" ? "Female" : null,
                        e.track_name,
                        e.preferred_days.length ? `Prefers ${e.preferred_days.map(dayShort).join(", ")}` : null,
                        e.teacher_pref !== "none" ? TEACHER_PREFS[e.teacher_pref] : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    {e.other_classes.length ? <p className="text-small text-gray-500">Also in {e.other_classes.join(", ")}</p> : null}
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    pending={busyKey === `${classId}:${e.enrollment_id}`}
                    disabled={busyKey !== null}
                    onClick={() => run(classId, e.enrollment_id, false)}
                    icon={<Plus aria-hidden="true" className="size-4" />}
                    aria-label={`Add ${e.student_name}`}
                  >
                    Add
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Dialog>
      {dialog}
    </>
  );
}

export type ClassChoice = { id: string; name: string; detail: string; members: number; capacity: number | null };

/** Student profile: put one enrollment into a class of the same course. */
export function AssignClassButton({ enrollmentId, courseName, choices }: { enrollmentId: string; courseName: string; choices: ClassChoice[] }) {
  const [open, setOpen] = useState(false);
  const { run, busyKey, dialog } = useAssign(() => setOpen(false));
  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)} icon={<Plus aria-hidden="true" className="size-4" />}>
        Assign to a class
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        size="md"
        title={`Choose a class for ${courseName}`}
        description="Active classes for this course. You are warned if the class is full or the days, teacher or track do not match."
        footer={
          <Button variant="secondary" onClick={() => setOpen(false)}>
            Cancel
          </Button>
        }
      >
        {choices.length === 0 ? (
          <p className="py-6 text-center text-body text-gray-600">No active classes for this course yet. Create one under Classes.</p>
        ) : (
          <ul className="-mx-1 flex max-h-[55vh] flex-col divide-y divide-gray-100 overflow-y-auto">
            {choices.map((c) => {
              const full = c.capacity !== null && c.members >= c.capacity;
              return (
                <li key={c.id} className="flex items-center justify-between gap-3 px-1 py-2">
                  <div className="min-w-0">
                    <p className="font-medium text-gray-900">{c.name}</p>
                    <p className="text-small text-gray-600">{c.detail}</p>
                    <p className="text-small text-gray-500">
                      {c.members}
                      {c.capacity ? ` of ${c.capacity}` : ""} students {full ? <Badge tone="warning">Full</Badge> : null}
                    </p>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    pending={busyKey === `${c.id}:${enrollmentId}`}
                    disabled={busyKey !== null}
                    onClick={() => run(c.id, enrollmentId, false)}
                    aria-label={`Assign to ${c.name}`}
                  >
                    Assign
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </Dialog>
      {dialog}
    </>
  );
}

/** Take a student out of a class; the membership is kept with its leaving date. */
export function RemoveFromClassButton({ membershipId, studentName, className, compact }: { membershipId: string; studentName: string; className: string; compact?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="ghost"
        size={compact ? "icon" : "sm"}
        onClick={() => setOpen(true)}
        aria-label={`Remove ${studentName} from ${className}`}
        icon={<UserMinus aria-hidden="true" className="size-4" />}
      >
        {compact ? null : "Remove"}
      </Button>
      {open ? (
        <ReasonDialog
          title={`Remove ${studentName} from ${className}?`}
          body="Billing does not change. Past attendance stays on record, and the class history keeps the dates."
          confirmLabel="Remove from class"
          destructive
          optional
          reasonHint="Optional. Saved in the audit log."
          onClose={() => setOpen(false)}
          onConfirm={async (reason) => {
            const res = await removeFromClass(membershipId, reason);
            if (res.ok) router.refresh();
            return res;
          }}
        />
      ) : null}
    </>
  );
}
