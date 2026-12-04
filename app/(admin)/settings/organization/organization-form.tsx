"use client";

import { useActionState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { describedBy, Field, Input, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import type { ActionResult } from "@/lib/action-result";
import { keepValuesOnSubmit } from "@/lib/form";
import type { Organization } from "@/lib/settings";
import { saveOrganization } from "./actions";

type FieldDef = {
  key: keyof Organization;
  label: string;
  required?: boolean;
  hint?: string;
  type?: "text" | "email" | "tel" | "textarea";
  dir?: "rtl";
  lang?: string;
  autoComplete?: string;
  wide?: boolean;
};

const GROUPS: { title: string; description: string; fields: FieldDef[] }[] = [
  {
    title: "School",
    description: "Shown on the enrollment form, emails and receipts.",
    fields: [
      { key: "name", label: "School name", required: true, autoComplete: "organization", wide: true },
      { key: "name_arabic", label: "Name in Arabic", dir: "rtl", lang: "ar" },
      { key: "parent_organization", label: "Parent organization" },
      { key: "parent_organization_korean", label: "Parent organization in Korean", lang: "ko", wide: true },
    ],
  },
  {
    title: "Contact",
    description: "How families reach the school.",
    fields: [
      { key: "phone", label: "Phone", required: true, type: "tel", autoComplete: "tel" },
      { key: "email", label: "Email", type: "email", autoComplete: "email" },
      { key: "whatsapp", label: "WhatsApp", type: "tel", hint: "With country code, e.g. +82 10 1234 5678." },
      { key: "website", label: "Website" },
      { key: "facebook", label: "Facebook or Messenger link", wide: true },
    ],
  },
  {
    title: "Address and receipts",
    description: "The address appears on receipts; the footer is printed at the bottom of each receipt.",
    fields: [
      { key: "address", label: "Address (Korean)", required: true, type: "textarea", lang: "ko", autoComplete: "street-address" },
      { key: "address_english", label: "Address (English)", type: "textarea" },
      { key: "receipt_footer", label: "Receipt footer", type: "textarea", wide: true, hint: "Optional. For example, a thank-you line or bank details." },
    ],
  },
];

export function OrganizationForm({ initial, readOnly }: { initial: Organization; readOnly: boolean }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(saveOrganization, null);
  const toast = useToast();
  const fieldErrors = state && !state.ok ? state.fieldErrors : undefined;

  useEffect(() => {
    if (!state) return;
    if (state.ok) toast.success(state.message ?? "Saved.");
    else if (!state.fieldErrors) toast.error(state.error);
  }, [state, toast]);

  return (
    <form onSubmit={keepValuesOnSubmit(action)} className="flex flex-col gap-4" noValidate>
      {GROUPS.map((group) => (
        <Card key={group.title}>
          <CardHeader title={group.title} description={group.description} />
          <CardBody className="grid gap-4 md:grid-cols-2">
            {group.fields.map((f) => {
              const error = fieldErrors?.[f.key];
              const common = {
                id: f.key,
                name: f.key,
                defaultValue: initial[f.key],
                readOnly,
                required: f.required,
                dir: f.dir,
                lang: f.lang,
                autoComplete: f.autoComplete ?? "off",
                invalid: Boolean(error),
                ...describedBy(f.key, error, Boolean(f.hint)),
              };
              return (
                <Field
                  key={f.key}
                  id={f.key}
                  label={f.label}
                  required={f.required && !readOnly}
                  hint={f.hint}
                  error={error}
                  className={f.wide ? "md:col-span-2" : undefined}
                >
                  {f.type === "textarea" ? (
                    <Textarea {...common} rows={2} />
                  ) : (
                    <Input {...common} type={f.type ?? "text"} />
                  )}
                </Field>
              );
            })}
          </CardBody>
        </Card>
      ))}
      {readOnly ? null : (
        <div className="sticky bottom-0 -mx-4 flex justify-end border-t border-gray-200 bg-white/95 px-4 py-3 lg:static lg:mx-0 lg:border-0 lg:bg-transparent lg:p-0">
          <Button type="submit" pending={pending}>
            Save changes
          </Button>
        </div>
      )}
    </form>
  );
}
