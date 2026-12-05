"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { type ActionResult, dbErrorMessage, fail, ok, zodFieldErrors } from "@/lib/action-result";
import { findCurrentAdmin } from "@/lib/auth";
import { formatYearMonth, MONTH_RE, parseWon } from "@/lib/billing";
import { sendEmail } from "@/lib/email/send";
import { receiptEmail } from "@/lib/email/templates";
import { formatDate, formatMonthLong } from "@/lib/format";
import { loadReceipt } from "@/lib/receipts";
import { createClient } from "@/lib/supabase/server";

// Every amount and every rule is checked again in the database functions
// (role, balance, method list, dates); these checks give field-level messages.

async function gate(superOnly = false, what = "do this") {
  const admin = await findCurrentAdmin();
  if (!admin) return { ok: false as const, result: fail("Your session has ended. Sign in again.") };
  if (superOnly && !admin.isSuperAdmin) return { ok: false as const, result: fail(`Only a Super Admin can ${what}.`) };
  return { ok: true as const, admin };
}

const uuid = z.uuid();
const isoDate = z.iso.date("Choose a valid date.");
const reasonRequired = z
  .string()
  .trim()
  .min(3, "Give a reason (at least 3 characters).")
  .max(500, "Use 500 characters or fewer.");
const optionalText = (max: number) => z.string().trim().max(max, `Use ${max} characters or fewer.`);
const amount = z
  .string()
  .transform((v, ctx) => {
    const n = parseWon(v);
    if (n === null || n <= 0) {
      ctx.addIssue({ code: "custom", message: "Enter an amount in whole won, above ₩0." });
      return z.NEVER;
    }
    return n;
  });

function refresh(studentId?: string | null) {
  revalidatePath("/billing", "layout");
  revalidatePath("/scholarships", "layout");
  revalidatePath("/students", "layout");
  if (studentId) revalidatePath(`/students/${studentId}`, "layout");
}

function fieldError(error: z.ZodError) {
  const fields = zodFieldErrors(error);
  return fail("Check the highlighted fields.", fields);
}

// ---------------------------------------------------------------------------
// Payments (spec 8.3)
// ---------------------------------------------------------------------------
const paymentSchema = z.object({
  /** One of the two: a student's payment, or a family payment split over the children. */
  student_id: z.union([uuid, z.literal("")]),
  family_id: z.union([uuid, z.literal("")]).default(""),
  bill_ids: z.array(uuid).min(1, "Choose at least one month.").max(36),
  amount,
  paid_on: isoDate,
  method: z.string().trim().min(1, "Choose how the money was paid.").max(60),
  reference: optionalText(200),
  received_by: z.union([uuid, z.literal("")]),
  note: optionalText(1000),
  email_receipt: z.boolean(),
});

export type PaymentInput = z.input<typeof paymentSchema>;
export type RecordedPayment = { paymentId: string; receiptNo: string; emailed: boolean };

export async function recordPayment(input: PaymentInput): Promise<ActionResult<RecordedPayment>> {
  const g = await gate();
  if (!g.ok) return g.result;
  const parsed = paymentSchema.safeParse(input);
  if (!parsed.success) return fieldError(parsed.error);
  const v = parsed.data;
  if (Boolean(v.student_id) === Boolean(v.family_id)) return fail("Choose a student or a family.");

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("record_payment", {
    p_student_id: (v.student_id || null) as string,
    p_family_id: (v.family_id || null) as string,
    p_bill_ids: v.bill_ids,
    p_amount: v.amount,
    p_paid_on: v.paid_on,
    p_method: v.method,
    p_reference: v.reference || (null as unknown as string),
    p_received_by: (v.received_by || null) as string,
    p_note: v.note || (null as unknown as string),
  });
  if (error || !data) {
    const message = dbErrorMessage(error);
    if (/amount|balance/i.test(message)) return fail(message, { amount: message });
    if (/method/i.test(message)) return fail(message, { method: message });
    if (/date/i.test(message)) return fail(message, { paid_on: message });
    return fail(message);
  }

  let emailed = false;
  if (v.email_receipt) emailed = (await sendReceipt(data.id)).ok;
  refresh(v.student_id);
  return ok(
    { paymentId: data.id, receiptNo: data.receipt_no, emailed },
    `Payment recorded. Receipt ${data.receipt_no}${v.email_receipt ? (emailed ? " was emailed." : " could not be emailed.") : "."}`,
  );
}

const editSchema = z.object({
  paid_on: isoDate,
  method: z.string().trim().min(1, "Choose how the money was paid.").max(60),
  reference: optionalText(200),
  received_by: z.union([uuid, z.literal("")]),
  note: optionalText(1000),
  reason: reasonRequired,
});

