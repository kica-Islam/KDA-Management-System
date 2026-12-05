"use client";

import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { useId, useState, useTransition } from "react";
import { saveBillingSettings } from "@/app/(admin)/billing/actions";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { describedBy, Field, Input } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import type { BillingSettings } from "@/lib/billing";

type Values = {
  bill_day: string;
  unpaid_reminder_days: string;
  receipt_prefix: string;
  family_size_limit: string;
  payment_methods: string[];
  free_conditions: string[];
};

export function BillingSettingsForm({
  billing,
  conditions,
  readOnly,
  sampleYear,
}: {
  billing: BillingSettings;
  conditions: string[];
  readOnly: boolean;
  sampleYear: number;
}) {
  const id = useId();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const initial: Values = {
    bill_day: String(billing.bill_day),
    unpaid_reminder_days: String(billing.unpaid_reminder_days),
    receipt_prefix: billing.receipt_prefix,
    family_size_limit: String(billing.family_size_limit),
    payment_methods: billing.payment_methods,
    free_conditions: conditions,
  };
  const [v, setV] = useState<Values>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string>();
  const set = <K extends keyof Values>(key: K, value: Values[K]) => setV((old) => ({ ...old, [key]: value }));

  const save = () =>
    startTransition(async () => {
      const result = await saveBillingSettings({
        ...v,
        payment_methods: v.payment_methods.map((m) => m.trim()),
        free_conditions: v.free_conditions.map((c) => c.trim()),
      });
      if (!result.ok) {
        setErrors(result.fieldErrors ?? {});
        setError(result.fieldErrors && Object.keys(result.fieldErrors).length ? "Check the highlighted fields." : result.error);
        return;
      }
      setErrors({});
      setError(undefined);
      toast.success(result.message ?? "Saved.");
    });

  const listError = (key: "payment_methods" | "free_conditions") =>
    Object.entries(errors).find(([k]) => k === key || k.startsWith(`${key}.`))?.[1];

  const number = (key: "bill_day" | "unpaid_reminder_days" | "family_size_limit", label: string, hint: string) => (
    <Field id={`${id}-${key}`} label={label} required hint={hint} error={errors[key]}>
      <Input
        id={`${id}-${key}`}
        inputMode="numeric"
        value={v[key]}
        maxLength={2}
        readOnly={readOnly}
        invalid={Boolean(errors[key])}
        onChange={(e) => set(key, e.target.value)}
        className="tabular md:w-32"
        {...describedBy(`${id}-${key}`, errors[key], true)}
      />
    </Field>
  );

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <CardHeader title="Monthly bills and receipts" description="Currency: Korean won (₩), whole numbers." />
        <CardBody className="grid gap-5 md:grid-cols-2">
          {number("bill_day", "Bill day", "Day of the month (1–28) when the month's bills are created automatically.")}
          {number("unpaid_reminder_days", "Unpaid reminder after (days)", "Days after the bill day before an unpaid month is flagged.")}
          <Field
            id={`${id}-prefix`}
            label="Receipt number prefix"
            required
            hint={`Receipts are numbered ${(v.receipt_prefix || "DA").toUpperCase()}-${sampleYear}-00001, counting up each year.`}
            error={errors.receipt_prefix}
          >
            <Input
              id={`${id}-prefix`}
              value={v.receipt_prefix}
              maxLength={6}
              readOnly={readOnly}
              invalid={Boolean(errors.receipt_prefix)}
              onChange={(e) => set("receipt_prefix", e.target.value.toUpperCase())}
              className="uppercase md:w-32"
              autoCapitalize="characters"
              {...describedBy(`${id}-prefix`, errors.receipt_prefix, true)}
            />
          </Field>
          {number("family_size_limit", "Family size limit", "Most students in one family (2–12).")}
        </CardBody>
      </Card>

      <ListEditor
        title="Payment methods"
        description="Chosen on every payment. Removing a method keeps it on past payments."
        itemLabel="Payment method"
        addLabel="Add method"
        max={10}
        maxLength={40}
        items={v.payment_methods}
        onChange={(items) => set("payment_methods", items)}
        error={listError("payment_methods")}
        readOnly={readOnly}
      />
      <ListEditor
        title="Free-transport conditions"
        description="An admin picks one when marking a student's transport as free."
        itemLabel="Condition"
        addLabel="Add condition"
        max={20}
        maxLength={80}
        items={v.free_conditions}
        onChange={(items) => set("free_conditions", items)}
        error={listError("free_conditions")}
        readOnly={readOnly}
      />

      {error ? (
        <p role="alert" className="rounded-sm bg-danger-bg px-3 py-2 text-small text-danger-text">
          {error}
        </p>
      ) : null}
      {!readOnly ? (
        <div className="flex gap-2">
          <Button pending={pending} onClick={save}>
            Save billing settings
          </Button>
          <Button
            variant="ghost"
            disabled={pending}
            onClick={() => {
              setV(initial);
              setErrors({});
              setError(undefined);
            }}
          >
            Undo changes
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function ListEditor({
  title,
  description,
  itemLabel,
  addLabel,
  max,
  maxLength,
  items,
  onChange,
  error,
  readOnly,
}: {
  title: string;
  description: string;
  itemLabel: string;
  addLabel: string;
  max: number;
  maxLength: number;
  items: string[];
  onChange: (items: string[]) => void;
  error?: string;
  readOnly: boolean;
}) {
  const id = useId();
  const move = (i: number, d: -1 | 1) => {
    const next = [...items];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    onChange(next);
  };
  return (
    <Card>
      <CardHeader title={title} description={description} />
      <CardBody className="flex flex-col gap-3">
        <ol className="flex flex-col gap-2" aria-describedby={error ? `${id}-error` : undefined}>
          {items.map((item, i) => (
            <li key={i} className="flex items-center gap-1.5">
              <span className="w-6 shrink-0 text-right text-small text-gray-500 tabular">{i + 1}.</span>
              <Input
                aria-label={`${itemLabel} ${i + 1}`}
                value={item}
                maxLength={maxLength}
                readOnly={readOnly}
                onChange={(e) => onChange(items.map((x, j) => (j === i ? e.target.value : x)))}
                className="max-w-md"
              />
              {!readOnly ? (
                <>
                  <Button size="icon" variant="ghost" aria-label={`Move ${item || itemLabel.toLowerCase()} up`} disabled={i === 0} onClick={() => move(i, -1)}>
                    <ArrowUp aria-hidden="true" className="size-4" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Move ${item || itemLabel.toLowerCase()} down`}
                    disabled={i === items.length - 1}
                    onClick={() => move(i, 1)}
                  >
                    <ArrowDown aria-hidden="true" className="size-4" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Remove ${item || itemLabel.toLowerCase()}`}
                    onClick={() => onChange(items.filter((_, j) => j !== i))}
                  >
                    <X aria-hidden="true" className="size-4" />
                  </Button>
                </>
              ) : null}
            </li>
          ))}
        </ol>
        {items.length === 0 ? <p className="text-small text-gray-500">None yet.</p> : null}
        <p id={`${id}-error`} aria-live="polite" className={error ? "text-small text-danger-text" : "sr-only"}>
          {error ?? ""}
        </p>
        {!readOnly && items.length < max ? (
          <Button size="sm" variant="secondary" className="self-start" icon={<Plus aria-hidden="true" className="size-4" />} onClick={() => onChange([...items, ""])}>
            {addLabel}
          </Button>
        ) : null}
      </CardBody>
    </Card>
  );
}
