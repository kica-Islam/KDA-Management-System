import { formatWon } from "./format";
import { FUNDS } from "./enrollment";

export type AuditRow = {
  id: number;
  created_at: string;
  actor_email: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  amount: number | null;
  reason: string | null;
  details: unknown;
};

export const ACTION_LABELS: Record<string, string> = {
  "fee.change": "Fee changed",
  "settings.organization_update": "Organization details changed",
  "user.create": "Admin added",
  "user.role_change": "Role changed",
  "user.deactivate": "Admin deactivated",
  "user.reactivate": "Admin reactivated",
  "user.password_reset": "Password reset",
  "account.password_change": "Own password changed",
  "student.submit": "Enrollment form submitted",
  "student.create": "Student added",
  "student.import": "Students imported",
  "student.update_details": "Details edited",
  "student.status_change": "Status changed",
  "student.existing_change": "Existing-student flag changed",
  "student.admission_kit": "Admission kit updated",
  "student.transport": "Transport changed",
  "student.archive": "Archived",
  "student.restore": "Restored from archive",
  "student.delete": "Student deleted",
  "enrollment.add": "Course added",
  "enrollment.update": "Course schedule changed",
  "enrollment.start": "Course started",
  "enrollment.end": "Course ended",
  "enrollment.cancel": "Course cancelled",
  "enrollment.agreed_fee": "Agreed fee changed",
  "enrollment.close_previous": "Previous course closed",
  "enrollment.keep_both": "Kept both courses",
  "coupon.create": "Coupon created",
  "coupon.apply": "Coupon applied",
  "coupon.remove": "Coupon removed",
  "coupon.activate": "Coupon activated",
  "coupon.deactivate": "Coupon deactivated",
  "enrollment.admission_kit": "Admission kit updated",
  "admission.charge_change": "Admission fee charge changed",
  "admission.waive": "Admission fee waived",
  "bill.create": "Monthly bill created",
  "bill.add_lines": "Lines added to a bill",
  "bill.waive": "Month waived",
  "billing.run": "Monthly billing run",
  "billing.stop": "Billing stop set",
  "billing.resume": "Billing stop cancelled",
  "payment.record": "Payment recorded",
  "payment.edit": "Payment edited",
  "payment.void": "Payment voided",
  "payment.refund": "Refund recorded",
  "receipt.email": "Receipt emailed",
  "receipt.resend": "Receipt emailed again",
  "scholarship.end": "Scholarship end set",
  "scholarship.finish": "Ended scholarship removed",
  "settings.billing_update": "Billing settings changed",
  "family.create": "Family created",
  "family.update": "Family details changed",
  "family.add_child": "Added to a family",
  "family.remove_child": "Removed from a family",
  "family.delete": "Family deleted",
  "students.direct_update": "Record changed directly",
  "students.direct_insert": "Record added directly",
  "students.direct_delete": "Record deleted directly",
  "enrollments.direct_update": "Course changed directly",
  "enrollments.direct_insert": "Course added directly",
  "enrollments.direct_delete": "Course deleted directly",
};

const STATUS_WORDS: Record<string, string> = {
  pending: "Pending",
  pending_review: "Pending review",
  contacted: "Contacted",
  enrolled: "Enrolled",
  left: "Left",
  cancelled: "Cancelled",
};

const OUTCOMES: Record<string, string> = {
  new: "new student",
  updated: "matched an existing record; contact and schedule updated",
  reenrolled: "returning student, same course",
  second_course: "returning student, new course",
};

function month(v: unknown): string {
  return typeof v === "string" ? v.slice(0, 7) : "";
}

function fields(changes: unknown): string {
  const keys = changes && typeof changes === "object" ? Object.keys(changes as object) : [];
  return keys.length ? `Fields: ${keys.join(", ").replaceAll("_", " ")}` : "";
}

