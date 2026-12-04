# Phase notes

Things a later phase must do because of how an earlier phase was built. Read the section for the phase you are starting, and the spec section it names, before writing code. Remove a note once it is done.

## For Phase 3 — Billing

### Admission fee: clear `students.admission_fee_due` when it is billed

- `students.admission_fee_due` is `true` for a new student and `false` for an existing student (Add Student, import, or "Existing student" on the form).
- Phase 2 never clears it. Re-enrollment and a second course leave it unchanged, so a student who was never billed still owes it.
- When billing adds the admission line to a student's first bill, set `admission_fee_due = false` **in the same transaction** and audit it. The fee is billed once per student, never again for a second course or a re-enrollment (CLAUDE.md rule 6).
- `set_existing_student` changes the flag only while `private.student_was_billed()` is false. Keep that guard working.

### Replace the billing hook `private.student_was_billed()`

- It returns `false` for now. Phase 3 must make it check monthly bills and the discount ledger.
- It is used by two things: the `students_block_billed_delete` trigger (never delete a billed student, rule 9) and `set_existing_student`.

### Skip "Needs course" enrollments

- An import row with an unknown or blank course creates an enrollment with `course_id = null`. The UI shows it as "Needs course".
- Imports set `start_month` even on those rows, so "started" does not mean "billable".
- Monthly billing must skip any enrollment whose `course_id` is null, until an admin sets the course. `enrollment_fee()` already returns ₩0 for them, but do not rely on that alone: filter them out of bill generation.

### Calculate fees for the bill month

- `public.enrollment_fee(enrollment_id)` returns the standard fee, discount, net, source (`agreed_fee` or `coupon`) and fund, using **the current month's** fee.
- Bills need the fee for **the bill month**: `fee_for_month('tuition', course_id, <bill month>)`. Reuse `private.coupon_discount()` and the same order (agreed fee, then coupon), but pass the bill month.
- Once a bill is created it is a snapshot and is never recalculated (rule 4).

### Coupon totals from the discount ledger

- The Coupon List shows "Discount / month" (the coupon's monthly discount on the course fee). Spec 9.1 asks for the **total discount given**.
- When the discount ledger exists, replace that column with the sum of the ledger rows for the coupon, in `public.coupon_list` and in the coupon export (`app/(admin)/scholarships/export/route.ts`).
- `coupon_redemptions.discount` is only a snapshot taken when the coupon was applied. Do not sum it as the total given.

### Archive rule

- `public.archive_student` refuses while the status is Enrolled, or while any started enrollment has `end_month` null or on/after the current month. This is spec 5.5's "no active billing".
- So a student marked Left in December can be archived from January, after their last billed month has passed.
- When bills exist, consider also refusing while the student has unpaid bills, and confirm with the user first.

### Other Phase 3 items left from Phase 2

- `families` exists (a nullable `students.family_id`) but has no UI. The family grouping UI belongs to Phase 3.
- The free-transport conditions list (`settings.transport.free_conditions`) is seeded. Edit it in Settings → Billing.
- Students on paid transport (`uses_transport` and not `free_transport`) get a transport line only while the transport fee is above ₩0.
- The Payment-this-month column on the student list waits for Phase 3.

## For Phase 4

- Settings → Enrollment Form (the editor for `settings.enrollment_form`: open, intro, scholarship callout, success message) moved from Phase 2 to Phase 4. The form uses the seeded defaults until then.
- The teacher filter on the student list waits for teachers and classes.

## Services set up later by the user

- **Resend:** until `RESEND_API_KEY` and `EMAIL_FROM` are set, emails are written to the server log instead of sent (`docs/SETUP.md` §7).
- **Turnstile:** live needs the real keys. Without a site key the form shows "Online enrollment is not available right now"; without a secret key it refuses every submission (`docs/SETUP.md` §6).
