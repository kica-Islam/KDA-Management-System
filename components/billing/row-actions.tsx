"use client";

import { Ban, Ellipsis, Mail, Pencil, Printer, Undo2, BadgeMinus } from "lucide-react";
import Link from "next/link";
import { useId, useState, useTransition } from "react";
import { editPayment, emailReceipt, recordRefund, voidPayment, waiveBill } from "@/app/(admin)/billing/actions";
import { ReasonDialog } from "@/components/billing/reason-dialog";
import { buttonClass } from "@/components/ui/button";
import { describedBy, Field, Input, Select, Textarea } from "@/components/ui/field";
import { closeMenu, Menu, menuItemClass } from "@/components/ui/menu";
import { useToast } from "@/components/ui/toast";
import { formatMonthLong, formatWon } from "@/lib/format";
import type { AdminOption } from "./record-payment";

// ---------------------------------------------------------------------------
// One monthly bill: waive (spec 8.4) and refund (spec 8.7), Super Admin only
// ---------------------------------------------------------------------------
export function BillMenu({
  bill,
  methods,
  today,
}: {
  bill: { id: string; month: string; balance: number; paid: number; waived: boolean };
  methods: string[];
  today: string;
}) {
  const [open, setOpen] = useState<"waive" | "refund" | null>(null);
  const canWaive = !bill.waived && bill.balance > 0;
  const canRefund = bill.paid > 0;
  if (!canWaive && !canRefund) return null;
  const month = formatMonthLong(bill.month);

  return (
    <>
      <Menu
        width={220}
        triggerLabel={`More actions for ${month}`}
        triggerClassName={buttonClass("ghost", "icon")}
        trigger={<Ellipsis aria-hidden="true" className="size-4" />}
      >
        {canWaive ? (
          <button
            type="button"
            role="menuitem"
            className={menuItemClass}
            onClick={(e) => {
              closeMenu(e);
              setOpen("waive");
            }}
          >
            <BadgeMinus aria-hidden="true" className="size-4 text-gray-500" />
            Waive this month
          </button>
        ) : null}
        {canRefund ? (
          <button
            type="button"
            role="menuitem"
            className={menuItemClass}
            onClick={(e) => {
              closeMenu(e);
              setOpen("refund");
            }}
          >
            <Undo2 aria-hidden="true" className="size-4 text-gray-500" />
            Record a refund
          </button>
        ) : null}
      </Menu>
      {open === "waive" ? (
        <ReasonDialog
          title={`Waive ${month}?`}
          body={
            <>
              The {formatWon(bill.balance)} still owed for {month} is no longer owed. The bill and any payment stay on
              record.
            </>
          }
          confirmLabel="Waive month"
          destructive
          onConfirm={(reason) => waiveBill(bill.id, reason)}
          onClose={() => setOpen(null)}
        />
      ) : null}
      {open === "refund" ? (
        <RefundDialog bill={bill} methods={methods} today={today} onClose={() => setOpen(null)} />
      ) : null}
    </>
  );
}

function RefundDialog({
  bill,
  methods,
  today,
  onClose,
}: {
  bill: { id: string; month: string; paid: number };
  methods: string[];
  today: string;
  onClose: () => void;
}) {
  const id = useId();
  const [amount, setAmount] = useState(bill.paid.toLocaleString("en-US"));
  const [paidOn, setPaidOn] = useState(today);
  const [method, setMethod] = useState(methods[0] ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});

  return (
    <ReasonDialog
      title={`Refund for ${formatMonthLong(bill.month)}`}
      body={<>A refund is recorded as a negative payment against this month. {formatWon(bill.paid)} was paid.</>}
      confirmLabel="Record refund"
      destructive
      onConfirm={async (reason) => {
        const result = await recordRefund({ bill_id: bill.id, amount, paid_on: paidOn, method, reason });
        setErrors(result.ok ? {} : (result.fieldErrors ?? {}));
        return result;
      }}
      onClose={onClose}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id={`${id}-amount`} label="Amount (₩)" required error={errors.amount}>
          <Input
            id={`${id}-amount`}
            inputMode="numeric"
            value={amount}
            maxLength={13}
            className="tabular"
            invalid={Boolean(errors.amount)}
            onChange={(e) => setAmount(e.target.value)}
            {...describedBy(`${id}-amount`, errors.amount)}
          />
        </Field>
        <Field id={`${id}-date`} label="Date" required error={errors.paid_on}>
          <Input id={`${id}-date`} type="date" value={paidOn} max={today} onChange={(e) => setPaidOn(e.target.value)} />
        </Field>
      </div>
      <Field id={`${id}-method`} label="Method" required error={errors.method}>
        <Select id={`${id}-method`} value={method} onChange={(e) => setMethod(e.target.value)}>
          {methods.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </Select>
      </Field>
    </ReasonDialog>
  );
}

// ---------------------------------------------------------------------------
// One payment: receipt, email, edit and void (spec 8.3, 8.8)
// ---------------------------------------------------------------------------
export type PaymentRow = {
  id: string;
  receiptNo: string;
  kind: "payment" | "refund";
  amount: number;
  paidOn: string;
  method: string;
  reference: string | null;
  note: string | null;
  receivedById: string | null;
  voided: boolean;
  emailCount: number;
};

