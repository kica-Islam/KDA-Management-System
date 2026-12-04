"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { describedBy, Field, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { addNote } from "../../actions";

export function NoteForm({ studentId }: { studentId: string }) {
  const [body, setBody] = useState("");
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  return (
    <form
      noValidate
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const result = await addNote(studentId, body);
          if (!result.ok) return setError(result.error);
          setError(undefined);
          setBody("");
          toast.success(result.message ?? "Note added.");
        });
      }}
    >
      <Field id="note-body" label="Add a note" error={error}>
        <Textarea
          id="note-body"
          value={body}
          maxLength={2000}
          onChange={(e) => setBody(e.target.value)}
          invalid={Boolean(error)}
          placeholder="For example: called the guardian about the schedule."
          {...describedBy("note-body", error)}
        />
      </Field>
      <Button type="submit" size="sm" pending={pending} disabled={!body.trim()} className="self-start">
        Add note
      </Button>
    </form>
  );
}
