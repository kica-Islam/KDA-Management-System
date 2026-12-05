"use client";

import { Trash2, UserMinus, UserPlus, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { type ReactNode, useId, useMemo, useState, useTransition } from "react";
import {
  addToFamily,
  createFamily,
  deleteFamily,
  type FamilyDetailsInput,
  removeFromFamily,
  updateFamily,
} from "@/app/(admin)/billing/families/actions";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { describedBy, Field, Input, Select, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { formatWon } from "@/lib/format";
import { ReasonDialog } from "./reason-dialog";

export type FamilyOption = { id: string; name: string; monthlyFee: number; children: number; matchedOn?: string };
export type StudentOption = { id: string; name: string; studentNo: number; monthlyFee: number; matchedOn?: string };

const MATCHED = (on?: string) => (on ? `Same ${on}` : "");

/** The family's monthly total now, the child's fee, and the total after (spec 8.6). */
function TotalsSummary({ current, added, members }: { current: number; added: number; members: number }) {
  return (
    <dl className="grid grid-cols-3 gap-2 rounded-sm border border-gray-200 bg-gray-50 px-3 py-2.5 text-small">
      <div>
        <dt className="text-gray-500">Family now</dt>
        <dd className="font-medium text-gray-900 tabular">{formatWon(current)}</dd>
        <dd className="text-gray-500">
          {members} {members === 1 ? "student" : "students"}
        </dd>
      </div>
      <div>
        <dt className="text-gray-500">This student</dt>
        <dd className="font-medium text-gray-900 tabular">+ {formatWon(added)}</dd>
      </div>
      <div>
        <dt className="text-gray-500">New monthly total</dt>
        <dd className="font-medium text-primary-700 tabular">{formatWon(current + added)}</dd>
      </div>
    </dl>
  );
}

function Problem({ text }: { text?: string }) {
  return text ? (
    <p role="alert" className="rounded-sm bg-danger-bg px-3 py-2 text-small text-danger-text">
      {text}
    </p>
  ) : null;
}

// ---------------------------------------------------------------------------
// Student profile: join a family or start one
// ---------------------------------------------------------------------------
export function StudentFamilyActions({
  student,
  suggestedFamilies,
  otherFamilies,
  siblings,
  contact,
  limit,
}: {
  student: StudentOption;
  /** Families matched by email or phone. */
  suggestedFamilies: FamilyOption[];
  /** Every other family, for "Choose another family". */
  otherFamilies: FamilyOption[];
  /** Students without a family who share the email or phone. */
  siblings: StudentOption[];
  contact: { lastName: string; email: string; phone: string };
  limit: number;
}) {
  const [open, setOpen] = useState<"join" | "new" | null>(null);
  const hasFamilies = suggestedFamilies.length + otherFamilies.length > 0;
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        size="sm"
        variant={suggestedFamilies.length ? "primary" : "secondary"}
        icon={<UserPlus aria-hidden="true" className="size-4" />}
        onClick={() => setOpen("join")}
        disabled={!hasFamilies}
        title={hasFamilies ? undefined : "No families yet. Start one instead."}
      >
        Add to a family
      </Button>
      <Button
        size="sm"
        variant={!suggestedFamilies.length && siblings.length ? "primary" : "secondary"}
        icon={<Users aria-hidden="true" className="size-4" />}
        onClick={() => setOpen("new")}
      >
        Start a family
      </Button>
      {open === "join" ? (
        <JoinFamilyDialog student={student} suggested={suggestedFamilies} others={otherFamilies} limit={limit} onClose={() => setOpen(null)} />
      ) : null}
      {open === "new" ? (
        <NewFamilyDialog student={student} siblings={siblings} contact={contact} limit={limit} onClose={() => setOpen(null)} />
      ) : null}
    </div>
  );
}

function JoinFamilyDialog({
  student,
  suggested,
  others,
  limit,
  onClose,
}: {
  student: StudentOption;
  suggested: FamilyOption[];
  others: FamilyOption[];
  limit: number;
  onClose: () => void;
}) {
  const id = useId();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [choice, setChoice] = useState(suggested[0]?.id ?? "");
  const [error, setError] = useState<string>();
  const all = useMemo(() => [...suggested, ...others], [suggested, others]);
  const family = all.find((f) => f.id === choice);
  const full = family ? family.children >= limit : false;

  const submit = () => {
    if (!family) {
      setError("Choose a family.");
      return;
    }
    startTransition(async () => {
      const result = await addToFamily(family.id, student.id);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success(result.message ?? "Added to the family.");
      onClose();
    });
  };

  return (
    <Dialog
      open
      onClose={onClose}
      busy={pending}
      size="md"
      title={`Add ${student.name} to a family`}
      description="Brothers and sisters in one family see one total, and one payment can cover all of them."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button pending={pending} onClick={submit} disabled={!family || full}>
            Add to family
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {suggested.length ? (
          <fieldset>
            <legend className="mb-1.5 text-body font-medium text-gray-700">Suggested (same email or phone)</legend>
            <ul className="divide-y divide-gray-200 rounded-sm border border-gray-200">
              {suggested.map((f) => (
                <li key={f.id}>
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 hover:bg-gray-50 md:min-h-10">
                    <input
                      type="radio"
                      name={`${id}-family`}
                      checked={choice === f.id}
                      onChange={() => setChoice(f.id)}
                      className="size-4 accent-primary-600"
                    />
                    <span className="flex-1">
                      <span className="block text-body text-gray-900">{f.name}</span>
                      <span className="text-small text-gray-500">
                        {MATCHED(f.matchedOn)} · {f.children} {f.children === 1 ? "student" : "students"}
                      </span>
                    </span>
                    <span className="text-small text-gray-700 tabular">{formatWon(f.monthlyFee)}/month</span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
        ) : (
          <p className="text-small text-gray-500">No family has the same email or phone. Choose one below.</p>
        )}
        {others.length ? (
          <Field id={`${id}-other`} label={suggested.length ? "Or choose another family" : "Family"} hint="Parents sometimes use two emails.">
            <Select
              id={`${id}-other`}
              value={others.some((f) => f.id === choice) ? choice : ""}
              onChange={(e) => setChoice(e.target.value || (suggested[0]?.id ?? ""))}
              {...describedBy(`${id}-other`, undefined, true)}
            >
              <option value="">{suggested.length ? "A suggested family" : "Choose a family"}</option>
              {others.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} ({f.children}, {formatWon(f.monthlyFee)}/month)
                </option>
              ))}
            </Select>
          </Field>
        ) : null}
        {family ? <TotalsSummary current={family.monthlyFee} added={student.monthlyFee} members={family.children} /> : null}
        {full ? <Problem text={`This family already has ${limit} students, the limit in Settings → Billing.`} /> : null}
        <Problem text={error} />
      </div>
    </Dialog>
  );
}

function FamilyFields({
  id,
  value,
  errors,
  onChange,
}: {
  id: string;
  value: FamilyDetailsInput;
  errors: Record<string, string>;
  onChange: (v: FamilyDetailsInput) => void;
}) {
  return (
    <>
      <Field id={`${id}-name`} label="Family name" required error={errors.name} hint='For example "Rahman family".'>
        <Input
          id={`${id}-name`}
          value={value.name}
          maxLength={120}
          invalid={Boolean(errors.name)}
          onChange={(e) => onChange({ ...value, name: e.target.value })}
          {...describedBy(`${id}-name`, errors.name, true)}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id={`${id}-email`} label="Family email" error={errors.email} hint="Optional.">
          <Input
            id={`${id}-email`}
            type="email"
            value={value.email}
            maxLength={254}
            invalid={Boolean(errors.email)}
            onChange={(e) => onChange({ ...value, email: e.target.value })}
            {...describedBy(`${id}-email`, errors.email, true)}
          />
        </Field>
        <Field id={`${id}-phone`} label="Family phone" error={errors.phone} hint="Optional.">
          <Input
            id={`${id}-phone`}
            type="tel"
            value={value.phone}
            maxLength={30}
            invalid={Boolean(errors.phone)}
            onChange={(e) => onChange({ ...value, phone: e.target.value })}
            {...describedBy(`${id}-phone`, errors.phone, true)}
          />
        </Field>
      </div>
      <Field id={`${id}-note`} label="Note" error={errors.note} hint="Optional, for admins.">
        <Textarea id={`${id}-note`} value={value.note} maxLength={2000} onChange={(e) => onChange({ ...value, note: e.target.value })} />
      </Field>
    </>
  );
}

function NewFamilyDialog({
  student,
  siblings,
  contact,
  limit,
  onClose,
}: {
  student: StudentOption;
  siblings: StudentOption[];
  contact: { lastName: string; email: string; phone: string };
  limit: number;
  onClose: () => void;
}) {
  const id = useId();
  const toast = useToast();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [details, setDetails] = useState<FamilyDetailsInput>({
    name: `${contact.lastName} family`,
    email: contact.email,
    phone: contact.phone,
    note: "",
  });
  const [chosen, setChosen] = useState<string[]>(() => siblings.map((s) => s.id).slice(0, limit - 1));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string>();
  const total = student.monthlyFee + siblings.filter((s) => chosen.includes(s.id)).reduce((sum, s) => sum + s.monthlyFee, 0);
  const tooMany = chosen.length + 1 > limit;

  const submit = () =>
    startTransition(async () => {
      const result = await createFamily({ ...details, student_ids: [student.id, ...chosen] });
      if (!result.ok) {
        setErrors(result.fieldErrors ?? {});
        setError(result.fieldErrors && Object.keys(result.fieldErrors).length ? undefined : result.error);
        return;
      }
      toast.success(result.message ?? "Family created.");
      onClose();
      router.push(`/billing/families/${result.data.id}`);
    });

  return (
    <Dialog
      open
      onClose={onClose}
      busy={pending}
      size="md"
      title="Start a family"
      description={`${student.name} and any brothers or sisters, billed as one family.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button pending={pending} onClick={submit} disabled={tooMany}>
            Create family
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <FamilyFields id={id} value={details} errors={errors} onChange={setDetails} />
        <fieldset>
          <legend className="mb-1.5 text-body font-medium text-gray-700">Students</legend>
          <ul className="divide-y divide-gray-200 rounded-sm border border-gray-200">
            <li className="flex min-h-11 items-center gap-3 px-3 py-2 md:min-h-10">
              <input type="checkbox" checked disabled className="size-4 accent-primary-600" aria-label={`${student.name} (this student)`} />
              <span className="flex-1 text-body text-gray-900">
                {student.name} <span className="text-small text-gray-500">(this student)</span>
              </span>
              <span className="text-small text-gray-700 tabular">{formatWon(student.monthlyFee)}/month</span>
            </li>
            {siblings.map((s) => (
              <li key={s.id}>
                <label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 hover:bg-gray-50 md:min-h-10">
                  <input
                    type="checkbox"
                    checked={chosen.includes(s.id)}
                    onChange={() => setChosen((c) => (c.includes(s.id) ? c.filter((x) => x !== s.id) : [...c, s.id]))}
                    className="size-4 accent-primary-600"
                  />
                  <span className="flex-1">
                    <span className="block text-body text-gray-900">{s.name}</span>
                    <span className="text-small text-gray-500">{MATCHED(s.matchedOn)}</span>
                  </span>
                  <span className="text-small text-gray-700 tabular">{formatWon(s.monthlyFee)}/month</span>
                </label>
              </li>
            ))}
          </ul>
          {siblings.length === 0 ? (
            <p className="mt-1.5 text-small text-gray-500">No other student has the same email or phone. Add more children from the family page.</p>
          ) : null}
          <p className="mt-1.5 text-small text-gray-700">
            Monthly total: <span className="font-medium text-gray-900 tabular">{formatWon(total)}</span>
          </p>
        </fieldset>
        {tooMany ? <Problem text={`A family can have at most ${limit} students (Settings → Billing).`} /> : null}
        <Problem text={error} />
      </div>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Family page
// ---------------------------------------------------------------------------
export function EditFamilyButton({ familyId, initial }: { familyId: string; initial: FamilyDetailsInput }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [details, setDetails] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string>();
  const close = () => {
    setOpen(false);
    setDetails(initial);
    setErrors({});
    setError(undefined);
  };
  const submit = () =>
    startTransition(async () => {
      const result = await updateFamily(familyId, details);
      if (!result.ok) {
        setErrors(result.fieldErrors ?? {});
        setError(result.fieldErrors && Object.keys(result.fieldErrors).length ? undefined : result.error);
        return;
      }
      toast.success(result.message ?? "Saved.");
      setOpen(false);
    });
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Edit details
      </Button>
      {open ? (
        <Dialog
          open
          onClose={close}
          busy={pending}
          size="md"
          title="Edit family details"
          footer={
            <>
              <Button variant="secondary" onClick={close} disabled={pending}>
                Cancel
              </Button>
              <Button pending={pending} onClick={submit}>
                Save
              </Button>
            </>
          }
        >
          <div className="flex flex-col gap-4">
            <FamilyFields id={id} value={details} errors={errors} onChange={setDetails} />
            <Problem text={error} />
          </div>
        </Dialog>
      ) : null}
    </>
  );
}

export function AddChildButton({
  family,
  candidates,
  limit,
}: {
  family: FamilyOption;
  /** Students with no family; suggested ones (same email or phone) first. */
  candidates: StudentOption[];
  limit: number;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [choice, setChoice] = useState("");
  const [error, setError] = useState<string>();
  const full = family.children >= limit;
  const student = candidates.find((c) => c.id === choice);
  const suggested = candidates.filter((c) => c.matchedOn);
  const rest = candidates.filter((c) => !c.matchedOn);
  const close = () => {
    setOpen(false);
    setChoice("");
    setError(undefined);
  };
  const submit = () => {
    if (!student) {
      setError("Choose a student.");
      return;
    }
    startTransition(async () => {
      const result = await addToFamily(family.id, student.id);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success(result.message ?? "Added.");
      close();
    });
  };
  const option = (c: StudentOption) => (
    <option key={c.id} value={c.id}>
      {c.name} #{c.studentNo}
      {c.matchedOn ? ` (same ${c.matchedOn})` : ""}
    </option>
  );
  return (
    <>
      <Button
        icon={<UserPlus aria-hidden="true" className="size-4" />}
        onClick={() => setOpen(true)}
        disabled={full || candidates.length === 0}
        title={full ? `The family has ${limit} students, the limit.` : candidates.length === 0 ? "Every student is already in a family." : undefined}
      >
        Add student
      </Button>
      {open ? (
        <Dialog
          open
          onClose={close}
          busy={pending}
          size="md"
          title={`Add a student to ${family.name}`}
          footer={
            <>
              <Button variant="secondary" onClick={close} disabled={pending}>
                Cancel
              </Button>
              <Button pending={pending} onClick={submit} disabled={!student}>
                Add to family
              </Button>
            </>
          }
        >
          <div className="flex flex-col gap-4">
            <Field id={`${id}-student`} label="Student" required hint="Students already in a family are not listed.">
              <Select id={`${id}-student`} value={choice} onChange={(e) => setChoice(e.target.value)} {...describedBy(`${id}-student`, undefined, true)}>
                <option value="">Choose a student</option>
                {suggested.length ? <optgroup label="Suggested (same email or phone)">{suggested.map(option)}</optgroup> : null}
                {rest.length ? <optgroup label="Other students">{rest.map(option)}</optgroup> : null}
              </Select>
            </Field>
            {student ? <TotalsSummary current={family.monthlyFee} added={student.monthlyFee} members={family.children} /> : null}
            <Problem text={error} />
          </div>
        </Dialog>
      ) : null}
    </>
  );
}

export function RemoveFromFamilyButton({
  studentId,
  studentName,
  familyId,
  familyName,
  children,
}: {
  studentId: string;
  studentName: string;
  familyId: string;
  familyName: string;
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant="ghost" icon={<UserMinus aria-hidden="true" className="size-4" />} onClick={() => setOpen(true)}>
        {children ?? "Remove"}
      </Button>
      {open ? (
        <ReasonDialog
          title={`Remove ${studentName} from ${familyName}?`}
          body="Their bills and any family payments already recorded stay as they are. Future family payments will not include them."
          confirmLabel="Remove from family"
          optional
          reasonHint="Optional. Saved in the audit log."
          onConfirm={(reason) => removeFromFamily(studentId, familyId, reason)}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

export function DeleteFamilyButton({ familyId, name }: { familyId: string; name: string }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const toast = useToast();
  const router = useRouter();
  return (
    <>
      <Button variant="danger" icon={<Trash2 aria-hidden="true" className="size-4" />} onClick={() => setOpen(true)}>
        Delete family
      </Button>
      <ConfirmDialog
        open={open}
        onClose={() => {
          setOpen(false);
          setError(undefined);
        }}
        title={`Delete ${name}?`}
        body="The family has no students and no payments. This cannot be undone."
        confirmLabel="Delete family"
        destructive
        pending={pending}
        error={error}
        onConfirm={() =>
          startTransition(async () => {
            const result = await deleteFamily(familyId);
            if (!result.ok) {
              setError(result.error);
              return;
            }
            toast.success(result.message ?? "Deleted.");
            router.push("/billing/families");
          })
        }
      />
    </>
  );
}
