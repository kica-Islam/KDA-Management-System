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
2. **Fees** (editable in Settings, seeded with these values): monthly tuition **₩100,000 per course** (two courses = ₩200,000); **admission fee ₩50,000 per new enrollment**, which includes free books and a school bag. Transport is free under special conditions; otherwise a **custom monthly fee entered per student**. There is no global transport fee.
3. **Every amount is calculated on the server** from the course settings and discounts. Never trust an amount sent from the browser.
4. **Monthly bills are snapshots.** A bill, once created, is never recalculated. A fee change applies only from the next month. The discount ledger is written once a month and never recalculated.
5. **No online payments.** No Stripe, Zeffy, Zelle or any payment gateway. Admins record payments by hand. Every payment requires a method: Cash, Bank deposit or Bank transfer (list editable in Settings).
6. **Billing stops only at the end of a month.** A mid-month joiner pays the full month. No free first month, no sibling discount.
   - **Admission fee:** billed **once per enrollment**, as its own line on that enrollment's first bill. Charged for a new student, each additional course and re-enrollment after Left or Cancelled. Not charged when an active student re-sends the same course, nor for existing students added manually or imported, unless the admin ticks "Charge admission fee". Track "Books given" and "Bag given" dates **per enrollment**.
   - **Transport:** free under special conditions: an admin marks free transport with a condition from Settings (logged). Otherwise the admin enters the student's custom monthly transport fee (logged; applies from the next bill). A student using transport with neither is flagged "Transport fee not set" and gets no transport line.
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
- **Never read, print, grep or search inside `.env*` files or any other file that may hold secrets** (keys, tokens, passwords, credentials). Exclude them from every search and listing of file contents. Refer to variables by name only. To know whether a variable is set or what it holds, ask the user. **One exception:** `.env.example` is a committed template with placeholders only; it may be read and edited. If it ever contains anything that looks like a real key, stop and tell the user.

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
3. Billing — monthly bills (course lines per course, an admission line per new enrollment, a transport line from the student's own fee), manual payments with method, receipts, families, unpaid months, waive, stop, refunds, discount ledger, Payments screen.
4. Teachers, classes, routine, attendance, dashboard, reports, notifications, daily summary, birthdays.

## Commands

**Env files.** Local work uses **kda-dev** only. `.env.development.local` holds the kda-dev keys and is the default for every command below. No live key is kept on this machine: live keys live only in Vercel (Production) and in the GitHub Environment `production`. Never create `.env.local` or `.env.production.local` with live keys (Next.js loads both automatically).

- `npm run dev` — local server at http://localhost:3100; Next.js reads `.env.development.local` (kda-dev), where `APP_URL=http://localhost:3100`
- `node --env-file=.env.development.local node_modules/next/dist/bin/next build` — production build (must pass before finishing a task). It needs only the two `NEXT_PUBLIC_SUPABASE_*` values and never reads the database; CI builds with placeholders
- `npm run lint` and `npx tsc --noEmit` — must pass before finishing a task
- `node --env-file=.env.development.local scripts/create-super-admin.mts --email <email> --name "<name>"` — create the first Super Admin on kda-dev
- `npx supabase migration new <name>` / `npx supabase db push --remote` — database changes. The CLI is linked to the **kda-dev** project (`supabase/.temp/project-ref`), so this pushes to dev. There is no local database.
- `npx supabase gen types typescript --remote > lib/supabase/database.types.ts` — regenerate types after each migration (from kda-dev)
- Live project: never from this machine. Migrations reach live only through the manual GitHub Actions workflow "Migrate live database" (`docs/SETUP.md` §10), after testing on kda-dev and after the user confirms.
- First-time setup steps (Supabase, Vercel env vars, backup): `docs/SETUP.md`

**Branches and CI.** The repository is public and `main` is protected (`docs/SETUP.md` §12): work on a branch, push it, open a pull request; it merges with a merge commit once both CI checks pass ("Lint, types and build" and "Database types up to date", `.github/workflows/ci.yml`). CI uses no secrets. The types check runs every migration on a throwaway database and compares the result with `lib/supabase/database.types.ts` (`scripts/check-db-types.mjs`), so commit regenerated types with every migration. Never put a real key, student data or a screenshot in the repository.
