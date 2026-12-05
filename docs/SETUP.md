# First-time setup

Steps you do once, by hand, outside the code. Do them in this order.

## 1. Supabase: turn off public sign-up

Only admins log in, and Super Admins create them from **Settings → Users & Roles**. Nobody should be able to sign themselves up.

1. Open the Supabase dashboard → your project → **Authentication → Sign In / Providers**.
2. Turn **off** "Allow new users to sign up".
3. Click **Save**.

The app also refuses anyone without an active admin profile, so this is a second lock on the same door.

## 2. Vercel: environment variables

The app runs at **https://kda.kicaislam.org** (production). Open the Vercel project → **Settings → Environment Variables** and add each name to the environments the table shows. Add a variable to **Production** and **Preview** as two separate entries, because the values differ:

- **Production**: the **live** Supabase project, the real Turnstile keys, the live domain.
- **Preview**: **kda-dev** and the Turnstile test keys, so pull-request previews never touch live data, never send email and never run jobs.

Leave **Development** empty: local work reads `.env.development.local` (§8).

| Name | Production value | Preview value | Browser-safe? |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Live project: Supabase → Project Settings → API → Project URL | kda-dev Project URL | Yes |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Live project: Supabase → Project Settings → API Keys → Publishable key | kda-dev publishable key | Yes |
| `SUPABASE_SECRET_KEY` | Live project: Supabase → Project Settings → API Keys → Secret key | kda-dev secret key | **No, server only** |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Real site key (step 6) | Test key `1x00000000000000000000AA` | Yes |
| `TURNSTILE_SECRET_KEY` | Real secret key (step 6) | Test key `1x0000000000000000000000000000000AA` | **No, server only** |
| `SUBMISSION_HASH_SECRET` | Make one (below) | Make a **different** one | No |
| `CRON_SECRET` | Make one (below) | **Not set** | No |
| `BACKUP_TOKEN` | Make one (below) | **Not set** | No |
| `BACKUP_TRIGGER_URL` | Optional: the backup script's web-app URL, ending in `/exec` (`scripts/backup/README.md`, "Back up now"). Without it the Settings → Backup button explains how to set it up | **Not set** | No |
| `RESEND_API_KEY` | Resend (step 7). Optional: without it emails are only logged | **Not set** | No |
| `EMAIL_FROM` | Sender on the verified domain, e.g. `Darul-Arqam <noreply@kicaislam.org>` (step 7) | **Not set** | No |
| `APP_URL` | `https://kda.kicaislam.org` (links in admin emails) | **Not set** | No |

Why the last six stay Production-only:
- Without `CRON_SECRET` the cron routes answer 401. Vercel runs cron jobs on production only.
- Without `BACKUP_TOKEN` the backup routes answer 401, so a preview can never export data.
- `BACKUP_TRIGGER_URL` would let a preview start the live backup script, so it is never set there.
- Without `RESEND_API_KEY` and `EMAIL_FROM` a preview writes emails to its log and never emails a family.
- `APP_URL` only builds links inside those emails.

The Preview `SUBMISSION_HASH_SECRET` is needed because the enrollment form refuses submissions without it.

**Not in Vercel:** `SUPABASE_DB_PASSWORD` and `SUPABASE_ACCESS_TOKEN`. The app never reads them. They are used only by the "Migrate live database" workflow and live only in the GitHub `production` environment (§10). If either was added to Vercel, delete it there.

Mark every value that is not browser-safe as **Sensitive** when you add it, so Vercel never shows it again.

To make a long random value for `CRON_SECRET`, `BACKUP_TOKEN` and `SUBMISSION_HASH_SECRET` (use a different value for each, and for each environment):

