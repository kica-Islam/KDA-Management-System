"use client";

import { UserPlus } from "lucide-react";
import { useActionState, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { describedBy, Field, Input, Select } from "@/components/ui/field";
import type { ActionResult } from "@/lib/action-result";
import { keepValuesOnSubmit } from "@/lib/form";
import { addAdmin, type TempPassword } from "./actions";
import { TempPasswordDialog } from "./temp-password-dialog";

export function AddAdminButton() {
  const [open, setOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [created, setCreated] = useState<TempPassword | null>(null);

  const close = () => {
    setOpen(false);
    setFormKey((k) => k + 1);
  };

  return (
    <>
      <Button icon={<UserPlus aria-hidden="true" className="size-4" />} onClick={() => setOpen(true)}>
        Add admin
      </Button>
      <Dialog
        open={open}
        onClose={close}
        title="Add admin"
        description="They get a temporary password to sign in with, and choose their own at first sign-in."
      >
        <AddAdminForm
          key={formKey}
          onCancel={close}
          onCreated={(value) => {
            close();
            setCreated(value);
          }}
        />
      </Dialog>
      <TempPasswordDialog value={created} onClose={() => setCreated(null)} />
    </>
  );
}

function AddAdminForm({ onCancel, onCreated }: { onCancel: () => void; onCreated: (v: TempPassword) => void }) {
  const [state, action, pending] = useActionState<ActionResult<TempPassword> | null, FormData>(addAdmin, null);
  const fieldErrors = state && !state.ok ? state.fieldErrors : undefined;
  const formError = state && !state.ok && !fieldErrors ? state.error : undefined;

  useEffect(() => {
    if (state?.ok) onCreated(state.data);
  }, [state, onCreated]);

  return (
    <form onSubmit={keepValuesOnSubmit(action)} className="flex flex-col gap-4" noValidate>
      {formError ? (
        <p role="alert" className="rounded-sm bg-danger-bg px-3 py-2 text-small text-danger-text">
          {formError}
        </p>
      ) : null}
      <Field id="full_name" label="Full name" required error={fieldErrors?.full_name}>
        <Input
          id="full_name"
          name="full_name"
          autoComplete="off"
          maxLength={120}
          invalid={Boolean(fieldErrors?.full_name)}
          {...describedBy("full_name", fieldErrors?.full_name)}
        />
      </Field>
      <Field id="email" label="Email" required hint="They sign in with this email." error={fieldErrors?.email}>
        <Input
          id="email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="off"
          invalid={Boolean(fieldErrors?.email)}
          {...describedBy("email", fieldErrors?.email, true)}
        />
      </Field>
      <Field
        id="role"
        label="Role"
        required
        hint="Super Admins can also change fees, manage users, see salaries and handle refunds."
        error={fieldErrors?.role}
      >
        <Select id="role" name="role" defaultValue="admin" {...describedBy("role", fieldErrors?.role, true)}>
          <option value="admin">Admin</option>
          <option value="super_admin">Super Admin</option>
        </Select>
      </Field>
      <div className="flex flex-col-reverse gap-2 border-t border-gray-200 pt-4 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onCancel} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" pending={pending}>
          Add admin
        </Button>
      </div>
    </form>
  );
}
