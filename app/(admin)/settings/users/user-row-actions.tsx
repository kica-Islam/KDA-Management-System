"use client";

import { Ellipsis, KeyRound, ShieldCheck, ShieldMinus, UserCheck, UserX } from "lucide-react";
import { useState, useTransition } from "react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { closeMenu, Menu, menuItemClass } from "@/components/ui/menu";
import { useToast } from "@/components/ui/toast";
import type { ActionResult } from "@/lib/action-result";
import { changeRole, resetPassword, setStatus, type TempPassword } from "./actions";
import { TempPasswordDialog } from "./temp-password-dialog";

type User = { id: string; name: string; role: "admin" | "super_admin"; status: "active" | "inactive" };
type Pending = "role" | "status" | "reset" | null;

export function UserRowActions({ user }: { user: User }) {
  const [confirm, setConfirm] = useState<Pending>(null);
  const [error, setError] = useState<string>();
  const [temp, setTemp] = useState<TempPassword | null>(null);
  const [pending, startTransition] = useTransition();
  const toast = useToast();
  const open = (kind: Exclude<Pending, null>) => {
    setError(undefined);
    setConfirm(kind);
  };

  const run = (task: () => Promise<ActionResult<unknown>>, onOk?: (r: ActionResult<unknown>) => void) => {
    startTransition(async () => {
      const result = await task();
      if (result.ok) {
        setConfirm(null);
        if (onOk) onOk(result);
        else toast.success(result.message ?? "Saved.");
      } else {
        setError(result.error);
      }
    });
  };

  const isSuper = user.role === "super_admin";
  const isActive = user.status === "active";

  return (
    <>
      <Menu
        triggerLabel={`Actions for ${user.name}`}
        triggerClassName="inline-flex size-11 items-center justify-center rounded-sm text-gray-600 hover:bg-gray-100 hover:text-gray-900 md:size-8"
        trigger={<Ellipsis aria-hidden="true" className="size-5" />}
      >
        <>
            {isActive ? (
              <button type="button" role="menuitem" className={menuItemClass} onClick={(e) => { closeMenu(e); open("role"); }}>
                {isSuper ? (
                  <ShieldMinus aria-hidden="true" className="size-4 text-gray-500" />
                ) : (
                  <ShieldCheck aria-hidden="true" className="size-4 text-gray-500" />
                )}
                {isSuper ? "Make Admin" : "Make Super Admin"}
              </button>
            ) : null}
            {isActive ? (
              <button type="button" role="menuitem" className={menuItemClass} onClick={(e) => { closeMenu(e); open("reset"); }}>
                <KeyRound aria-hidden="true" className="size-4 text-gray-500" />
                Reset password
              </button>
            ) : null}
            <button type="button" role="menuitem" className={menuItemClass} onClick={(e) => { closeMenu(e); open("status"); }}>
              {isActive ? (
                <UserX aria-hidden="true" className="size-4 text-danger-text" />
              ) : (
                <UserCheck aria-hidden="true" className="size-4 text-gray-500" />
              )}
              <span className={isActive ? "text-danger-text" : undefined}>{isActive ? "Deactivate" : "Reactivate"}</span>
            </button>
        </>
      </Menu>

      <ConfirmDialog
        open={confirm === "role"}
        onClose={() => setConfirm(null)}
        title={isSuper ? `Make ${user.name} an Admin?` : `Make ${user.name} a Super Admin?`}
        body={
          isSuper
            ? "They will no longer be able to change fees, manage users, see salaries or handle refunds."
            : "They will be able to change fees, manage users, see teacher salaries and handle refunds."
        }
        confirmLabel={isSuper ? "Make Admin" : "Make Super Admin"}
        pending={pending}
        error={error}
        onConfirm={() => run(() => changeRole(user.id, isSuper ? "admin" : "super_admin"))}
      />
      <ConfirmDialog
        open={confirm === "status"}
        onClose={() => setConfirm(null)}
        title={isActive ? `Deactivate ${user.name}?` : `Reactivate ${user.name}?`}
        body={
          isActive
            ? "They are signed out and can no longer sign in. Their past actions stay in the audit log. You can reactivate them later."
            : "They can sign in again with their existing password."
        }
        confirmLabel={isActive ? "Deactivate" : "Reactivate"}
        destructive={isActive}
        pending={pending}
        error={error}
        onConfirm={() => run(() => setStatus(user.id, isActive ? "inactive" : "active"))}
      />
      <ConfirmDialog
        open={confirm === "reset"}
        onClose={() => setConfirm(null)}
        title={`Reset ${user.name}'s password?`}
        body="Their current password stops working. You get a new temporary password to share with them, and they choose their own at next sign-in."
        confirmLabel="Reset password"
        pending={pending}
        error={error}
        onConfirm={() =>
          run(
            () => resetPassword(user.id),
            (r) => {
              if (r.ok) setTemp(r.data as TempPassword);
            },
          )
        }
      />
      <TempPasswordDialog value={temp} onClose={() => setTemp(null)} />
    </>
  );
}
