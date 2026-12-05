# Nightly Google Sheet backup

Every night at 02:00 (Korea time) a Google Apps Script copies every table of the KDA Management System into a private Google Sheet: one tab per table, plus a `_log` tab with the result of each run.

The script never holds the Supabase secret key. It holds only `BACKUP_TOKEN`, which can do one thing: read the backup from `/api/backup/export`.

## What you need

- The app deployed on Vercel, with `BACKUP_TOKEN` set (step 1).
- A Google account that will own the backup. Use the school's account, not a personal one.

## Step 1: Set the token in Vercel

1. Open the Vercel project → **Settings → Environment Variables**.
2. Add `BACKUP_TOKEN` for **Production**. Use a long random value. To make one, run this in a terminal:
   ```
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
3. While you are there, also add `CRON_SECRET` (another random value made the same way). The keep-alive job uses it.
4. Redeploy so the new values take effect.

Keep the token somewhere safe for step 4.

## Step 2: Create the private Sheet

1. Go to [sheets.new](https://sheets.new) while signed in to the school's Google account.
2. Name it **KDA Backup (private)**.
3. Do not share it with anyone who should not see salaries and family details.

## Step 3: Add the script

1. In the Sheet, open **Extensions → Apps Script**.
2. Delete everything in `Code.gs` and paste the contents of [`Code.gs`](Code.gs) from this folder.
3. Show the manifest: **Project Settings** (gear icon) → tick **Show "appsscript.json" manifest file in editor**.
4. Open `appsscript.json` in the editor and replace its contents with [`appsscript.json`](appsscript.json) from this folder.
5. Click **Save** (disk icon).

## Step 4: Add the Script Properties

1. **Project Settings** → **Script Properties** → **Add script property**.
2. Add the two properties:

   | Property | Value |
   |---|---|
   | `BACKUP_URL` | The app's address, e.g. `https://kda-management.vercel.app` (no slash at the end) |
   | `BACKUP_TOKEN` | The same value you set in Vercel in step 1 |

3. Click **Save script properties**.

## Step 5: Run it once and allow access

1. Back in the **Editor**, choose `runBackup` in the function menu at the top and click **Run**.
2. Google asks for permission. Choose the school account, then **Advanced → Go to (project name) → Allow**. The script asks for:
   - access to this one spreadsheet,
   - connecting to an external service (the app),
   - managing its own triggers.
3. When it finishes, the Sheet has a `_log` tab and one tab per table (`settings`, `profiles`, `courses`, …).

If the log says **HTTP 401**, the token in the Script Properties does not match Vercel. If it says **HTTP 404**, check `BACKUP_URL`.

## Step 6: Schedule it nightly

1. Choose `installNightlyTrigger` in the function menu and click **Run**.
2. Check **Triggers** (clock icon) on the left: there is one trigger for `runBackup`, "Day timer, 2am to 3am".

Running `installNightlyTrigger` again is safe; it replaces the old trigger. `removeNightlyTrigger` stops the backup.

## Back up now

From the script editor: open the Sheet → **Extensions → Apps Script** → choose `runBackup` → **Run**.

From the app (**Settings → Backup → Back up now**, Super Admins), once:

1. In the script editor, click **Deploy → New deployment**. Choose the type **Web app**.
2. Set **Execute as: Me** and **Who has access: Anyone**, then **Deploy**. The address works only with the backup token, which the app sends in the request.
3. Copy the **Web app URL** (it ends in `/exec`).
4. In Vercel → **Settings → Environment Variables**, add `BACKUP_TRIGGER_URL` for **Production** with that address, and redeploy.

After you change `Code.gs` later, use **Deploy → Manage deployments → Edit → Version: New version** so the web app runs the new code; the address stays the same.

## Good to know

- **Each run replaces the tabs.** To get an older copy, use **File → Version history → See version history** in the Sheet. Google keeps those versions.
- **When a run fails**, Google emails the script owner, the `_log` tab records the error, and the app stores the last result for **Settings → Backup**. Super Admins also get an in-app notification and an email (switch it in **Settings → Notifications**).
- **Formulas cannot sneak in.** Any text starting with `=`, `+`, `-` or `@` is saved with a leading `'`, so the Sheet never runs it.
- **New tables** are added to the backup in `lib/backup.ts` in the app. The script picks them up automatically.
- **To rotate the token**, change `BACKUP_TOKEN` in Vercel, redeploy, then update the Script Property.
