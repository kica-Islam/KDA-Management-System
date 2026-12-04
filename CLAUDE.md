# KDA Management System — Project Rules

Admin system for **Darul-Arqam Islamic School & Culture Center** (a project of KICA — Korea Islamic Culture Association), an in-person school in Yangju-si, Gyeonggi-do, South Korea. About 30–50 students and teachers.

**The full specification is `docs/SPEC.md`. Read the relevant section before building or changing any feature.** It rebuilds the features of the old IQU Registration WordPress plugin, adapted for this school. If a request conflicts with the spec, ask before building.

## Stack

- Next.js (App Router) + TypeScript (strict) + Tailwind CSS
- Supabase: Postgres, Auth, Row Level Security, Storage
- Hosting: Vercel. Scheduled jobs: Vercel Cron
- Backup: nightly copy of every table to a private Google Sheet (Google Apps Script)
- Email: a transactional email service; in-app notifications in the database
- Excel import/export: SheetJS. Bot protection on the public form: reCAPTCHA v3 or Cloudflare Turnstile
- Icons: Lucide (outline)
- Language: English UI. Time zone: Asia/Seoul. Currency: Korean won (₩), whole numbers, no decimals

## Who uses the system

- **Super Admin** and **Admin** are the only users who log in.
- **Teachers never log in.** They are information records kept by admins (joining date, salary, salary history, courses, contact). Never create a teacher login, teacher route or teacher role.
- **Students and guardians never log in.** Their only page is the public enrollment form.
- Super Admin only: teacher salaries (view and edit), refunds, waiving unpaid months, editing or voiding payments, deleting records, managing users, changing fees.

## Domain rules — never break these

1. **One course per enrollment form.** Four courses: Qur'an (Tajweed, Hifz), Islamic Studies (Fiqh, Faith), Language (Bengali, Urdu, Korean, English), Character (Islamic Upbringing). Courses and tracks come from the database, never hard-coded.
2. **Fees** (editable in Settings, seeded with these values): monthly tuition **₩100,000 per course**; one-time **admission fee ₩50,000**, which includes free books and a school bag. Monthly transport fee ₩0 until an admin sets it.
3. **Every amount is calculated on the server** from the course settings and discounts. Never trust an amount sent from the browser.
4. **Monthly bills are snapshots.** A bill, once created, is never recalculated. A fee change applies only from the next month. The discount ledger is written once a month and never recalculated.
5. **No online payments.** No Stripe, Zeffy, Zelle or any payment gateway. Admins record payments by hand. Every payment requires a method: Cash, Bank deposit or Bank transfer (list editable in Settings).
6. **Billing stops only at the end of a month.** A mid-month joiner pays the full month. No free first month, no sibling discount.
   - **Admission fee:** billed once per student, as its own line on the first bill. Never again for a second course, a re-enrollment or an existing student. Track "Books given" and "Bag given" dates on the student.
   - **Transport:** free under special conditions. An admin marks free transport with a condition from Settings (logged). Students on paid transport get a transport line on each bill (none while the fee is ₩0).
7. **Second course:** when a matching student (same name ignoring case/spaces/punctuation + same email) submits a form for a different course, add a new enrollment to the same profile and create an admin notification "Close the previous course?" with Close / Keep both. The old course keeps billing until an admin chooses.
8. **Same course re-submission** updates the existing enrollment instead of creating a duplicate (spec 5.4).
9. **Never delete anyone who was ever billed** — archive instead. Delete only never-billed students with no discount-ledger rows, Super Admin only, confirmed by typing the student's name.
10. **Audit log is insert-only.** Log every money action and sensitive change: who, when, what, amount, reason. Payments are never hard-deleted; edits and voids need a reason.
11. **No Telegram, no Meta Pixel, no US/Canada checks.** Notifications are in-app and email only.

## Security

