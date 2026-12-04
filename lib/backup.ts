/**
 * Tables copied to the Google Sheet backup, with a stable sort column for
 * paging. Add each new table here when its migration lands (spec 16.1: "every table").
 */
export const BACKUP_TABLES = [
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
] as const;

export type BackupTable = (typeof BACKUP_TABLES)[number]["name"];
