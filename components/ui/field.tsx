import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

const control =
  "w-full rounded-sm border bg-white px-3 text-base text-gray-900 placeholder:text-gray-500 transition-colors duration-150 md:text-body disabled:bg-gray-100 disabled:text-gray-600 read-only:bg-gray-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600";

function borderFor(invalid?: boolean) {
  return invalid ? "border-danger-text" : "border-gray-300";
}

type FieldProps = {
  id: string;
  label: string;
  required?: boolean;
  hint?: ReactNode;
  error?: string;
  className?: string;
  children: ReactNode;
};

/** Label above, hint and error below; error is announced and linked to the control. */
export function Field({ id, label, required, hint, error, className, children }: FieldProps) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-body font-medium text-gray-700">
        {label}
        {required ? (
          <span className="text-danger-text" aria-hidden="true">
            {" "}
            *
          </span>
        ) : null}
      </label>
      {children}
      {hint && !error ? (
        <p id={`${id}-hint`} className="text-small text-gray-500">
          {hint}
        </p>
      ) : null}
      <p id={`${id}-error`} aria-live="polite" className={cn("text-small text-danger-text", !error && "sr-only")}>
        {error ?? ""}
      </p>
    </div>
  );
}

/** aria props that link a control to its Field's hint and error. */
export function describedBy(id: string, error?: string, hint?: boolean) {
  return {
    "aria-invalid": error ? true : undefined,
    "aria-describedby": [error ? `${id}-error` : null, hint && !error ? `${id}-hint` : null]
      .filter(Boolean)
      .join(" ") || undefined,
  } as const;
}

export function Input({ className, invalid, ...rest }: InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }) {
  return <input className={cn(control, "h-10 md:h-9", borderFor(invalid), className)} {...rest} />;
}

export function Textarea({
  className,
  invalid,
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }) {
  return <textarea className={cn(control, "min-h-20 py-2", borderFor(invalid), className)} {...rest} />;
}

export function Select({
  className,
  invalid,
  children,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean }) {
  return (
    <select className={cn(control, "h-10 pr-8 md:h-9", borderFor(invalid), className)} {...rest}>
      {children}
    </select>
  );
}
