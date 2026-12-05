# Phase notes

Things a later phase must do because of how an earlier phase was built. Read the section for the phase you are starting, and the spec section it names, before writing code. Remove a note once it is done.

## From Phase 4a — Teaching (for Phase 4b)

Phase 4a built teachers (with salary history), rooms, classes, the routine, attendance and its alerts (migration `20261205104207_phase4a_teaching.sql`).

- **Owner decisions:** attendance rate = (Present + Late) ÷ (all marks − Excused) (`attendanceRate` in `lib/teaching.ts`). The evening summary job runs at 21:00 Seoul. Teacher photo and documents are deferred (not built).
- **Settings → Notifications editor** (4b) must edit `settings.notifications.absence_threshold` (default 3, read by `absenceThreshold` in `lib/attendance.ts`). The Alerts page already says the number is set in Settings.
- **Dashboard absence alerts (spec 7.3, 12.3):** read `absence_streaks` with `absences_in_a_row >= threshold`, as `/attendance/alerts` does (`loadStreaks`). Excused marks neither count nor break a run; Present or Late ends it.
- **Reports → Attendance and Teachers** are still placeholders. Data: `attendance_records` (one row per mark, with class, course and student), `teacher_list`, `class_list`. Salary columns only for Super Admins: `teacher_salaries` is readable by Super Admins only (RLS), and `teacher_list.salary` is null for anyone else (security-invoker view).
- **Settings → Backup** (4b). `lib/backup.ts` now lists every table, including the Phase 3 billing tables that were missing (`monthly_bills`, `bill_lines`, `payments`, `payment_allocations`, `discount_ledger`, `receipt_counters`) and the 4a tables. `submission_guard` is left out on purpose. A new table must be added there.
- **Warnings with "Save anyway" / "Assign anyway":** `save_class` and `assign_to_class` return `needs_confirmation` with warning codes (`warningText` in `lib/teaching.ts`). `assign_to_class` also warns when the student is already in another class at an overlapping time (`clash_student`, not in the spec; added because the routine only checks teachers and rooms). Changing a class's times does not yet re-check its students' other classes.
- **Insert-only guard:** `private.block_money_change()` without arguments now refuses every update (it let them through before). Tables that allow some columns pass them as trigger arguments.
- **Not tested:** salary access through PostgREST as a plain Admin (the kda-dev plain admin is inactive). The RLS and RPC checks were tested in SQL as both roles.
- **CI types:** when "Database types up to date" fails, the job uploads its generated file as the artifact `database-types` (3 days). Download it, copy it to `lib/supabase/database.types.ts`, and keep the `__InternalSupabase` block at the top of `Database`. Use it when `gen types --remote` falls back to the Management API, whose output differs from CI's.

## From Phase 3 — Billing (for Phase 4b)

Phase 3 built monthly bills, payments, receipts, families, unpaid months, waivers, stops, refunds, the discount ledger screens and the billing reports (migrations `20261204174609_billing.sql` and `20261205033812_billing_families_ledger.sql`).

- **Unpaid-month notifications:** `settings.billing.unpaid_reminder_days` is saved but not used yet. Spec 11.2 "Month unpaid after X days" (admins, optional family email) belongs with the Phase 4 notifications.
- **Reports:** the billing reports are under Reports (Students, Admission, Transport, Payments, Collections by method, Reconciliation, Outstanding, Not set up, Discounts). They share `lib/reports.ts` (one `ReportDef` per report) and `components/reports/report-view.tsx` (period, KPIs, tables, printable view, `/reports/export`). Add Enrollment, Attendance and Teachers the same way; they are still placeholders.
- **Transport list for the driver** (spec 8.11) is the Transport report: names, addresses and pickup notes, printable.
- **Dashboard (spec 12.3):** money figures can come from `student_billing`, `bill_summary`, `payment_list` and `family_list`.
- **Archive rule:** `archive_student` now also refuses while any month has a balance (proposed in the Phase 3 plan, which the owner approved). Waive or collect first.
- **Families:** a student is in one family at most; the size limit (Settings → Billing) is enforced by a trigger on `students.family_id`. Family audit rows use `entity_type = 'family'` except add/remove child, which are logged on the student.

## For Phase 4b

- Settings → Enrollment Form (the editor for `settings.enrollment_form`: open, intro, scholarship callout, success message) moved from Phase 2 to Phase 4. The form uses the seeded defaults until then.
- Branding (DESIGN.md §14): print headers use `<Logo size={48} preload />` from `components/brand/logo.tsx`, as the routine and report print views do. Admin screens stay on Inter; the public-page fonts (`publicFonts`) are for `/login` and `/enroll` only.

## Services set up later by the user

- **Resend:** until `RESEND_API_KEY` and `EMAIL_FROM` are set, emails are written to the server log instead of sent (`docs/SETUP.md` §7).
- **Turnstile:** live needs the real keys. Without a site key the form shows "Online enrollment is not available right now"; without a secret key it refuses every submission (`docs/SETUP.md` §6).
