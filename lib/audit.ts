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
      return `Books: ${d.books_given_on ?? "not given"} · Bag: ${d.bag_given_on ?? "not given"}`;
    case "student.transport":
      return d.uses_transport
        ? d.free_transport
          ? `Uses transport, free (${d.condition ?? ""})`
          : "Uses transport, paid"
        : "No school transport";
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
