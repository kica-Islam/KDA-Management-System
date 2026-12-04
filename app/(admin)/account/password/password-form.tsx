"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { describedBy, Field, Input } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import type { ActionResult } from "@/lib/action-result";
import { changePassword } from "./actions";

export function PasswordForm({ forced }: { forced: boolean }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(changePassword, null);
  const toast = useToast();
  const router = useRouter();
  const fieldErrors = state && !state.ok ? state.fieldErrors : undefined;
  const formError = state && !state.ok && !fieldErrors ? state.error : undefined;

  useEffect(() => {
    if (state?.ok) {
      toast.success("Password changed.");
      router.replace("/dashboard");
      router.refresh();
    }
  }, [state, toast, router]);

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      {forced ? (
        <p role="status" className="rounded-sm bg-warning-bg px-3 py-2 text-small text-warning-text">
          You signed in with a temporary password. Choose your own password to continue.
        </p>
      ) : null}
      {formError ? (
        <p role="alert" className="rounded-sm bg-danger-bg px-3 py-2 text-small text-danger-text">
          {formError}
        </p>
      ) : null}
      <Field
        id="password"
        label="New password"
        required
        hint="At least 10 characters. A short sentence is easy to remember."
        error={fieldErrors?.password}
      >
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={10}
          maxLength={72}
          invalid={Boolean(fieldErrors?.password)}
          {...describedBy("password", fieldErrors?.password, true)}
        />
      </Field>
      <Field id="confirm" label="Confirm new password" required error={fieldErrors?.confirm}>
        <Input
          id="confirm"
          name="confirm"
          type="password"
          autoComplete="new-password"
          required
          invalid={Boolean(fieldErrors?.confirm)}
          {...describedBy("confirm", fieldErrors?.confirm)}
        />
      </Field>
      <div>
        <Button type="submit" pending={pending}>
          Change password
        </Button>
      </div>
    </form>
  );
}