export async function editPayment(paymentId: string, input: z.input<typeof editSchema>): Promise<ActionResult> {
  const g = await gate(true, "edit a payment");
  if (!g.ok) return g.result;
  if (!uuid.safeParse(paymentId).success) return fail("Invalid request.");
  const parsed = editSchema.safeParse(input);
  if (!parsed.success) return fieldError(parsed.error);
  const v = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("edit_payment", {
    p_id: paymentId,
    p_paid_on: v.paid_on,
    p_method: v.method,
    p_reference: v.reference || (null as unknown as string),
    p_received_by: (v.received_by || null) as string,
    p_note: v.note || (null as unknown as string),
    p_reason: v.reason,
  });
  if (error) return fail(dbErrorMessage(error));
  refresh(data?.student_id);
  return ok(undefined, "Payment updated.");
}

export async function voidPayment(paymentId: string, why: string): Promise<ActionResult> {
  const g = await gate(true, "void a payment");
  if (!g.ok) return g.result;
  if (!uuid.safeParse(paymentId).success) return fail("Invalid request.");
  const parsed = reasonRequired.safeParse(why);
  if (!parsed.success) return fail(parsed.error.issues[0].message, { reason: parsed.error.issues[0].message });
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("void_payment", { p_id: paymentId, p_reason: parsed.data });
  if (error) return fail(dbErrorMessage(error));
  refresh(data?.student_id);
  return ok(undefined, `Payment ${data?.receipt_no ?? ""} voided. The months it paid are owed again.`);
}

const refundSchema = z.object({
  bill_id: uuid,
  amount,
  paid_on: isoDate,
  method: z.string().trim().min(1, "Choose how the money was returned.").max(60),
  reason: reasonRequired,
});

export async function recordRefund(input: z.input<typeof refundSchema>): Promise<ActionResult> {
  const g = await gate(true, "record a refund");
  if (!g.ok) return g.result;
  const parsed = refundSchema.safeParse(input);
  if (!parsed.success) return fieldError(parsed.error);
  const v = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("record_refund", {
    p_bill_id: v.bill_id,
    p_amount: v.amount,
    p_paid_on: v.paid_on,
    p_method: v.method,
    p_reason: v.reason,
  });
  if (error) {
    const message = dbErrorMessage(error);
    return /refund|amount/i.test(message) ? fail(message, { amount: message }) : fail(message);
  }
  refresh(data?.student_id);
  return ok(undefined, `Refund recorded (${data?.receipt_no ?? ""}).`);
}

// ---------------------------------------------------------------------------
// Receipts (spec 8.8)
// ---------------------------------------------------------------------------
async function sendReceipt(paymentId: string): Promise<ActionResult> {
  const supabase = await createClient();
  const receipt = await loadReceipt(supabase, paymentId);
  if (!receipt) return fail("Payment not found.");
  if (receipt.voidedAt) return fail("A voided payment has no receipt to send.");
  if (!receipt.email) return fail("This student has no email address.");

  const org = receipt.organization;
  const mail = receiptEmail(
    {
      receiptNo: receipt.receiptNo,
      kind: receipt.kind,
      payerName: receipt.payerName,
      paidOn: formatDate(`${receipt.paidOn}T12:00:00+09:00`),
      method: receipt.method,
      reference: receipt.reference,
      amount: receipt.amount,
      months: receipt.months.map((m) => ({
        label: `${formatMonthLong(m.month)}${receipt.months.some((x) => x.studentName !== m.studentName) ? ` · ${m.studentName}` : ""}`,
        allocated: m.allocated,
        balance: m.balance,
      })),
      outstanding: receipt.outstanding,
      receivedBy: receipt.receivedBy,
      footerNote: org.receipt_footer,
    },
    { name: org.name || "Darul-Arqam", phone: org.phone, email: org.email, website: org.website },
  );
  const { sent } = await sendEmail({ to: [receipt.email], ...mail, replyTo: org.email || undefined });
  if (!sent) return fail("The email could not be sent. Check the email settings, or print the receipt instead.");

  const { error } = await supabase.rpc("mark_receipt_emailed", { p_payment_id: paymentId });
  if (error) return fail(dbErrorMessage(error));
  return ok(undefined, receipt.emailCount > 0 ? "Receipt sent again." : "Receipt emailed.");
}

export async function emailReceipt(paymentId: string): Promise<ActionResult> {
  const g = await gate();
  if (!g.ok) return g.result;
  if (!uuid.safeParse(paymentId).success) return fail("Invalid request.");
  const result = await sendReceipt(paymentId);
  if (result.ok) refresh();
  return result;
}

// ---------------------------------------------------------------------------
// Waivers, stops, scholarships (spec 8.4, 8.5)
// ---------------------------------------------------------------------------
export async function waiveBill(billId: string, why: string): Promise<ActionResult> {
  const g = await gate(true, "waive a month");
  if (!g.ok) return g.result;
  if (!uuid.safeParse(billId).success) return fail("Invalid request.");
  const parsed = reasonRequired.safeParse(why);
  if (!parsed.success) return fail(parsed.error.issues[0].message, { reason: parsed.error.issues[0].message });
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("waive_bill", { p_bill_id: billId, p_reason: parsed.data });
  if (error) return fail(dbErrorMessage(error));
  refresh(data?.student_id);
  return ok(undefined, `${data ? formatMonthLong(data.bill_month) : "The month"} is waived.`);
}