```
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Never add a `NEXT_PUBLIC_` prefix to the secret key or the tokens. Redeploy after adding or changing a value.

For local development the same names go in `.env.development.local`, with the **kda-dev** values (see `.env.example` and §8). Env files are never committed. Do not put live keys in any local file.

`SUBMISSION_HASH_SECRET` keys the hashes of IP addresses, emails and submit ids used for rate limits and the double-submit guard. Changing it only resets those limits.

The enrollment form fails closed without Turnstile: with no site key the page shows "Online enrollment is not available right now" and the school phone number; with no secret key every submission is refused.

## 3. Create the first Super Admin

Run this once, in your own terminal, from the project folder. For **kda-dev** (the default):

```
node --env-file=.env.development.local scripts/create-super-admin.mts --email <your email> --name "<Your Name>"
```

For the **live** project, do it once at launch with a temporary file that Next.js never loads, then delete it:

1. Create `.env.live.local` with only `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SECRET_KEY` from the live project (Supabase → Project Settings → API).
2. Run `node --env-file=.env.live.local scripts/create-super-admin.mts --email <your email> --name "<Your Name>"`.
3. Delete `.env.live.local` straight away.

It prints a temporary password once. Sign in at `/login` with it; the app asks you to choose your own password straight away. Add the other admins from **Settings → Users & Roles**.

The script refuses to run when an active Super Admin already exists.

## 4. Nightly backup to Google Sheets

Follow [`scripts/backup/README.md`](../scripts/backup/README.md). It takes about 10 minutes.

## 5. Check the keep-alive job

`vercel.json` schedules `/api/cron/keep-alive` every two days, so the Supabase project is not paused for inactivity. After the first deploy, open the Vercel project → **Settings → Cron Jobs** and check the job is listed. Vercel sends `CRON_SECRET` with each run; without it the route answers 401.

## 6. Cloudflare Turnstile (bot check on the enrollment form)

1. Sign in at [dash.cloudflare.com](https://dash.cloudflare.com) (a free account is enough) → **Turnstile → Add widget**.
2. Name it "KDA enrollment". Under **Hostnames** add `kda.kicaislam.org`, the only address the real form runs on. Choose **Managed** mode.
3. Copy the **Site key** into `NEXT_PUBLIC_TURNSTILE_SITE_KEY` and the **Secret key** into `TURNSTILE_SECRET_KEY` in Vercel **Production**, then redeploy.

The real widget only works on the hostnames listed. The project's `*.vercel.app` address and previews are not listed on purpose:
- On the `*.vercel.app` address the bot check fails, so the form only works on `kda.kicaislam.org`.
- Previews and local development use Cloudflare's test keys instead, which work on any hostname and always pass: site `1x00000000000000000000AA`, secret `1x0000000000000000000000000000000AA`.

If the domain changes, add the new hostname to the widget before switching.

## 7. Email with Resend

Until `RESEND_API_KEY` is set, the app writes each email (to, subject, text) to the server log instead of sending it.

1. Create an account at [resend.com](https://resend.com) and add your domain under **Domains**. Add the DNS records it shows at your domain provider and wait until the domain is **Verified**.
2. Under **API Keys**, create a key with **Sending access** only.
3. In Vercel **Production** set:
   - `RESEND_API_KEY` to that key;
   - `EMAIL_FROM` to an address on the verified domain, e.g. `Darul-Arqam <noreply@kicaislam.org>`;
   - `APP_URL` to `https://kda.kicaislam.org`, so admin emails link to the student.

   Leave all three out of Preview (§2), then redeploy.

Families get a confirmation email after the form; every active admin gets the new-application email.

## 8. Development database (kda-dev)

Local development and testing use a separate Supabase project, **kda-dev**, never the live one.

- `.env.development.local` holds the kda-dev keys and is the only env file on this machine. `npm run dev` reads it; scripts name it with `--env-file=.env.development.local`.
- `npm run dev` serves the app at **http://localhost:3100** (the port is set in `package.json`). Set `APP_URL=http://localhost:3100` in `.env.development.local`, so links in emails logged during local work point to the local server.
- No live key is kept locally. Keep `.env.local` and `.env.production.local` absent: Next.js loads them automatically, so a live key there could reach a local build or the dev server.
- The Supabase CLI is linked to kda-dev: `npx supabase db push --remote` and `npx supabase gen types ... --remote` change and read kda-dev.
- Migrations reach the **live** project only through the manual GitHub Actions workflow (§10), after the change is tested on kda-dev.