export function PaymentMenu({
  payment,
  isSuperAdmin,
  methods,
  admins,
  today,
  hasEmail,
}: {
  payment: PaymentRow;
  isSuperAdmin: boolean;
  methods: string[];
  admins: AdminOption[];
  today: string;
  hasEmail: boolean;
}) {
  const [open, setOpen] = useState<"edit" | "void" | null>(null);
  const [pending, startTransition] = useTransition();
  const toast = useToast();
  const p = payment;

  const email = () =>
    startTransition(async () => {
      const result = await emailReceipt(p.id);
      if (result.ok) toast.success(result.message ?? "Receipt emailed.");
      else toast.error(result.error);
    });

  return (
    <div className="flex items-center justify-end gap-1">
      <Link
        href={`/billing/receipts/${p.id}`}
        className={buttonClass("ghost", "sm")}
        aria-label={`Receipt ${p.receiptNo}`}
      >
        <Printer aria-hidden="true" className="size-4" />
        <span className="hidden lg:inline">Receipt</span>
      </Link>
      {!p.voided ? (
        <Menu
          width={220}
          triggerLabel={`More actions for ${p.receiptNo}`}
          triggerClassName={buttonClass("ghost", "icon")}
          trigger={<Ellipsis aria-hidden="true" className="size-4" />}
        >
          {p.kind === "payment" ? (
            <button
              type="button"
              role="menuitem"
              className={menuItemClass}
              disabled={!hasEmail || pending}
              onClick={(e) => {
                closeMenu(e);
                email();
              }}
            >
              <Mail aria-hidden="true" className="size-4 text-gray-500" />
              {!hasEmail ? "No email on file" : p.emailCount > 0 ? "Email receipt again" : "Email receipt"}
            </button>
          ) : null}
          {isSuperAdmin ? (
            <>
              <button
                type="button"
                role="menuitem"
                className={menuItemClass}
                onClick={(e) => {
                  closeMenu(e);
                  setOpen("edit");
                }}
              >
                <Pencil aria-hidden="true" className="size-4 text-gray-500" />
                Edit details
              </button>
              <button
                type="button"
                role="menuitem"
                className={`${menuItemClass} text-danger-text`}
                onClick={(e) => {
                  closeMenu(e);
                  setOpen("void");
                }}
              >
                <Ban aria-hidden="true" className="size-4" />
                Void {p.kind === "refund" ? "refund" : "payment"}
              </button>
            </>
          ) : null}
        </Menu>
      ) : null}
      {open === "void" ? (
        <ReasonDialog
          title={`Void ${p.receiptNo}?`}
          body={
            p.kind === "refund"
              ? `The refund of ${formatWon(Math.abs(p.amount))} is cancelled. It stays on record as voided.`
              : `The ${formatWon(p.amount)} is no longer counted, so the months it paid are owed again. It stays on record as voided.`
          }
          confirmLabel="Void"
          destructive
          onConfirm={(reason) => voidPayment(p.id, reason)}
          onClose={() => setOpen(null)}
        />
      ) : null}
      {open === "edit" ? (
        <EditPaymentDialog payment={p} methods={methods} admins={admins} today={today} onClose={() => setOpen(null)} />
      ) : null}
    </div>
  );
}

function EditPaymentDialog({
  payment,
  methods,
  admins,
  today,
  onClose,
}: {
  payment: PaymentRow;
  methods: string[];
  admins: AdminOption[];
  today: string;
  onClose: () => void;
}) {
  const id = useId();
  const [paidOn, setPaidOn] = useState(payment.paidOn);
  const [method, setMethod] = useState(payment.method);
  const [reference, setReference] = useState(payment.reference ?? "");
  const [receivedBy, setReceivedBy] = useState(payment.receivedById ?? "");
  const [note, setNote] = useState(payment.note ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  // A method removed from Settings since stays selectable for this payment.
  const methodOptions = methods.includes(payment.method) ? methods : [payment.method, ...methods];

  return (
    <ReasonDialog
      title={`Edit ${payment.receiptNo}`}
      body="Correct the details. To change the amount, void the payment and record it again."
      confirmLabel="Save changes"
      onConfirm={async (reason) => {
        const result = await editPayment(payment.id, {
          paid_on: paidOn,
          method,
          reference,
          // Unchanged → empty: the database keeps the original (who may since have been deactivated).
          received_by: receivedBy === payment.receivedById ? "" : receivedBy,
          note,
          reason,
        });
        setErrors(result.ok ? {} : (result.fieldErrors ?? {}));
        return result;
      }}
      onClose={onClose}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id={`${id}-date`} label="Payment date" required error={errors.paid_on}>
          <Input id={`${id}-date`} type="date" value={paidOn} max={today} onChange={(e) => setPaidOn(e.target.value)} />
        </Field>
        <Field id={`${id}-method`} label="Method" required error={errors.method}>
          <Select id={`${id}-method`} value={method} onChange={(e) => setMethod(e.target.value)}>
            {methodOptions.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </Select>
        </Field>
        <Field id={`${id}-ref`} label="Reference" error={errors.reference}>
          <Input id={`${id}-ref`} value={reference} maxLength={200} onChange={(e) => setReference(e.target.value)} />
        </Field>
        <Field id={`${id}-by`} label="Received by" error={errors.received_by}>
          <Select id={`${id}-by`} value={receivedBy} onChange={(e) => setReceivedBy(e.target.value)}>
            {receivedBy && !admins.some((a) => a.id === receivedBy) ? <option value={receivedBy}>Former admin</option> : null}
            {admins.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field id={`${id}-note`} label="Note" error={errors.note}>
        <Textarea id={`${id}-note`} value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} />
      </Field>
    </ReasonDialog>
  );
}