- RLS enabled on every table. Default deny. Only authenticated admins can read or write; salary columns and Super Admin actions are restricted by role in RLS, not only in the UI.
- The public form writes through a server action/route that validates every field again on the server, checks the captcha and honeypot, guards against double submits (unique submit id, first answer kept 30 minutes) and rate-limits by hashed IP and email. Store hashes only, never raw IPs.
- Environment variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (browser-safe), `SUPABASE_SECRET_KEY` (server only). Use the secret key only in server code; never give it a `NEXT_PUBLIC_` prefix or send it to the browser.
- CSV/Excel exports: neutralise cells starting with `= + - @` (formula injection).
- Never commit `.env*`, API keys or passwords. Read secrets from environment variables only.

## Code conventions

- Server Components by default; Client Components only where interaction needs them.
- Mutations through Server Actions with Zod validation; return typed results, never throw raw errors to the UI.
- Money stored as integers (won). Dates stored in UTC, shown in Asia/Seoul. Bill months stored as the first day of the month.
- Database changes only through Supabase migrations in `supabase/migrations/`. Regenerate types after each migration.
- One shared component for each of: data table with pager (10/20/30 rows, "Showing x–y of z"), filters kept in the URL, export button (CSV or Excel), confirmation dialog, KPI card, chart with "View as table".
- "← Back" buttons return to the exact previous list, filter, search and page.

## Layout

- Left sidebar for main sections; sub-tabs inside each section (spec 12.2). On mobile the sidebar becomes a slide-out menu.
- Sections: Dashboard · Students · Teachers · Classes · Attendance · Billing · Scholarships · Reports · Notifications · Settings.
- Student profile tabs: Overview · Courses & Schedule · Billing · Attendance · Notes & History.

## Frontend design rules

1. **Design system:** read `./DESIGN.md` before creating or changing any UI. Use its exact colors, type scale, spacing, radius and shadow tokens.
2. **Data-heavy admin app:** high density, low motion. No purple-to-blue gradient headlines, no emoji icon tiles; use Lucide SVG icons. Run `/impeccable audit` and `/impeccable polish` on new screens.
3. **Accessibility (Vercel Web Design Guidelines):** hit targets at least 24×24 px (44×44 px on touch). Never disable browser zoom. Every async button and form shows a spinner while pending. Every chart has a table alternative.
4. **Browser QA (Playwright MCP):** after building or changing a page, open it on localhost, click through it at desktop and mobile widths, take screenshots, and fix any overflow, overlap or broken layout before finishing. Use Playwright on localhost only.

## Build order

Work in this order and finish each phase before starting the next (spec 17). Before starting a phase, read its section in `docs/PHASE-NOTES.md` (what earlier phases left for it):

1. Foundation — auth (admins only), layout, Settings (Organization, Courses & Fees, Users), schema + RLS, backup job, keep-alive cron.
2. Enrollment and students — public form (with admission fee and transport question), student list and profile, statuses, re-enrollment, archive/delete, add student, import/export, coupons.
3. Billing — monthly bills (course, admission and transport lines), manual payments with method, receipts, families, unpaid months, waive, stop, refunds, discount ledger, Payments screen.
4. Teachers, classes, routine, attendance, dashboard, reports, notifications, daily summary, birthdays.

## Commands

- `npm run dev` — local server
- `npm run build` — production build (must pass before finishing a task)
- `npm run lint` and `npx tsc --noEmit` — must pass before finishing a task
- `npx supabase migration new <name>` / `npx supabase db push --remote` — database changes. The CLI is linked to the **kda-dev** project, so this pushes to dev. There is no local database.
- Live project: push only with an explicit live ref (`--remote=<live-ref>`), only after testing on kda-dev, and only after the user confirms.
- `npx supabase gen types typescript --remote > lib/supabase/database.types.ts` — regenerate types after each migration (from kda-dev)
- `npm run dev` reads `.env.development.local` (kda-dev keys) before `.env.local` (live keys). Test only against kda-dev; never write to live data while testing.
- `node --env-file=.env.local scripts/create-super-admin.mts --email <email> --name "<name>"` — one-time: create the first Super Admin
- First-time setup steps (Supabase, Vercel env vars, backup): `docs/SETUP.md`
