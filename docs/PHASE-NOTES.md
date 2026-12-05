# Phase notes

Things a later phase must do because of how an earlier phase was built. Read the section for the phase you are starting, and the spec section it names, before writing code. Remove a note once it is done.

## From Phase 4b — Insight (for later work)

Phase 4b built the dashboard, the Enrollment, Attendance and Teachers reports, the evening job and its notifications, birthdays, global search, and Settings → Enrollment Form, Notifications and Backup (migration `20261205132357_phase4b_insight.sql`). Every phase of spec 17 is now built.

- **Owner decisions:** "Collected by course" is a bar list; no switches to show or hide optional form fields; the evening job is `/api/cron/evening` at `0 12 * * *` UTC (21:00 Seoul). On Hobby it runs once a day, some time within that hour.
- **Evening job:** `public.run_evening_job()` (service role only) raises each alert once through `job_alerts` (key per class and day, per absence run, per unpaid bill, per summary day), so running it twice creates nothing new. The route emails admins only the new items, by the switches in Settings → Notifications. In-app switches are enforced in `private.notify` / `private.notify_job`; notes that wait for a decision (second course) are always created.
- **Notification audience:** `notifications.audience` is `admins` or `super_admin`. Backup notes are for Super Admins only (RLS), and the unread count respects it.
- **Backup:** `/api/backup/report` now calls `record_backup_result`: every failure, the first success and "working again" notify Super Admins (in-app and email). "Back up now" needs the optional `BACKUP_TRIGGER_URL` (the Apps Script web app URL, `scripts/backup/README.md`); without it the button explains how to set it up. `job_alerts` is in `lib/backup.ts`.
- **Collected by course:** `collected_by_course(from, to)` splits each payment over its bill's charged lines in proportion (allocations are per bill, not per line); the largest line takes the rounding. The dashboard card says so under its title.
- **Global search** (spec 12.1, found missing in 4b): top bar → `/search` (students, teachers, receipts, 20 each, with links to the full lists). `/search` and `/dashboard` are allowed "← Back" targets in `safeReturnPath`.
- **Enrollment form cache:** settings actions now call `updateTag(ENROLL_FORM_TAG)`, so the public form shows a change on the next visit (with `revalidateTag(…, "max")` the first visit still saw the old page).
- **Still from 4a:** changing a class's times does not re-check its students' other classes. Teacher photo and documents are deferred.
- **Not tested end to end:** the emails (Resend is not set on kda-dev, so they go to the log) and the Apps Script "Back up now" call (needs the web-app deploy). The SQL behind both was tested in rolled-back blocks on kda-dev.
- **Migrations through the API:** `npx supabase db push --remote` still fails with "password authentication failed" for the kda-dev database. The 4a and 4b migrations were applied with `npx supabase db query --remote --yes -f` (migration, then the `supabase_migrations.schema_migrations` insert, in one transaction).
- **CI types:** when "Database types up to date" fails, the job uploads its generated file as the artifact `database-types` (3 days). Download it, copy it to `lib/supabase/database.types.ts`, and keep the `__InternalSupabase` block at the top of `Database`. Use it when `gen types --remote` falls back to the Management API, whose output differs from CI's.
- **Kept from earlier phases:** `private.block_money_change()` without arguments refuses every update. Print headers use `<Logo size={48} preload />`; the public-page fonts are for `/login` and `/enroll` only. The Transport report is the driver's list (spec 8.11).

## Services set up later by the user

- **Resend:** until `RESEND_API_KEY` and `EMAIL_FROM` are set, emails are written to the server log instead of sent (`docs/SETUP.md` §7).
- **Turnstile:** live needs the real keys. Without a site key the form shows "Online enrollment is not available right now"; without a secret key it refuses every submission (`docs/SETUP.md` §6).
