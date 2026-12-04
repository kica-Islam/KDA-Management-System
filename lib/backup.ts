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
] as const;

export type BackupTable = (typeof BACKUP_TABLES)[number]["name"];
