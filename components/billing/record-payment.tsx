"use client";

import { CircleCheck, HandCoins, Printer } from "lucide-react";
import { useId, useMemo, useState, useTransition } from "react";
import { recordPayment, type RecordedPayment } from "@/app/(admin)/billing/actions";
import { Button, ButtonLink } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { describedBy, Field, Input, Select, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { formatMonthShort, parseWon } from "@/lib/billing";
import { formatWon } from "@/lib/format";

/** `who`: the child's name, for a family payment. */
export type OpenBill = { id: string; month: string; balance: number; charges: number; paid: number; who?: string };
export type AdminOption = { id: string; name: string };

type Props = {
  studentId: string;
  /** The payer shown in the dialog: the student or the family. */
  studentName: string;
  /** A family payment: split over the children's months, oldest first. */
  familyId?: string;
  /** Months with a balance, oldest first. */
  bills: OpenBill[];
  methods: string[];
  admins: AdminOption[];
  currentAdminId: string;
  today: string;
  hasEmail: boolean;
  /** Pre-select one month (a row's "Record payment"). */
  billId?: string;
  /** Open at once (e.g. arriving from the Student Billing list). */
  autoOpen?: boolean;
  label?: string;
  size?: "md" | "sm";
  variant?: "primary" | "secondary";
};

export function RecordPaymentButton(props: Props) {
  const [open, setOpen] = useState(Boolean(props.autoOpen) && props.bills.length > 0);
  const none = props.bills.length === 0;
  return (
    <>
      <Button
        size={props.size}
        variant={props.variant ?? "primary"}
        icon={<HandCoins aria-hidden="true" className="size-4" />}
        onClick={() => setOpen(true)}
        disabled={none}
        title={none ? "Nothing is owed." : undefined}
      >
        {props.label ?? "Record payment"}
      </Button>
      {open ? <RecordPaymentDialog {...props} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function RecordPaymentDialog({
  studentId,
  familyId,
  studentName,
  bills,
  methods,
  admins,
  currentAdminId,
  today,
  hasEmail,
  billId,
  onClose,
}: Props & { onClose: () => void }) {
  const id = useId();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [selected, setSelected] = useState<string[]>(() => (billId ? [billId] : bills.map((b) => b.id)));
  const total = useMemo(
    () => bills.filter((b) => selected.includes(b.id)).reduce((sum, b) => sum + b.balance, 0),
    [bills, selected],
  );
  // The amount follows the chosen months until the admin types their own.
  const [typedAmount, setTypedAmount] = useState<string | null>(null);
  const amount = typedAmount ?? total.toLocaleString("en-US");
  const [paidOn, setPaidOn] = useState(today);
  const [method, setMethod] = useState("");
  const [reference, setReference] = useState("");
  const [receivedBy, setReceivedBy] = useState(currentAdminId);
  const [note, setNote] = useState("");
  const [emailIt, setEmailIt] = useState(hasEmail);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string>();
  const [done, setDone] = useState<RecordedPayment | null>(null);

  const typed = parseWon(amount);
  const partial = typed !== null && typed > 0 && typed < total;

  const toggle = (billIdToToggle: string) =>
    setSelected((s) => (s.includes(billIdToToggle) ? s.filter((x) => x !== billIdToToggle) : [...s, billIdToToggle]));

  const submit = () => {
    const local: Record<string, string> = {};
    if (selected.length === 0) local.bill_ids = "Choose at least one month.";
    if (typed === null || typed <= 0) local.amount = "Enter an amount in whole won, above ₩0.";
    else if (typed > total) local.amount = `The amount is more than the balance of the chosen months (${formatWon(total)}).`;
    if (!method) local.method = "Choose how the money was paid.";
    if (!paidOn) local.paid_on = "Choose the payment date.";
    setErrors(local);
    if (Object.keys(local).length) return;
    startTransition(async () => {
      const result = await recordPayment({
        student_id: familyId ? "" : studentId,
        family_id: familyId ?? "",
        bill_ids: selected,
        amount,
        paid_on: paidOn,
        method,
        reference,
        received_by: receivedBy,
        note,
        email_receipt: emailIt,
      });
      if (!result.ok) {
        setErrors(result.fieldErrors ?? {});
        setError(result.fieldErrors && Object.keys(result.fieldErrors).length ? undefined : result.error);
        return;
      }
      toast.success(result.message ?? "Payment recorded.");
      setDone(result.data);
    });
  };

  if (done) {
    return (
      <Dialog
        open
        onClose={onClose}
        title="Payment recorded"
        footer={
          <>
            <ButtonLink href={`/billing/receipts/${done.paymentId}`} variant="secondary">
              <Printer aria-hidden="true" className="size-4" />
              Open receipt
            </ButtonLink>
            <Button onClick={onClose}>Done</Button>
          </>
        }
      >
        <div className="flex items-start gap-3 text-body text-gray-700">
          <CircleCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-success-text" />
          <p>
            Receipt <span className="font-medium text-gray-900 tabular">{done.receiptNo}</span> for {studentName}.{" "}
            {emailIt ? (done.emailed ? "It was emailed to the family." : "It could not be emailed; print it or try again from the receipt.") : null}
          </p>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog
      open
      onClose={onClose}
      busy={pending}
      size="md"
      title="Record payment"
      description={`${studentName}. Amounts are checked again on the server.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button pending={pending} onClick={submit}>
            Save payment
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <fieldset aria-describedby={errors.bill_ids ? `${id}-months-error` : undefined}>
          <legend className="mb-1.5 text-body font-medium text-gray-700">
            Months <span className="text-danger-text" aria-hidden="true">*</span>
          </legend>
          <ul className="divide-y divide-gray-200 rounded-sm border border-gray-200">
            {bills.map((b) => (
              <li key={b.id}>
                <label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 hover:bg-gray-50 md:min-h-10">
                  <input
                    type="checkbox"
                    checked={selected.includes(b.id)}
                    onChange={() => toggle(b.id)}
                    className="size-4 accent-primary-600"
                  />
                  <span className="flex-1 text-body text-gray-900">
                    {b.who ? <span className="font-medium">{b.who} · </span> : null}
                    {formatMonthShort(b.month)}
                  </span>
                  <span className="text-small text-gray-500 tabular">
                    {b.paid > 0 ? `${formatWon(b.paid)} of ${formatWon(b.charges)} paid · ` : ""}
                  </span>
                  <span className="font-medium text-gray-900 tabular">{formatWon(b.balance)}</span>
                </label>
              </li>
            ))}
          </ul>
          <p id={`${id}-months-error`} aria-live="polite" className={errors.bill_ids ? "mt-1.5 text-small text-danger-text" : "sr-only"}>
            {errors.bill_ids ?? ""}
          </p>
          {bills.length > 1 ? (
            <p className="mt-1.5 text-small text-gray-500">The payment is split over the chosen months, oldest first.</p>
          ) : null}
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            id={`${id}-amount`}
            label="Amount (₩)"
            required
            error={errors.amount}
            hint={partial ? `Partial payment: ${formatWon(total - (typed ?? 0))} stays owed.` : `Balance of the chosen months: ${formatWon(total)}.`}
          >
            <Input
              id={`${id}-amount`}
              inputMode="numeric"
              value={amount}
              maxLength={13}
              invalid={Boolean(errors.amount)}
              onChange={(e) => setTypedAmount(e.target.value)}
              className="tabular"
              {...describedBy(`${id}-amount`, errors.amount, true)}
            />
          </Field>
          <Field id={`${id}-date`} label="Payment date" required error={errors.paid_on}>
            <Input
              id={`${id}-date`}
              type="date"
              value={paidOn}
              max={today}
              invalid={Boolean(errors.paid_on)}
              onChange={(e) => setPaidOn(e.target.value)}
              {...describedBy(`${id}-date`, errors.paid_on)}
            />
          </Field>
        </div>

        <fieldset aria-describedby={errors.method ? `${id}-method-error` : undefined}>
          <legend className="mb-1.5 text-body font-medium text-gray-700">
            Method <span className="text-danger-text" aria-hidden="true">*</span>
          </legend>
          <div className="flex flex-wrap gap-2">
            {methods.map((m) => (
              <label
                key={m}
                className={
                  method === m
                    ? "inline-flex h-11 cursor-pointer items-center gap-2 rounded-sm border border-primary-600 bg-primary-50 px-3 text-body font-medium text-primary-700 md:h-9"
                    : "inline-flex h-11 cursor-pointer items-center gap-2 rounded-sm border border-gray-300 bg-white px-3 text-body text-gray-700 hover:bg-gray-50 md:h-9"
                }
              >
                <input
                  type="radio"
                  name={`${id}-method`}
                  value={m}
                  checked={method === m}
                  onChange={() => setMethod(m)}
                  className="size-4 accent-primary-600"
                />
                {m}
              </label>
            ))}
          </div>
          <p id={`${id}-method-error`} aria-live="polite" className={errors.method ? "mt-1.5 text-small text-danger-text" : "sr-only"}>
            {errors.method ?? ""}
          </p>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field id={`${id}-ref`} label="Reference" hint="Bank reference or receipt book number. Optional." error={errors.reference}>
            <Input
              id={`${id}-ref`}
              value={reference}
              maxLength={200}
              onChange={(e) => setReference(e.target.value)}
              {...describedBy(`${id}-ref`, errors.reference, true)}
            />
          </Field>
          <Field id={`${id}-by`} label="Received by" error={errors.received_by}>
            <Select id={`${id}-by`} value={receivedBy} onChange={(e) => setReceivedBy(e.target.value)}>
              {admins.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                  {a.id === currentAdminId ? " (you)" : ""}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <Field id={`${id}-note`} label="Note" hint="Optional." error={errors.note}>
          <Textarea id={`${id}-note`} value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} />
        </Field>

        <label className="flex min-h-11 cursor-pointer items-start gap-2.5 text-body text-gray-900 md:min-h-8">
          <input
            type="checkbox"
            checked={emailIt}
            disabled={!hasEmail}
            onChange={(e) => setEmailIt(e.target.checked)}
            className="mt-1 size-4 accent-primary-600"
          />
          <span>
            Email the receipt to the family
            {!hasEmail ? <span className="block text-small text-gray-500">No email address on file.</span> : null}
          </span>
        </label>

        {error ? (
          <p role="alert" className="rounded-sm bg-danger-bg px-3 py-2 text-small text-danger-text">
            {error}
          </p>
        ) : null}
      </div>
    </Dialog>
  );
}
