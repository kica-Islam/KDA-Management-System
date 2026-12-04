import { type FormEvent, startTransition } from "react";

/**
 * Submit handler for useActionState forms that must keep what was typed.
 * (A plain `<form action>` is reset by React after every submit, which would
 * wipe an admin's edits when the server returns a validation error.)
 */
export function keepValuesOnSubmit(dispatch: (formData: FormData) => void) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => dispatch(formData));
  };
}
