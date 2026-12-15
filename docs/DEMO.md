# Shared demo account

`/login` shows **Try the demo** when the server has demo credentials. Visitors land in one shared workspace with sample projects. They can change anything in it, and every change is visible to the next visitor until the hourly reset. The demo contains no Sofra data.

**Production:** the demo is live at <https://devtrack-erblin.vercel.app/login>. `DEVTRACK_DEMO_EMAIL` and `DEVTRACK_DEMO_PASSWORD` are set in the Vercel project's **Production** environment only, as sensitive variables. Preview deployments don't get them, so they show no demo button. The demo never sends email. Registration and password reset do, and production still uses Supabase's built-in email service (about two emails per hour) until custom SMTP is set up; see [`DEPLOYMENT_READINESS.md` § 7](DEPLOYMENT_READINESS.md#7-email-custom-smtp-not-set-up-yet).

## How it is protected

- **Credentials stay on the server.** `DEVTRACK_DEMO_EMAIL` and `DEVTRACK_DEMO_PASSWORD` are read only by the server action behind the button, and never with a `NEXT_PUBLIC_` prefix. The password is not secret, but it is not shipped to browsers either.
- **The database refuses credential changes.** Migration `202612110005_demo_account_guard.sql` adds a trigger on `auth.users`. For accounts listed in `private.locked_accounts`, it refuses password, email and phone changes, email and phone change requests, soft-delete and deletion, whatever client sends them. That includes direct Supabase Auth calls with the publishable key. Sign-in, token refresh and sign-out still work. Other accounts are unaffected.
- **The app explains it first.** The reset form, the update-password page and registration refuse the demo address with a clear message. `/api/account` tells the client it is the demo, so Settings explains the limits and the shell labels the workspace.
- **Visitors can't sign each other out.** Sign-out uses scope `local`, which ends only that browser's session.
- **No Sofra.** The Sofra import is offered only when `DEVTRACK_SOFRA_IMPORT=enabled`, never to the demo, and `/api/seed-sofra` enforces both.

## Setting it up on a DevTrack project

1. In the Supabase dashboard, open **Authentication → Users → Add user**. Enter `demo@devtrack.example` (a reserved domain that never receives email) and a password, and tick **Auto Confirm**.
2. In the **DevTrack** SQL Editor, lock the account with its user id:

   ```sql
   insert into private.locked_accounts (user_id, reason)
   select id, 'public demo' from auth.users
   where id = '<demo user id>' and email = 'demo@devtrack.example';
   ```

3. Add the credentials to `.env.local`, and to the hosting provider's server-side environment (on Vercel: Production only, as sensitive variables):

   ```ini
   DEVTRACK_DEMO_EMAIL=demo@devtrack.example
   DEVTRACK_DEMO_PASSWORD=<demo password>
   ```

   Restart the server. The button appears only when both values are set.

## Sample data and the hourly reset

Migration `202612110006_demo_workspace_reset.sql` adds `private.reset_demo_workspace()` and a `pg_cron` job, `devtrack-demo-reset`, that runs it every hour on the hour (UTC). `202612110007_demo_reset_times_and_sessions.sql` replaces the function with the current version. In one transaction, the function:

1. Finds exactly one account in `private.locked_accounts` with reason `public demo` and a `devtrack.example` address. If there is none, or more than one, it stops before touching any row.
2. Signs out demo sessions idle for more than 24 hours. It deletes the demo's own rows in `auth.sessions` whose last activity (creation, update, refresh or newest refresh token) is older than that. Their refresh tokens go with them, as do demo refresh tokens without a session that are just as old. Active visitors are not signed out, and no other account's sessions are touched.
3. Deletes that account's projects. Their tasks, milestones, notes, documents and reports go with them, and nothing owned by any other account is touched.
4. Resets the demo's display name ("Demo visitor") and preferences.
5. Inserts four sample projects: Trailhead, Ledger Lite, Pocket Recipes and Portfolio refresh. They come with tasks in every board column, milestones, development notes, architecture, API, review and verification documents, and two reports. Days are counted back from the run, so the Activity timeline always looks recent. Each record has its own working-hours time (Kosovo time). The newest sample day is today once it is past 18:30 there, otherwise yesterday, so nothing is dated in the future. Trailhead is pinned, so it is the project the sidebar opens first.

Running it twice gives the same result. Only the database owner can call it; `anon` and `authenticated` cannot.

**Run it by hand** (the CLI must be logged in and linked to the DevTrack project):

```powershell
npm run seed:demo
```

That runs `select private.reset_demo_workspace();` against the linked project. The statement works the same in the DevTrack SQL Editor.

**Pause, resume or remove the hourly job** (one statement each, in the DevTrack SQL Editor):

```sql
select cron.alter_job((select jobid from cron.job where jobname = 'devtrack-demo-reset'), active := false); -- pause
select cron.alter_job((select jobid from cron.job where jobname = 'devtrack-demo-reset'), active := true);  -- resume
select cron.unschedule('devtrack-demo-reset');                                                             -- remove
```

Recent runs and their errors are in `cron.job_run_details`.

## Removing the demo

1. Remove the two `DEVTRACK_DEMO_*` values and restart. The button disappears.
2. Remove the hourly job: `select cron.unschedule('devtrack-demo-reset');`.
3. Unlock the account (`delete from private.locked_accounts where user_id = '<demo user id>';`), then delete the user in the dashboard.

If sign-in ever breaks after the guard migration, `drop trigger if exists devtrack_guard_locked_account on auth.users;` restores the previous behaviour for every account at once. `supabase/optional/remove_demo_account_guard.sql` has the full rollback.
