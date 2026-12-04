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

To make a long random value for `CRON_SECRET` and `BACKUP_TOKEN` (use a different value for each):

```
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Never add a `NEXT_PUBLIC_` prefix to the secret key or the tokens. Redeploy after adding or changing a value.

For local development the same names go in `.env.local` (see `.env.example`). `.env.local` is never committed.

## 3. Create the first Super Admin

Run this once, in your own terminal, from the project folder:

```
node --env-file=.env.local scripts/create-super-admin.mts --email <your email> --name "<Your Name>"
```

It prints a temporary password once. Sign in at `/login` with it; the app asks you to choose your own password straight away. Add the other admins from **Settings → Users & Roles**.

The script refuses to run when an active Super Admin already exists.

## 4. Nightly backup to Google Sheets

Follow [`scripts/backup/README.md`](../scripts/backup/README.md). It takes about 10 minutes.

## 5. Check the keep-alive job

`vercel.json` schedules `/api/cron/keep-alive` every two days, so the Supabase project is not paused for inactivity. After the first deploy, open the Vercel project → **Settings → Cron Jobs** and check the job is listed. Vercel sends `CRON_SECRET` with each run; without it the route answers 401.
