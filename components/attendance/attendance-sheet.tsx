"use client";

import { CheckCheck, MessageSquareText, Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { saveAttendance } from "@/app/(admin)/attendance/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { type AttendanceMark, MARKS } from "@/lib/teaching";

export type SheetStudent = { student_id: string; student_no: number; student_name: string; mark: AttendanceMark | null; note: string };

const SELECTED: Record<AttendanceMark, string> = {
  present: "peer-checked:border-success-text peer-checked:bg-success-bg peer-checked:text-success-text",
  absent: "peer-checked:border-danger-text peer-checked:bg-danger-bg peer-checked:text-danger-text",
  late: "peer-checked:border-warning-text peer-checked:bg-warning-bg peer-checked:text-warning-text",
  excused: "peer-checked:border-info-text peer-checked:bg-info-bg peer-checked:text-info-text",
};

/**
 * One tap per student (spec 7.3): Present / Absent / Late / Excused, with an
 * optional note. Corrections to a saved day are logged old → new.
 */
export function AttendanceSheet({ classId, date, students, taken, backHref }: { classId: string; date: string; students: SheetStudent[]; taken: boolean; backHref: string }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [marks, setMarks] = useState<Record<string, AttendanceMark | null>>(() => Object.fromEntries(students.map((s) => [s.student_id, s.mark])));
  const [notes, setNotes] = useState<Record<string, string>>(() => Object.fromEntries(students.map((s) => [s.student_id, s.note])));
  const [openNotes, setOpenNotes] = useState<Set<string>>(() => new Set(students.filter((s) => s.note).map((s) => s.student_id)));
  const [error, setError] = useState<string>();

  const counts = useMemo(() => {
    const c = { present: 0, absent: 0, late: 0, excused: 0, none: 0 };
    for (const s of students) c[marks[s.student_id] ?? "none"] += 1;
    return c;
  }, [marks, students]);
  const dirty = students.some((s) => marks[s.student_id] !== s.mark || (notes[s.student_id] ?? "").trim() !== s.note);
  const ready = counts.none === 0 && (!taken || dirty);

  const save = () =>
    start(async () => {
      setError(undefined);
      const res = await saveAttendance(
        classId,
        date,
        students.filter((s) => marks[s.student_id]).map((s) => ({ student_id: s.student_id, mark: marks[s.student_id] as AttendanceMark, note: notes[s.student_id] ?? "" })),
      );
      if (!res.ok) {
        setError(res.error);
        toast.error(res.error);
        return;
      }
      toast.success(res.message ?? "Saved.");
      router.push(backHref);
    });

  return (
    <div className="flex flex-col gap-4 pb-24 md:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex flex-wrap gap-x-3 gap-y-1 text-body text-gray-700" aria-live="polite">
          {MARKS.map((m) => (
            <span key={m.value}>
              {m.label} <span className="font-medium text-gray-900 tabular">{counts[m.value]}</span>
            </span>
          ))}
          <span className={counts.none ? "font-medium text-warning-text" : "text-gray-500"}>
            Not marked <span className="tabular">{counts.none}</span>
          </span>
        </p>
        <Button
          variant="secondary"
          onClick={() => setMarks(Object.fromEntries(students.map((s) => [s.student_id, "present" as const])))}
          icon={<CheckCheck aria-hidden="true" className="size-4" />}
        >
          All present
        </Button>
      </div>

      <ul className="divide-y divide-gray-100 rounded-md border border-gray-200 bg-white shadow-sm">
        {students.map((s) => {
          const noteOpen = openNotes.has(s.student_id);
          const changed = taken && s.mark !== null && marks[s.student_id] !== s.mark;
          return (
            <li key={s.student_id} className="flex flex-col gap-2 px-3 py-2.5 md:px-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="font-medium text-gray-900">
                    {s.student_name} <span className="font-normal text-small text-gray-500 tabular">#{s.student_no}</span>
                  </p>
                  {changed ? <p className="text-small text-warning-text">Changed from {MARKS.find((m) => m.value === s.mark)?.label}</p> : null}
                </div>
                <div className="flex items-center gap-1.5">
                  <div role="radiogroup" aria-label={`Attendance for ${s.student_name}`} className="flex gap-1.5">
                    {MARKS.map((m) => (
                      <label key={m.value} className="relative">
                        <input
                          type="radio"
                          name={`mark-${s.student_id}`}
                          value={m.value}
                          checked={marks[s.student_id] === m.value}
                          onChange={() => setMarks((p) => ({ ...p, [s.student_id]: m.value }))}
                          className="peer sr-only"
                        />
                        <span
                          className={cn(
                            "inline-flex h-11 min-w-11 cursor-pointer items-center justify-center rounded-sm border border-gray-300 bg-white px-2 text-body font-medium text-gray-700 transition-colors duration-150 select-none hover:bg-gray-50 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary-600 lg:px-3",
                            SELECTED[m.value],
                          )}
                        >
                          <span aria-hidden="true" className="lg:hidden">
                            {m.short}
                          </span>
                          <span className="sr-only lg:not-sr-only">{m.label}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-11 md:size-11"
                    aria-expanded={noteOpen}
                    aria-label={`${noteOpen ? "Hide" : "Add a"} note for ${s.student_name}`}
                    onClick={() =>
                      setOpenNotes((p) => {
                        const n = new Set(p);
                        if (n.has(s.student_id)) n.delete(s.student_id);
                        else n.add(s.student_id);
                        return n;
                      })
                    }
                  >
                    <MessageSquareText aria-hidden="true" className={cn("size-4", notes[s.student_id] ? "text-primary-600" : undefined)} />
                  </Button>
                </div>
              </div>
              {noteOpen ? (
                <Input
                  aria-label={`Note for ${s.student_name}`}
                  placeholder="Optional note, e.g. arrived 15 minutes late"
                  maxLength={300}
                  value={notes[s.student_id] ?? ""}
                  onChange={(e) => setNotes((p) => ({ ...p, [s.student_id]: e.target.value }))}
                />
              ) : null}
            </li>
          );
        })}
      </ul>

      {error ? (
        <p role="alert" className="rounded-sm bg-danger-bg px-3 py-2 text-body text-danger-text">
          {error}
        </p>
      ) : null}

      <div className="fixed inset-x-0 bottom-0 z-10 border-t border-gray-200 bg-white px-4 py-3 shadow-md md:static md:border-0 md:bg-transparent md:p-0 md:shadow-none">
        <div className="flex items-center justify-end gap-3">
          <p className="text-small text-gray-600" aria-live="polite">
            {counts.none ? `Mark everyone to save (${counts.none} left).` : taken && !dirty ? "No changes yet." : taken ? "Changes are logged as corrections." : null}
          </p>
          <Button onClick={save} pending={pending} disabled={!ready} icon={<Save aria-hidden="true" className="size-4" />} className="h-11 md:h-9">
            {taken ? "Save corrections" : "Save attendance"}
          </Button>
        </div>
      </div>
    </div>
  );
}
