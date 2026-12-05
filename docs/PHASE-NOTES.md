# Phase notes

Things a later phase must do because of how an earlier phase was built. Read the section for the phase you are starting, and the spec section it names, before writing code. Remove a note once it is done.

## From Phase 3 — Billing (for Phase 4)

Phase 3 built monthly bills, payments, receipts, families, unpaid months, waivers, stops, refunds, the discount ledger screens and the billing reports (migrations `20261204174609_billing.sql` and `20261205033812_billing_families_ledger.sql`).

- **Unpaid-month notifications:** `settings.billing.unpaid_reminder_days` is saved but not used yet. Spec 11.2 "Month unpaid after X days" (admins, optional family email) belongs with the Phase 4 notifications.
- **Reports:** the billing reports are under Reports (Students, Admission, Transport, Payments, Collections by method, Reconciliation, Outstanding, Not set up, Discounts). They share `lib/reports.ts` (one `ReportDef` per report) and `components/reports/report-view.tsx` (period, KPIs, tables, printable view, `/reports/export`). Add Enrollment, Attendance and Teachers the same way; they are still placeholders.
- **Transport list for the driver** (spec 8.11) is the Transport report: names, addresses and pickup notes, printable.
- **Dashboard (spec 12.3):** money figures can come from `student_billing`, `bill_summary`, `payment_list` and `family_list`.
- **Archive rule:** `archive_student` now also refuses while any month has a balance (proposed in the Phase 3 plan, which the owner approved). Waive or collect first.
- **Families:** a student is in one family at most; the size limit (Settings → Billing) is enforced by a trigger on `students.family_id`. Family audit rows use `entity_type = 'family'` except add/remove child, which are logged on the student.

## For Phase 4

- Settings → Enrollment Form (the editor for `settings.enrollment_form`: open, intro, scholarship callout, success message) moved from Phase 2 to Phase 4. The form uses the seeded defaults until then.
- The teacher filter on the student list waits for teachers and classes.
- Branding (DESIGN.md §14): the routine print view's header uses `<Logo size={48} preload />` (eager, so it is there when printed) from `components/brand/logo.tsx`, like the report print header. Admin screens stay on Inter; the public-page fonts (`publicFonts`) are for `/login` and `/enroll` only.

## Services set up later by the user

- **Resend:** until `RESEND_API_KEY` and `EMAIL_FROM` are set, emails are written to the server log instead of sent (`docs/SETUP.md` §7).
- **Turnstile:** live needs the real keys. Without a site key the form shows "Online enrollment is not available right now"; without a secret key it refuses every submission (`docs/SETUP.md` §6).
