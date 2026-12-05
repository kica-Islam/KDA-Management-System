# First-time setup

Steps you do once, by hand, outside the code. Do them in this order.

## 1. Supabase: turn off public sign-up

Only admins log in, and Super Admins create them from **Settings → Users & Roles**. Nobody should be able to sign themselves up.

1. Open the Supabase dashboard → your project → **Authentication → Sign In / Providers**.
2. Turn **off** "Allow new users to sign up".
3. Click **Save**.

The app also refuses anyone without an active admin profile, so this is a second lock on the same door.

## 2. Vercel: environment variables

Open the Vercel project → **Settings → Environment Variables** and add these for **Production** (and Preview if you use it):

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
