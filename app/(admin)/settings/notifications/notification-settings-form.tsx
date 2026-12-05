"use client";

import { useId, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { describedBy, Field, Input, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import {
  BIRTHDAY_PLACEHOLDERS,
  DEFAULT_BIRTHDAY_ADULT,
  DEFAULT_BIRTHDAY_CHILD,
  EVENING_JOB_TIME,
  EVENTS,
  type EventKey,
  fillBirthdayMessage,
  type NotificationSettings,
} from "@/lib/notification-settings";
import { saveNotificationSettings } from "./actions";

type Values = Omit<NotificationSettings, "absence_threshold"> & { absence_threshold: string };

function Check({
  checked,
  disabled,
  label,
  onChange,
}: {
  checked: boolean;
  disabled: boolean;
  label: string;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="inline-flex size-11 cursor-pointer items-center justify-center rounded-sm hover:bg-gray-100 has-disabled:cursor-default has-disabled:hover:bg-transparent md:size-9">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="size-4 accent-primary-600"
        aria-label={label}
      />
    </label>
  );
}

export function NotificationSettingsForm({
  initial,
  readOnly,
  schoolName,
}: {
  initial: NotificationSettings;
  readOnly: boolean;
  schoolName: string;
}) {
  const id = useId();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [v, setV] = useState<Values>({ ...initial, absence_threshold: String(initial.absence_threshold) });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string>();
  const set = <K extends keyof Values>(key: K, value: Values[K]) => setV((old) => ({ ...old, [key]: value }));
  const setChannel = (key: EventKey, channel: "in_app" | "email", value: boolean) =>
    setV((old) => ({ ...old, events: { ...old.events, [key]: { ...old.events[key], [channel]: value } } }));

  const save = () =>
    startTransition(async () => {
      const result = await saveNotificationSettings(v);
      if (!result.ok) {
        setErrors(result.fieldErrors ?? {});
        setError(result.error);
        return;
      }
      setErrors({});
      setError(undefined);
      toast.success(result.message ?? "Saved.");
    });

  const message = (key: "birthday_adult" | "birthday_child", label: string, hint: string, fallback: string, sample: { age: number; guardian: string | null }) => (
    <Field id={`${id}-${key}`} label={label} required hint={hint} error={errors[key]}>
      <Textarea
        id={`${id}-${key}`}
        rows={3}
        maxLength={600}
        value={v[key]}
        readOnly={readOnly}
        invalid={Boolean(errors[key])}
        onChange={(e) => set(key, e.target.value)}
        {...describedBy(`${id}-${key}`, errors[key], true)}
      />
      <p className="rounded-sm bg-gray-50 px-3 py-2 text-small text-gray-700">
        <span className="font-medium text-gray-900">Preview: </span>
        {fillBirthdayMessage(v[key].trim() || fallback, { name: "Amina", age: sample.age, guardian: sample.guardian, school: schoolName })}
      </p>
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
          title="Events"
          description={`In-app notes appear under the bell. Emails go to every active admin. The evening check runs once a day at about ${EVENING_JOB_TIME} Korea time.`}
        />
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-body">
            <caption className="sr-only">Notification channels for each event</caption>
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50 text-left text-caption text-gray-600">
                <th scope="col" className="px-4 py-2 font-medium md:px-5">
                  Event
                </th>
                <th scope="col" className="w-20 px-1 py-2 text-center font-medium">
                  In-app
                </th>
                <th scope="col" className="w-20 px-1 py-2 text-center font-medium md:pr-4">
                  Email
                </th>
              </tr>
            </thead>
            <tbody>
              {EVENTS.map((e) => (
                <tr key={e.key} className="border-b border-gray-100 last:border-0">
                  <th scope="row" className="px-4 py-2.5 text-left font-normal md:px-5">
                    <span className="block text-gray-900">{e.label}</span>
                    <span className="block text-small text-gray-500">
                      {e.who} · {e.detail}
                    </span>
                  </th>
                  <td className="px-1 text-center">
                    <Check
                      checked={v.events[e.key].in_app}
                      disabled={readOnly}
                      label={`${e.label}: in-app`}
                      onChange={(c) => setChannel(e.key, "in_app", c)}
                    />
                  </td>
                  <td className="px-1 text-center md:pr-4">
                    {e.email ? (
                      <Check
                        checked={v.events[e.key].email}
                        disabled={readOnly}
                        label={`${e.label}: email`}
                        onChange={(c) => setChannel(e.key, "email", c)}
                      />
                    ) : (
                      <span className="text-gray-400" aria-label="No email for this event">
                        —
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <CardBody className="flex flex-col gap-3 border-t border-gray-200">
          <p className="text-small text-gray-600">
            Always shown in-app: <span className="text-gray-900">second course (close the previous course?)</span>, because it waits for a decision,
            and the monthly bill run and import results.
          </p>
          <label className="flex min-h-11 items-start gap-3">
            <input
              type="checkbox"
              checked={v.unpaid_family_email}
              disabled={readOnly}
              onChange={(e) => set("unpaid_family_email", e.target.checked)}
              className="mt-1 size-4 accent-primary-600"
            />
            <span className="flex flex-col">
              <span className="text-body text-gray-900">Email a reminder to the family for an unpaid month</span>
              <span className="text-small text-gray-600">
                Once per month and student, to the student&apos;s email, when the reminder days in Settings → Billing have passed.
              </span>
            </span>
          </label>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Absence alert" description="Excused days neither count nor break a run; Present or Late ends it." />
        <CardBody>
          <Field
            id={`${id}-threshold`}
            label="Alert after this many absences in a row"
            required
            hint="From 2 to 20. Used by Attendance → Alerts, the dashboard and the evening check."
            error={errors.absence_threshold}
          >
            <Input
              id={`${id}-threshold`}
              inputMode="numeric"
              maxLength={2}
              value={v.absence_threshold}
              readOnly={readOnly}
              invalid={Boolean(errors.absence_threshold)}
              onChange={(e) => set("absence_threshold", e.target.value)}
              className="tabular md:w-32"
              {...describedBy(`${id}-threshold`, errors.absence_threshold, true)}
            />
          </Field>
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Birthday wishes"
          description={`"Send wishes" opens WhatsApp with this text. You can use ${BIRTHDAY_PLACEHOLDERS.join(", ")}.`}
        />
        <CardBody className="flex flex-col gap-5">
          {message("birthday_adult", "18 or older (to the student)", "{name} is the first name.", DEFAULT_BIRTHDAY_ADULT, { age: 19, guardian: null })}
          {message(
            "birthday_child",
            "Under 18 (to the parent or guardian)",
            "{guardian} is the guardian's name, or \"family\" when none is recorded.",
            DEFAULT_BIRTHDAY_CHILD,
            { age: 9, guardian: "Fatima" },
          )}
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
            Save notification settings
          </Button>
        </div>
      )}
    </form>
  );
}