export function describeAudit(row: AuditRow): string {
  const d = (row.details ?? {}) as Record<string, unknown>;
  switch (row.action) {
    case "fee.change": {
      const what =
        d.fee_type === "tuition" ? `${d.course_code ?? "Course"} tuition` : d.fee_type === "admission" ? "Admission fee" : "Transport fee";
      const from = typeof d.old_amount === "number" ? formatWon(d.old_amount) : "—";
      const to = typeof d.new_amount === "number" ? formatWon(d.new_amount) : "—";
      return `${what}: ${from} → ${to}, from ${month(d.effective_month)}`;
    }
    case "settings.organization_update":
    case "student.update_details":
    case "students.direct_update":
    case "enrollments.direct_update":
      return fields(d.changes);
    case "user.create":
      return `${d.email ?? ""} as ${d.role === "super_admin" ? "Super Admin" : "Admin"}`;
    case "user.role_change":
      return `${d.email ?? ""}: ${d.to === "super_admin" ? "Admin → Super Admin" : "Super Admin → Admin"}`;
    case "student.submit":
      return [d.course, OUTCOMES[String(d.outcome)] ?? "", d.coupon ? `coupon ${d.coupon}` : ""].filter(Boolean).join(" · ");
    case "student.create":
      return [d.name, d.student_no ? `#${d.student_no}` : "", d.via === "import" ? "imported" : "added by admin"]
        .filter(Boolean)
        .join(" · ");
    case "student.import":
      return `${d.imported ?? 0} added, ${d.skipped ?? 0} skipped`;
    case "student.status_change":
      return `${STATUS_WORDS[String(d.from)] ?? d.from} → ${STATUS_WORDS[String(d.to)] ?? d.to}${d.left_on ? `, left on ${d.left_on}` : ""}`;
    case "student.existing_change":
      return d.existing_student ? "Marked as existing student" : "Marked as new student";
    case "student.admission_kit":
    case "enrollment.admission_kit":
      return `Books: ${d.books_given_on ?? "not given"} · Bag: ${d.bag_given_on ?? "not given"}`;
    case "student.transport":
      return d.uses_transport
        ? d.free_transport
          ? `Uses transport, free (${d.condition ?? ""})`
          : typeof d.transport_fee === "number"
            ? `Uses transport, paid: ${formatWon(d.transport_fee)} a month`
            : "Uses transport, fee not set"
        : "No school transport";
    case "admission.charge_change":
      return d.charge ? "Will be charged on the next bill" : "Not charged";
    case "admission.waive":
      return d.was === "billed" ? "Billed line waived" : "Waived before billing";
    case "bill.create":
    case "bill.add_lines":
      return `${month(d.month)} · ${d.lines ?? 0} line${d.lines === 1 ? "" : "s"}`;
    case "bill.waive":
      return month(d.month);
    case "billing.run":
      return [
        `${d.bills_created ?? 0} created`,
        d.bills_updated ? `${d.bills_updated} updated` : "",
        d.needs_course ? `${d.needs_course} need a course` : "",
        d.transport_fee_not_set ? `${d.transport_fee_not_set} without a transport fee` : "",
        d.by === "job" ? "by the daily job" : "by an admin",
      ]
        .filter(Boolean)
        .join(" · ");
    case "billing.stop":
      return `Last billed month ${String(d.last_month ?? "")}`;
    case "billing.resume":
      return d.was ? `Was stopping after ${String(d.was)}` : "";
    case "payment.record":
      return [d.receipt_no, d.method, Array.isArray(d.months) ? d.months.join(", ") : ""].filter(Boolean).join(" · ");
    case "payment.edit": {
      const was = (d.was ?? {}) as Record<string, unknown>;
      const now = (d.now ?? {}) as Record<string, unknown>;
      const changed = Object.keys(now).filter((k) => JSON.stringify(now[k]) !== JSON.stringify(was[k]));
      return [d.receipt_no, changed.length ? `Changed: ${changed.join(", ").replaceAll("_", " ")}` : ""].filter(Boolean).join(" · ");
    }
    case "payment.void":
    case "receipt.email":
    case "receipt.resend":
      return String(d.receipt_no ?? "");
    case "payment.refund":
      return [d.receipt_no, d.month, d.method].filter(Boolean).join(" · ");
    case "scholarship.end":
      return `Ends after ${String(d.ends_after ?? "")}`;
    case "scholarship.finish":
      return `Ended after ${month(d.ended_after)}`;
    case "settings.billing_update":
      return "Bill day, methods, receipts or transport conditions";
    case "family.create":
    case "family.delete":
      return String(d.name ?? "");
    case "family.update":
      return String((d.now as { name?: string } | undefined)?.name ?? "");
    case "family.add_child":
    case "family.remove_child":
      return String(d.family ?? "");
    case "student.delete":
      return `${d.name ?? ""} ${d.student_no ? `#${d.student_no}` : ""}`.trim();
    case "enrollment.start":
      return `From ${month(d.start_month)}`;
    case "enrollment.end":
    case "enrollment.cancel":
      return `Last month ${month(d.last_month)}`;
    case "enrollment.agreed_fee": {
      const to = typeof d.to === "number" ? formatWon(d.to) : "standard fee";
      const fund = FUNDS[String(d.fund) as keyof typeof FUNDS] ?? "";
      return typeof d.to === "number" ? `${to}, fund: ${fund}` : `Back to ${to}`;
    }
    case "enrollment.close_previous": {
      const closed = Array.isArray(d.closed) ? d.closed.map((c) => (c as { course?: string }).course).filter(Boolean) : [];
      return closed.length ? `Closed: ${closed.join(", ")}` : "";
    }
    case "coupon.create":
    case "coupon.apply":
    case "coupon.remove":
    case "coupon.activate":
    case "coupon.deactivate":
      return String(d.code ?? "");
    default:
      return typeof d.email === "string" ? d.email : "";
  }
}
