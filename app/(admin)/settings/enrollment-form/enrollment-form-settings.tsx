"use client";

import { ExternalLink } from "lucide-react";
import { useId, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { describedBy, Field, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { saveEnrollmentForm } from "./actions";

type Values = { open: boolean; intro: string; scholarship_callout: string; success_message: string };

export function EnrollmentFormSettings({ initial, readOnly }: { initial: Values; readOnly: boolean }) {
  const id = useId();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [v, setV] = useState<Values>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string>();
  const set = <K extends keyof Values>(key: K, value: Values[K]) => setV((old) => ({ ...old, [key]: value }));

  const save = () =>
    startTransition(async () => {
      const result = await saveEnrollmentForm(v);
      if (!result.ok) {
        setErrors(result.fieldErrors ?? {});
        setError(result.error);
        return;
      }
      setErrors({});
      setError(undefined);
      toast.success(result.message ?? "Saved.");
    });

  const text = (key: "intro" | "scholarship_callout" | "success_message", label: string, hint: string, max: number, rows: number) => (
    <Field id={`${id}-${key}`} label={label} required={key !== "scholarship_callout"} hint={hint} error={errors[key]}>
      <Textarea
        id={`${id}-${key}`}
        value={v[key]}
        rows={rows}
        maxLength={max}
        readOnly={readOnly}
        invalid={Boolean(errors[key])}
        onChange={(e) => set(key, e.target.value)}
        {...describedBy(`${id}-${key}`, errors[key], true)}
      />
    </Field>
  );

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (!readOnly) save();
      }}
    >
      <Card>
        <CardHeader
          title="Is the form open?"
          description="When closed, the page shows the closed message with the school's phone number, and nothing can be submitted."
          actions={
            <a
              href="/enroll"
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-11 items-center gap-1.5 rounded-sm px-2.5 text-body text-primary-700 hover:bg-primary-50 md:h-9"
            >
              Open the form
              <ExternalLink aria-hidden="true" className="size-4" />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          }
        />
        <CardBody>
          <fieldset disabled={readOnly} className="flex flex-col gap-2 sm:flex-row">
            <legend className="sr-only">Form status</legend>
            {[
              { value: true, label: "Open", detail: "Families can apply online." },
              { value: false, label: "Closed", detail: "No new applications from the website." },
            ].map((o) => (
              <label
                key={String(o.value)}
                className={cn(
                  "flex min-h-11 flex-1 cursor-pointer items-start gap-3 rounded-sm border px-3 py-2.5",
                  v.open === o.value ? "border-primary-600 bg-primary-50" : "border-gray-300 bg-white hover:bg-gray-50",
                  readOnly && "cursor-default",
                )}
              >
                <input
                  type="radio"
                  name={`${id}-open`}
                  checked={v.open === o.value}
                  onChange={() => set("open", o.value)}
                  className="mt-0.5 size-4 accent-primary-600"
                />
                <span className="flex flex-col">
                  <span className="text-body font-medium text-gray-900">{o.label}</span>
                  <span className="text-small text-gray-600">{o.detail}</span>
                </span>
              </label>
            ))}
          </fieldset>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Texts on the form" description="Plain text. Line breaks are kept." />
        <CardBody className="flex flex-col gap-5">
          {text("intro", "Introduction", "Shown at the top of the form, under the school's name.", 1500, 4)}
          {text("scholarship_callout", "Scholarship note", "Shown near the top of the form with the school's phone number. Leave empty to hide it.", 800, 3)}
          {text("success_message", "Success message", "Shown after a family submits the form.", 600, 3)}
        </CardBody>
      </Card>

      {readOnly ? null : (
        <div className="flex flex-col-reverse items-stretch gap-3 sm:flex-row sm:items-center sm:justify-end">
          {error ? (
            <p role="alert" className="text-body text-danger-text">
              {error}
            </p>
          ) : null}
          <Button type="submit" pending={pending}>
            Save enrollment form
          </Button>
        </div>
      )}
    </form>
  );
}
