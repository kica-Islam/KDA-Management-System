"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteRoom, saveRoom } from "@/app/(admin)/classes/actions";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { describedBy, Field, Input, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";

export type RoomView = { id: string; name: string; capacity: number | null; note: string | null; active: boolean; classes: number };

/** Add or edit a room. */
export function RoomButton({ room }: { room?: RoomView }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [name, setName] = useState(room?.name ?? "");
  const [capacity, setCapacity] = useState(room?.capacity ? String(room.capacity) : "");
  const [note, setNote] = useState(room?.note ?? "");
  const [active, setActive] = useState(room?.active ?? true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string>();
  const key = room?.id ?? "new";

  const close = () => {
    if (pending) return;
    setOpen(false);
    setErrors({});
    setError(undefined);
  };

  const submit = () =>
    start(async () => {
      const res = await saveRoom(room?.id ?? null, { name, capacity, note, active });
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {});
        setError(res.fieldErrors ? undefined : res.error);
        return;
      }
      toast.success(res.message ?? "Saved.");
      setOpen(false);
      if (!room) {
        setName("");
        setCapacity("");
        setNote("");
      }
      router.refresh();
    });

  return (
    <>
      {room ? (
        <Button variant="ghost" size="icon" aria-label={`Edit ${room.name}`} onClick={() => setOpen(true)}>
          <Pencil aria-hidden="true" className="size-4" />
        </Button>
      ) : (
        <Button onClick={() => setOpen(true)} icon={<Plus aria-hidden="true" className="size-4" />}>
          Add room
        </Button>
      )}
      <Dialog
        open={open}
        onClose={close}
        busy={pending}
        title={room ? `Edit ${room.name}` : "Add a room"}
        footer={
          <>
            <Button variant="secondary" onClick={close} disabled={pending}>
              Cancel
            </Button>
            <Button onClick={submit} pending={pending}>
              {room ? "Save room" : "Add room"}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          {error ? (
            <p role="alert" className="text-body text-danger-text">
              {error}
            </p>
          ) : null}
          <Field id={`room-name-${key}`} label="Name" required error={errors.name} hint="e.g. Classroom 1, Library">
            <Input id={`room-name-${key}`} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} invalid={Boolean(errors.name)} {...describedBy(`room-name-${key}`, errors.name, true)} />
          </Field>
          <Field id={`room-cap-${key}`} label="Seats" error={errors.capacity} hint="Optional.">
            <Input id={`room-cap-${key}`} inputMode="numeric" value={capacity} onChange={(e) => setCapacity(e.target.value)} maxLength={3} invalid={Boolean(errors.capacity)} {...describedBy(`room-cap-${key}`, errors.capacity, true)} />
          </Field>
          <Field id={`room-note-${key}`} label="Note" error={errors.note}>
            <Textarea id={`room-note-${key}`} value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={300} invalid={Boolean(errors.note)} {...describedBy(`room-note-${key}`, errors.note)} />
          </Field>
          {room ? (
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-body text-gray-800 md:min-h-9">
              <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="size-4" />
              In use (can be chosen for classes)
            </label>
          ) : null}
        </div>
      </Dialog>
    </>
  );
}

/** Delete a room no class uses (the database refuses otherwise). */
export function DeleteRoomButton({ room }: { room: RoomView }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        aria-label={room.classes ? `${room.name} is used by classes and cannot be deleted` : `Delete ${room.name}`}
        title={room.classes ? "Used by classes: mark it as not in use instead." : undefined}
        disabled={room.classes > 0}
        onClick={() => setOpen(true)}
      >
        <Trash2 aria-hidden="true" className="size-4" />
      </Button>
      <ConfirmDialog
        open={open}
        onClose={() => {
          setOpen(false);
          setError(undefined);
        }}
        title={`Delete ${room.name}?`}
        body="No class uses this room. The deletion is saved in the audit log."
        confirmLabel="Delete room"
        destructive
        pending={pending}
        error={error}
        onConfirm={() =>
          start(async () => {
            const res = await deleteRoom(room.id);
            if (!res.ok) {
              setError(res.error);
              return;
            }
            toast.success(res.message ?? "Room deleted.");
            setOpen(false);
            router.refresh();
          })
        }
      />
    </>
  );
}
