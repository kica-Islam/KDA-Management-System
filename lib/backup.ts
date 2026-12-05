/**
 * Tables copied to the Google Sheet backup, with sort columns that give a stable
 * order for paging (thenBy breaks ties). Add each new table here when its
 * migration lands (spec 16.1: "every table"). submission_guard is left out on
 * purpose: it holds only short-lived hashes for the public form.
 */
export const BACKUP_TABLES: readonly { name: string; orderBy: string; thenBy?: string }[] = [
  { name: "settings", orderBy: "key" },
  { name: "profiles", orderBy: "created_at" },
  { name: "courses", orderBy: "sort_order" },
  { name: "tracks", orderBy: "created_at" },
  { name: "course_fee_history", orderBy: "id" },
  { name: "audit_log", orderBy: "id" },
  { name: "families", orderBy: "created_at" },
  { name: "students", orderBy: "student_no" },
  { name: "enrollments", orderBy: "created_at" },
  { name: "student_notes", orderBy: "created_at" },
  { name: "coupons", orderBy: "created_at" },
  { name: "coupon_redemptions", orderBy: "redeemed_at" },
  { name: "notifications", orderBy: "created_at" },
  { name: "notification_reads", orderBy: "read_at" },
  // Phase 3: billing
  { name: "monthly_bills", orderBy: "created_at", thenBy: "id" },
  { name: "bill_lines", orderBy: "created_at", thenBy: "id" },
  { name: "payments", orderBy: "created_at", thenBy: "id" },
  { name: "payment_allocations", orderBy: "id" },
  { name: "discount_ledger", orderBy: "id" },
  { name: "receipt_counters", orderBy: "year" },
  // Phase 4: teachers, classes, attendance (salaries: read with the server key; the sheet is private)
  { name: "teachers", orderBy: "created_at", thenBy: "id" },
  { name: "teacher_courses", orderBy: "teacher_id", thenBy: "id" },
  { name: "teacher_salaries", orderBy: "id" },
  { name: "rooms", orderBy: "created_at", thenBy: "id" },
  { name: "classes", orderBy: "created_at", thenBy: "id" },
  { name: "class_slots", orderBy: "class_id", thenBy: "id" },
  { name: "class_students", orderBy: "created_at", thenBy: "id" },
  { name: "attendance_sessions", orderBy: "session_date", thenBy: "id" },
  { name: "attendance_marks", orderBy: "session_id", thenBy: "student_id" },
  // Phase 4b: alerts the evening job already raised
  { name: "job_alerts", orderBy: "key" },
];
