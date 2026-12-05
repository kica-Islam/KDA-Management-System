"use client";

import { DatabaseBackup } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { describedBy, Field, Input } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { backUpNow, saveBackupSheet } from "./actions";

export function SheetLinkForm({ initial }: { initial: string }) {
  const id = useId();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [url, setUrl] = useState(initial);
  const [error, setError] = useState<string>();
  return (
    <form
      className="flex flex-col gap-3 md:flex-row md:items-start"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const result = await saveBackupSheet({ sheet_url: url });
          if (!result.ok) {
            setError(result.fieldErrors?.sheet_url ?? result.error);
            return;
          }
          setError(undefined);
          toast.success(result.message ?? "Saved.");
        });
      }}
    >
      <Field
        id={`${id}-url`}
        label="Google Sheet link"
        hint="The private Sheet the nightly backup writes to. Only for opening it from here."
        error={error}
        className="flex-1"
      >
        <Input
          id={`${id}-url`}
          type="url"
          inputMode="url"
          value={url}
          maxLength={300}
          placeholder="https://docs.google.com/spreadsheets/d/…"
          invalid={Boolean(error)}
          onChange={(e) => setUrl(e.target.value)}
          {...describedBy(`${id}-url`, error, true)}
        />
      </Field>
      <Button type="submit" variant="secondary" pending={pending} className="md:mt-7">
        Save link
      </Button>
    </form>
  );
}

export function BackUpNowButton({ ready }: { ready: boolean }) {
  const toast = useToast();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        icon={<DatabaseBackup aria-hidden="true" className="size-4" />}
        pending={pending}
        disabled={!ready}
        onClick={() =>
          startTransition(async () => {
            const result = await backUpNow();
            if (!result.ok) {
              setError(result.error);
              router.refresh();
              return;
            }
            setError(undefined);
            toast.success(result.message ?? "Backup finished.");
            router.refresh();
          })
        }
      >
        {pending ? "Backing up…" : "Back up now"}
      </Button>
      {pending ? <p className="text-small text-gray-600">This takes up to a minute. Keep this page open.</p> : null}
      {error ? (
        <p role="alert" className="text-small text-danger-text">
          {error}
        </p>
      ) : null}
    </div>
  );
}
