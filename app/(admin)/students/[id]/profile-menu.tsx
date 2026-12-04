"use client";

import { Archive, ArchiveRestore, Ellipsis, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { closeMenu, Menu, menuItemClass } from "@/components/ui/menu";
import { useToast } from "@/components/ui/toast";
import type { ActionResult } from "@/lib/action-result";
import { archiveStudent, deleteStudent, restoreStudent } from "../actions";

type Pending = "archive" | "restore" | "delete" | null;

export function ProfileMenu({
  studentId,
  studentName,
  archived,
  isSuperAdmin,
  backHref,
}: {
  studentId: string;
  studentName: string;
  archived: boolean;
  isSuperAdmin: boolean;
  backHref: string;
}) {
  const [confirm, setConfirm] = useState<Pending>(null);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const toast = useToast();
  const router = useRouter();

  const open = (kind: Exclude<Pending, null>) => {
    setError(undefined);
    setConfirm(kind);
  };

  const run = (task: () => Promise<ActionResult>, after?: () => void) =>
    startTransition(async () => {
      const result = await task();
      if (!result.ok) return setError(result.error);
      setConfirm(null);
      toast.success(result.message ?? "Saved.");
      after?.();
    });

  return (
    <>
      <Menu
        triggerLabel={`More actions for ${studentName}`}
        triggerClassName="inline-flex size-11 items-center justify-center rounded-sm border border-gray-300 bg-white text-gray-600 hover:bg-gray-50 hover:text-gray-900 md:size-9"
        trigger={<Ellipsis aria-hidden="true" className="size-5" />}
      >
        {archived ? (
          <button type="button" role="menuitem" className={menuItemClass} onClick={(e) => { closeMenu(e); open("restore"); }}>
            <ArchiveRestore aria-hidden="true" className="size-4 text-gray-500" />
            Restore
          </button>
        ) : (
          <button type="button" role="menuitem" className={menuItemClass} onClick={(e) => { closeMenu(e); open("archive"); }}>
            <Archive aria-hidden="true" className="size-4 text-gray-500" />
            Archive
          </button>
        )}
        {isSuperAdmin ? (
          <button type="button" role="menuitem" className={menuItemClass} onClick={(e) => { closeMenu(e); open("delete"); }}>
            <Trash2 aria-hidden="true" className="size-4 text-danger-text" />
            <span className="text-danger-text">Delete</span>
          </button>
        ) : null}
      </Menu>

      <ConfirmDialog
        open={confirm === "archive"}
        onClose={() => setConfirm(null)}
        title={`Archive ${studentName}?`}
        body="Archived students are hidden from the student lists and exports. Their record, courses and history are kept, and you can restore them at any time."
        confirmLabel="Archive"
        pending={pending}
        error={error}
        onConfirm={() => run(() => archiveStudent(studentId))}
      />
      <ConfirmDialog
        open={confirm === "restore"}
        onClose={() => setConfirm(null)}
        title={`Restore ${studentName}?`}
        body="The student returns to the student lists with the status they had before."
        confirmLabel="Restore"
        pending={pending}
        error={error}
        onConfirm={() => run(() => restoreStudent(studentId))}
      />
      <ConfirmDialog
        open={confirm === "delete"}
        onClose={() => setConfirm(null)}
        title={`Delete ${studentName} for good?`}
        body={
          <>
            This removes the student, their courses and notes. It cannot be undone. Only students who were never billed
            can be deleted; archive anyone else instead.
          </>
        }
        confirmLabel="Delete student"
        destructive
        typedConfirmation={studentName}
        pending={pending}
        error={error}
        onConfirm={(typed) =>
          run(
            () => deleteStudent(studentId, typed ?? studentName),
            () => router.replace(backHref),
          )
        }
      />
    </>
  );
}
