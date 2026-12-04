"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { describedBy, Field, Input } from "@/components/ui/field";
import type { ActionResult } from "@/lib/action-result";
import { signIn } from "./actions";

export function LoginForm({ next, notice }: { next?: string; notice?: string }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(signIn, null);
  // Kept in state so a failed attempt does not clear what was typed.
  const [email, setEmail] = useState("");
  const fieldErrors = state && !state.ok ? state.fieldErrors : undefined;
  const formError = state && !state.ok && !fieldErrors ? state.error : undefined;

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      {next ? <input type="hidden" name="next" value={next} /> : null}
      {notice && !state ? (
        <p role="status" className="rounded-sm bg-info-bg px-3 py-2 text-small text-info-text">
          {notice}
        </p>
      ) : null}
      {formError ? (
        <p role="alert" className="rounded-sm bg-danger-bg px-3 py-2 text-small text-danger-text">
          {formError}
        </p>
      ) : null}
      <Field id="email" label="Email" error={fieldErrors?.email}>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          inputMode="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoFocus
          invalid={Boolean(fieldErrors?.email)}
          {...describedBy("email", fieldErrors?.email)}
        />
      </Field>
      <Field id="password" label="Password" error={fieldErrors?.password}>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          invalid={Boolean(fieldErrors?.password)}
          {...describedBy("password", fieldErrors?.password)}
        />
      </Field>
      <Button type="submit" pending={pending} className="mt-2 w-full">
        Sign in
      </Button>
    </form>
  );
}
