import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { toOrganization, type Organization } from "@/lib/settings";

type Client = SupabaseClient<Database>;

export type ReceiptLine = { label: string; standard: number; discount: number; amount: number; waived: boolean };

export type ReceiptMonth = {
  billId: string;
  month: string;
  studentName: string;
  studentNo: number | null;
  lines: ReceiptLine[];
  charges: number;
  /** This payment's share of the month. */
  allocated: number;
  /** What is still owed for the month now. */
  balance: number;
};

export type Receipt = {
  id: string;
  receiptNo: string;
  kind: "payment" | "refund";
  amount: number;
  paidOn: string;
  method: string;
  reference: string | null;
  note: string | null;
  receivedBy: string | null;
  payerName: string;
  studentId: string | null;
  familyId: string | null;
  email: string | null;
  voidedAt: string | null;
  voidReason: string | null;
  emailedAt: string | null;
  emailCount: number;
  createdAt: string;
  months: ReceiptMonth[];
  /** Everything the payer still owes, all months, after this payment. */
  outstanding: number;
  organization: Organization;
};

/** One payment as a receipt (spec 8.8). RLS applies: admins only. */
export async function loadReceipt(supabase: Client, paymentId: string): Promise<Receipt | null> {
  const { data: p } = await supabase.from("payment_list").select("*").eq("id", paymentId).maybeSingle();
  if (!p?.id) return null;

  const [{ data: allocations }, { data: org }] = await Promise.all([
    supabase
      .from("payment_allocations")
      .select("bill_id, amount, monthly_bills(bill_month, student_id, students(first_name, last_name, student_no, email))")
      .eq("payment_id", paymentId),
    supabase.from("settings").select("value").eq("key", "organization").maybeSingle(),
  ]);

  const allocs = (allocations ?? []).map((a) => {
    const bill = a.monthly_bills as unknown as {
      bill_month: string;
      student_id: string;
      students: { first_name: string; last_name: string; student_no: number; email: string } | null;
    } | null;
    return { billId: a.bill_id, amount: a.amount, bill };
  });
  const billIds = allocs.map((a) => a.billId);
  const studentIds = [...new Set(allocs.map((a) => a.bill?.student_id).filter((x): x is string => Boolean(x)))];
  if (p.student_id && !studentIds.includes(p.student_id)) studentIds.push(p.student_id);

  const [{ data: lines }, { data: summaries }, { data: owed }] = await Promise.all([
    billIds.length
      ? supabase
          .from("bill_lines")
          .select("bill_id, kind, label, standard_amount, discount_amount, amount, waived_at, created_at")
          .in("bill_id", billIds)
          .order("created_at")
      : Promise.resolve({ data: [] as never[] }),
    billIds.length
      ? supabase.from("bill_summary").select("id, charges, balance").in("id", billIds)
      : Promise.resolve({ data: [] as never[] }),
    studentIds.length
      ? supabase.from("bill_summary").select("balance").in("student_id", studentIds).gt("balance", 0)
      : Promise.resolve({ data: [] as never[] }),
  ]);

  const kindOrder = { course: 0, admission: 1, transport: 2 } as const;
  const months: ReceiptMonth[] = allocs
    .map((a) => {
      const summary = (summaries ?? []).find((s) => s.id === a.billId);
      return {
        billId: a.billId,
        month: a.bill?.bill_month ?? "",
        studentName: a.bill?.students ? `${a.bill.students.first_name} ${a.bill.students.last_name}` : p.payer_name ?? "",
        studentNo: a.bill?.students?.student_no ?? null,
        lines: (lines ?? [])
          .filter((l) => l.bill_id === a.billId)
          .sort((x, y) => kindOrder[x.kind] - kindOrder[y.kind])
          .map((l) => ({
            label: l.label,
            standard: l.standard_amount,
            discount: l.discount_amount,
            amount: l.amount,
            waived: Boolean(l.waived_at),
          })),
        charges: summary?.charges ?? 0,
        allocated: a.amount,
        balance: summary?.balance ?? 0,
      };
    })
    .sort((x, y) => x.month.localeCompare(y.month) || x.studentName.localeCompare(y.studentName));

  // A family payment goes to the family's own email when one is saved.
  const { data: family } = p.family_id
    ? await supabase.from("families").select("email").eq("id", p.family_id).maybeSingle()
    : { data: null };
  const email = family?.email || (allocs.find((a) => a.bill?.students?.email)?.bill?.students?.email ?? null);

  return {
    id: p.id,
    receiptNo: p.receipt_no ?? "",
    kind: p.kind === "refund" ? "refund" : "payment",
    amount: p.amount ?? 0,
    paidOn: p.paid_on ?? "",
    method: p.method ?? "",
    reference: p.reference,
    note: p.note,
    receivedBy: p.received_by_name,
    payerName: p.payer_name ?? "",
    studentId: p.student_id,
    familyId: p.family_id,
    email,
    voidedAt: p.voided_at,
    voidReason: p.void_reason,
    emailedAt: p.emailed_at,
    emailCount: p.email_count ?? 0,
    createdAt: p.created_at ?? "",
    months,
    outstanding: (owed ?? []).reduce((sum, b) => sum + (b.balance ?? 0), 0),
    organization: toOrganization(org?.value),
  };
}