## 9. Vercel: deployments from GitHub (Hobby)

Vercel builds every push through its Git integration. `main` goes to production; every other branch and pull request gets a preview on kda-dev values (§2).

1. Vercel → **Add New → Project** → import `kica-Islam/KDA-Management-System`. Framework: **Next.js**. Leave the build command and output folder as they are. Node 24 comes from `package.json`.
2. Add the environment variables (§2) **before** the first deploy.
3. **Settings → Git**: Production Branch = `main`. Keep **Git Fork Protection** on. A pull request from someone else's fork then deploys only after you authorise it; otherwise it would run with the Preview (kda-dev) keys.
4. **Settings → Deployment Protection**: turn on **Vercel Authentication** with **Standard Protection**, so only you can open preview addresses (they show kda-dev data).
5. **Settings → Domains**: `kda.kicaislam.org` is the production domain. Optionally, set the project's `*.vercel.app` production address to redirect to it, so everyone uses the one address where the Turnstile check works.
6. Supabase → **Authentication → URL Configuration**:
   - **Live project:** **Site URL** = `https://kda.kicaislam.org`; **Redirect URLs**: add `https://kda.kicaislam.org/**`.
   - **kda-dev:** **Site URL** = `http://localhost:3100` (the local dev server, §8). Leave the Redirect URLs empty; preview addresses do not need adding.

   Admins sign in with email and password on the server, so sign-in does not use these settings. The app has no magic links, password-reset links or social sign-in. They only make sure any email Supabase itself sends links to the right site and never to `localhost`.
7. **Settings → Cron Jobs**: after the first production deploy, check `/api/cron/keep-alive`, `/api/cron/billing` and `/api/cron/evening` (21:00 Korea time: attendance not taken, absence runs, unpaid months, daily summary) are listed (they run on production only). On Hobby a job runs once a day at most and within the hour it is set for.

**Hobby only deploys commits authored by you.** Vercel compares the commit author with the GitHub account you sign in to Vercel with. Commits by anyone else (including Dependabot) are blocked, and Vercel's bot comments on the commit. Use one commit email everywhere (§13), and merge pull requests with **Create a merge commit** (§12), so the commit that lands on `main` is authored by you.

