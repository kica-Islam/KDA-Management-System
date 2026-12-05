# First-time setup

Steps you do once, by hand, outside the code. Do them in this order.

## 1. Supabase: turn off public sign-up

Only admins log in, and Super Admins create them from **Settings → Users & Roles**. Nobody should be able to sign themselves up.

1. Open the Supabase dashboard → your project → **Authentication → Sign In / Providers**.
2. Turn **off** "Allow new users to sign up".
3. Click **Save**.

The app also refuses anyone without an active admin profile, so this is a second lock on the same door.

## 2. Vercel: environment variables

Open the Vercel project → **Settings → Environment Variables** and add every name below twice:

- **Production**: the values from the **live** Supabase project and the real Turnstile keys.
- **Preview**: the values from **kda-dev** and the Turnstile test keys (step 6), so pull-request previews never touch live data.

Leave **Development** empty: local work reads `.env.development.local` (§8).

| Name | Where to get it | Browser-safe? |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API → Project URL | Yes |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase → Project Settings → API Keys → Publishable key | Yes |
| `SUPABASE_SECRET_KEY` | Supabase → Project Settings → API Keys → Secret key | **No, server only** |
| `CRON_SECRET` | Make one (below) | No |
| `BACKUP_TOKEN` | Make one (below) | No |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Cloudflare Turnstile widget (step 6) | Yes |
| `TURNSTILE_SECRET_KEY` | Cloudflare Turnstile widget (step 6) | **No, server only** |
| `SUBMISSION_HASH_SECRET` | Make one (below) | No |
| `RESEND_API_KEY` | Resend (step 7). Optional: without it emails are only logged | No |
| `EMAIL_FROM` | Sender, e.g. `Darul-Arqam <noreply@your-domain>` (step 7) | No |
| `APP_URL` | The app address, e.g. `https://kda.vercel.app`, for links in admin emails | No |

To make a long random value for `CRON_SECRET`, `BACKUP_TOKEN` and `SUBMISSION_HASH_SECRET` (use a different value for each):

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
2. Name it "KDA enrollment", add the app's domain (for example `kda.vercel.app`, and your own domain if you add one), and choose **Managed** mode.
3. Copy the **Site key** into `NEXT_PUBLIC_TURNSTILE_SITE_KEY` and the **Secret key** into `TURNSTILE_SECRET_KEY` in Vercel, then redeploy.

For local development use Cloudflare's test keys, which always pass: site `1x00000000000000000000AA`, secret `1x0000000000000000000000000000000AA`.

## 7. Email with Resend

Until `RESEND_API_KEY` is set, the app writes each email (to, subject, text) to the server log instead of sending it.

1. Create an account at [resend.com](https://resend.com) and add your domain under **Domains**. Add the DNS records it shows at your domain provider and wait until the domain is **Verified**.
2. Under **API Keys**, create a key with **Sending access** only.
3. In Vercel set `RESEND_API_KEY` to that key and `EMAIL_FROM` to an address on the verified domain, e.g. `Darul-Arqam <noreply@your-domain>`. Set `APP_URL` too, so admin emails link to the student. Redeploy.

Families get a confirmation email after the form; every active admin gets the new-application email.

## 8. Development database (kda-dev)

Local development and testing use a separate Supabase project, **kda-dev**, never the live one.

- `.env.development.local` holds the kda-dev keys and is the only env file on this machine. `npm run dev` reads it; scripts name it with `--env-file=.env.development.local`.
- No live key is kept locally. Keep `.env.local` and `.env.production.local` absent: Next.js loads them automatically, so a live key there could reach a local build or the dev server.
- The Supabase CLI is linked to kda-dev: `npx supabase db push --remote` and `npx supabase gen types ... --remote` change and read kda-dev.
- Migrations reach the **live** project only through the manual GitHub Actions workflow (§10), after the change is tested on kda-dev.

## 9. Vercel: deployments from GitHub (Hobby)

Vercel builds every push through its Git integration. `main` goes to production; every other branch and pull request gets a preview on kda-dev values (§2).

1. Vercel → **Add New → Project** → import `kica-Islam/KDA-Management-System`. Framework: **Next.js**. Leave the build command and output folder as they are. Node 24 comes from `package.json`.
2. Add the environment variables (§2) **before** the first deploy.
3. **Settings → Git**: Production Branch = `main`. Keep **Git Fork Protection** on. A pull request from someone else's fork then deploys only after you authorise it; otherwise it would run with the Preview (kda-dev) keys.
4. **Settings → Deployment Protection**: turn on **Vercel Authentication** with **Standard Protection**, so only you can open preview addresses (they show kda-dev data).
5. Supabase **kda-dev** → **Authentication → URL Configuration** → **Redirect URLs**: add `https://*-<your-vercel-team-slug>.vercel.app/**`, so sign-in links work on previews.
6. **Settings → Cron Jobs**: after the first production deploy, check `/api/cron/keep-alive` and `/api/cron/billing` are listed (they run on production only). On Hobby a job runs once a day at most and within the hour it is set for.

**Hobby only deploys commits authored by you.** Vercel compares the commit author with the GitHub account you sign in to Vercel with. Commits by anyone else (including Dependabot) are blocked, and Vercel's bot comments on the commit. Use one commit email everywhere (§13), and merge pull requests with **Create a merge commit** (§12), so the commit that lands on `main` is authored by you.

**Every pull request** shows two checks from GitHub Actions ("Lint, types and build" and "Database types up to date") and a Vercel preview link. Merge only when both checks are green.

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