export async function stopBilling(studentId: string, lastMonth: string, why: string): Promise<ActionResult> {
  const g = await gate();
  if (!g.ok) return g.result;
  if (!uuid.safeParse(studentId).success) return fail("Invalid request.");
  if (!MONTH_RE.test(lastMonth)) return fail("Choose the last month to bill.", { month: "Choose the last month to bill." });
  const parsed = reasonRequired.safeParse(why);
  if (!parsed.success) return fail(parsed.error.issues[0].message, { reason: parsed.error.issues[0].message });
  const supabase = await createClient();
  const { error } = await supabase.rpc("stop_billing", { p_student_id: studentId, p_last_month: lastMonth, p_reason: parsed.data });
  if (error) return fail(dbErrorMessage(error));
  refresh(studentId);
  return ok(undefined, `Billing stops after ${formatMonthLong(lastMonth)}.`);
}

export async function resumeBilling(studentId: string, why: string): Promise<ActionResult> {
  const g = await gate();
  if (!g.ok) return g.result;
  if (!uuid.safeParse(studentId).success) return fail("Invalid request.");
  const parsed = optionalText(500).safeParse(why);
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const supabase = await createClient();
  const { error } = await supabase.rpc("resume_billing", {
    p_student_id: studentId,
    p_reason: parsed.data || (null as unknown as string),
  });
  if (error) return fail(dbErrorMessage(error));
  refresh(studentId);
  return ok(undefined, "The billing stop is cancelled.");
}

export async function endScholarship(studentId: string, enrollmentId: string, why: string): Promise<ActionResult> {
  const g = await gate();
  if (!g.ok) return g.result;
  if (!uuid.safeParse(studentId).success || !uuid.safeParse(enrollmentId).success) return fail("Invalid request.");
  const parsed = reasonRequired.safeParse(why);
  if (!parsed.success) return fail(parsed.error.issues[0].message, { reason: parsed.error.issues[0].message });
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("end_scholarship", { p_enrollment_id: enrollmentId, p_reason: parsed.data });
  if (error) return fail(dbErrorMessage(error));
  refresh(studentId);
  return ok(
    undefined,
    `The scholarship ends after ${data?.discount_ends_after ? formatMonthLong(data.discount_ends_after) : "this month"}.`,
  );
}

// ---------------------------------------------------------------------------
// Monthly bills (spec 8.2)
// ---------------------------------------------------------------------------
export type BillRun = { ran: boolean; created: number; updated: number; month: string };

export async function createBillsNow(): Promise<ActionResult<BillRun>> {
  const g = await gate();
  if (!g.ok) return g.result;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("generate_monthly_bills", { p_force: true });
  if (error || !data) return fail(dbErrorMessage(error));
  const r = data as { ran: boolean; bills_created?: number; bills_updated?: number; month: string };
  refresh();
  const created = r.bills_created ?? 0;
  const updated = r.bills_updated ?? 0;
  const month = formatYearMonth(String(r.month).slice(0, 7));
  return ok(
    { ran: r.ran, created, updated, month: r.month },
    created + updated === 0
      ? `Every student is already billed for ${month}.`
      : `${created} bill${created === 1 ? "" : "s"} created${updated ? `, ${updated} updated` : ""} for ${month}.`,
  );
}

// ---------------------------------------------------------------------------
// Settings → Billing (spec 13)
// ---------------------------------------------------------------------------
const listOf = (max: number, itemMax: number, label: string) =>
  z
    .array(z.string().trim().min(1, `Remove the empty ${label}.`).max(itemMax, `Use ${itemMax} characters or fewer.`))
    .max(max, `Use ${max} ${label}s or fewer.`)
    .refine((items) => new Set(items.map((i) => i.toLowerCase())).size === items.length, `Each ${label} must be different.`);

const settingsSchema = z.object({
  bill_day: z.coerce.number().int("Choose a day from 1 to 28.").min(1, "Choose a day from 1 to 28.").max(28, "Choose a day from 1 to 28."),
  unpaid_reminder_days: z.coerce.number().int("Enter whole days.").min(1, "Enter 1 to 60 days.").max(60, "Enter 1 to 60 days."),
  receipt_prefix: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{1,6}$/, "Use 1 to 6 letters or digits."),
  family_size_limit: z.coerce.number().int("Enter a whole number.").min(2, "Enter 2 to 12.").max(12, "Enter 2 to 12."),
  payment_methods: listOf(10, 40, "payment method").refine((m) => m.length > 0, "Keep at least one payment method."),
  free_conditions: listOf(20, 80, "condition"),
});

export type BillingSettingsInput = z.input<typeof settingsSchema>;

export async function saveBillingSettings(input: BillingSettingsInput): Promise<ActionResult> {
  const g = await gate(true, "change billing settings");
  if (!g.ok) return g.result;
  const parsed = settingsSchema.safeParse(input);
  if (!parsed.success) return fieldError(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_billing_settings", { p: parsed.data });
  if (error) return fail(dbErrorMessage(error));
  revalidatePath("/settings", "layout");
  refresh();
  return ok(undefined, "Billing settings saved.");
}