**Every pull request** shows two checks from GitHub Actions ("Lint, types and build" and "Database types up to date") and a Vercel preview link. Merge only when both checks are green. When "Database types up to date" fails, the run keeps the types it generated for 3 days as the artifact `database-types` (on the run's summary page). Copy it to `lib/supabase/database.types.ts` and keep the `__InternalSupabase` block at the top of `Database`.

## 10. Migrations to the live database

Migrations never run on live by themselves. The workflow **Migrate live database** (`.github/workflows/migrate-live.yml`) runs only when you start it, only from `main`, and only after you approve it.

### Set up once

1. GitHub repo → **Settings → Environments → New environment** → name it exactly `production`.
2. **Deployment protection rules**: tick **Required reviewers** and add yourself. Leave **Prevent self-review** off (you start the run and approve it). Save.
3. **Deployment branches and tags**: choose **Selected branches and tags** → add `main`.
4. **Environment secrets → Add environment secret** (paste each value straight into GitHub, nowhere else):

   | Name | Value |
   |---|---|
   | `SUPABASE_ACCESS_TOKEN` | Supabase → your account → **Access Tokens** → **Generate new token**. If Supabase offers a scoped token, limit it to the **live** project with `projects_read`, `database_pooling_config_read` and `database_write`. Give it an expiry date and note it in your calendar. |
   | `SUPABASE_DB_PASSWORD` | Optional. The **live** database password (Supabase → live project → **Project Settings → Database**). Only needed if the token cannot write to the database. |

5. **Environment variables → Add environment variable**: `SUPABASE_PROJECT_REF` = the live project ref (the 20 letters in the live project's dashboard address). It is not a secret, but keep it here, not in the code.

No other GitHub secret is needed: CI uses none.

### Each time a migration goes live

Write migrations so the code already on `main` keeps working with the new schema (add columns and functions; rename or drop only in a later release). Then:

1. On a branch: create the migration, push it to **kda-dev** (`npx supabase db push --remote`), regenerate the types, test, open a pull request with the migration and the types, and merge it when CI is green.
2. GitHub → **Actions → Migrate live database → Run workflow** → branch `main`, mode **dry-run**, confirm `MIGRATE LIVE` → **Run**.
3. Open the run → **Review deployments** → tick `production` → **Approve and deploy**. Read the list of pending migrations in the log.
4. Run it again with mode **apply** and approve it. The log shows each migration as it is applied.
5. Merge the code that uses the new schema.

A wrong confirmation or a branch other than `main` stops the run before anything asks for approval. Only one run can happen at a time.

## 11. GitHub settings for a public repository

Turn these on as soon as the repository is public (they are free for public repositories):

1. **Settings → Advanced Security** (on some accounts **Code security**):
   - **Secret Protection** (secret scanning): **Enable**.
   - **Push protection**: **Enable**. GitHub then refuses a push that contains a known key format.
   - **Dependabot alerts** and **Dependabot security updates**: **Enable**.
   - **Private vulnerability reporting**: **Enable**, so people can report a security problem without opening a public issue.
2. **Settings → Actions → General**:
   - **Approval for running fork pull request workflows from contributors**: choose **Require approval for all external contributors**. A stranger's pull request then runs no workflow until you approve it.
   - **Workflow permissions**: choose **Read repository contents and packages permissions**, and leave **Allow GitHub Actions to create and approve pull requests** unticked.
3. **Settings → General → Features**: untick **Wikis** and **Projects** if you do not use them.

Secrets in GitHub Environments are never given to workflows from forks, and CI itself uses no secrets, so a fork pull request cannot read any key.

## 12. Protect the main branch

Do this after the first push of `.github/workflows/ci.yml`, once the two checks have run once (GitHub only offers check names it has seen).

1. **Settings → General → Pull Requests**: tick **Allow merge commits**; untick **Allow squash merging** and **Allow rebase merging**. Tick **Automatically delete head branches**.
2. **Settings → Rules → Rulesets → New ruleset → Import a ruleset** → upload the file `.github/rulesets/protect-main.json` from the project folder on your computer → check the rules shown → **Create**.

The ruleset ("Protect main") applies to the default branch:

- changes arrive only through a pull request (0 approvals, because you cannot approve your own pull request);
- both CI checks, **Lint, types and build** and **Database types up to date**, must pass;
- merge commits only (so the commit on `main` is yours, which Vercel Hobby needs);
- no force-push and no deletion of `main`;
- nobody is on the bypass list. In an emergency you can switch the ruleset to **Disabled** and back.

From then on: create a branch, push it, open a pull request, wait for the checks and the Vercel preview, then **Merge pull request** (merge commit).

## 13. One commit email for GitHub, Vercel and git

Vercel Hobby deploys a commit only when its author is you, matched through your GitHub account.

1. GitHub → **Settings → Emails**: the address you commit with must be listed and **verified**. If **Keep my email addresses private** is on, GitHub uses your `…@users.noreply.github.com` address for merges made on the website; that address is also yours, so Vercel accepts it.
2. Vercel → **Account Settings → Authentication**: GitHub must be connected (the same GitHub account).
3. In this project folder, pin the address for this repository so a global change elsewhere cannot affect it:

   ```
   git config user.email "<the verified GitHub email>"
   git config user.name "<your name>"
   ```

4. Check before pushing: `git log -3 --format="%h %an <%ae>"` shows that address on every new commit.

Commits are public in a public repository, including their author email. If you prefer not to show your address, use the GitHub `noreply` address in step 3 instead (it is listed under **Settings → Emails**).
