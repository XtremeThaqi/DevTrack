# DevTrack deployment readiness

DevTrack is **deployed** at <https://devtrack-erblin.vercel.app> (Vercel project `dev-track`, team `erblin-thaqi`), and every push to `main` deploys to production. Sections 1–5 record how it got there and the gates it passed; [section 6](#6-production) covers the live deployment, and [section 7](#7-email-custom-smtp-not-set-up-yet) covers email, which still uses Supabase's built-in service. Keep DevTrack separate from the Sofra repository and database. No GitHub synchronization is part of this release.

## 1. Dedicated Supabase project

Create a new DevTrack project in the Supabase Dashboard. From its Connect dialog, copy only the Project URL and **publishable** key into the ignored `.env.local` file:

```ini
NEXT_PUBLIC_SUPABASE_URL=https://<devtrack-project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_<value>
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

Never put a Supabase secret or service-role key in this application. The hosted DevTrack Auth Site URL is `https://devtrack-erblin.vercel.app`. The exact allowed redirects are `https://devtrack-erblin.vercel.app/auth/callback` and `https://devtrack-erblin.vercel.app/auth/callback?next=/auth/update-password`, plus the same two paths on `http://localhost:3000` for local development. `supabase/config.toml` keeps the localhost values, so do not push it to the hosted project. Email/password sign-up and email confirmation are enabled. Use email addresses whose inboxes you can access for registration and recovery verification. Review a full config diff before pushing any local Auth defaults to the hosted project.

## 2. Migrations, only after reviewing the target

The automatic migrations are `001_initial_schema`, `002_row_level_security`, and `004_restrict_trigger_functions`. All three are applied to the dedicated DevTrack project `rrhhiyqmexhqbxyzraie`. The historical `003_optional_sofra_seed` file is under `supabase/optional/`, outside the automatic migration path; it is not in the remote migration ledger. The local CLI is a dev dependency. Do not run `db reset --remote`. It can erase a hosted database.

1. Confirm the new project's reference in the Supabase Dashboard.
2. Authenticate the CLI with `npx supabase login` and link **only** the dedicated DevTrack project with `npx supabase link --project-ref <devtrack-ref>`.
3. Preview with `npx supabase db push --dry-run --remote`. Confirm that the target is DevTrack and only intended schema/security migrations are pending. The current linked project is up to date.
4. Apply with `npx supabase db push --remote --yes` only after the preview is correct and the specific hosted change is authorized. Never enter a database password or access token into source files, chat, or command history.
5. Run all four read-only statements in `supabase/verification/schema_audit.sql` in the **DevTrack** SQL Editor. The CLI `db query` prints only the final result from a multi-statement file, so execute each statement separately if using the CLI. Its table, RLS, constraint, trigger, index, optional-import, and function-grant checks must pass.

To enable the optional Sofra snapshot later, review `supabase/optional/202611130003_optional_sofra_seed.sql` and run that file explicitly in the **DevTrack** SQL Editor. This installs only the invoker function; a user must still choose **Add Sofra snapshot** in Settings to import records. The filename is retained for source history, but optional SQL is not an automatic migration and will not appear in the migration ledger.

For an isolated **local** database, install a Docker-compatible container runtime, then run `npx supabase start` and `npx supabase test db`. The test file `supabase/tests/ownership_rls_test.sql` creates two users inside a rolled-back test transaction and checks isolation, foreign-key ownership, and task movement. Do not run those tests against Sofra or a shared production database.

## 3. Live application gates

- Register and confirm two disposable DevTrack accounts with separate inboxes.
- Verify sign-in, sign-out, session renewal, protected route redirects, reset email delivery and password update.
- Test each saved resource: project create/edit/pin/archive/restore; task create/edit/delete/move; milestone completion; development notes; documents; reports and Markdown export; preferences; dashboard counts.
- Verify persistence after reload and a fresh authenticated browser session.
- Confirm the second account gets 404/denied responses for the first account's project, task updates, and deletion.
- Run `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, and `npm run test:e2e` with `E2E_MODE=live` and two disposable accounts in ignored `.env.e2e.local` (template: `.env.e2e.example`). Build with the Supabase values present before running the live browser suite.
- Review desktop, tablet, and mobile views, keyboard focus, screen-reader names, reduced motion, contrast, form errors, and overflow in account-backed mode.

The preview browser suite and mocked API tests cannot substitute for these live gates. Record the project ref, migration output, and test results outside Git without exposing credentials.
### Verification checkpoint — 13 November 2026

- Hosted Auth Site URL and both local callback URLs match the app. Email/password sign-up and email confirmation are enabled. The hosted minimum password length is 12, matching the app.
- ESLint, strict TypeScript, 33 unit/API tests, and a configured production build pass. Live-mode browser checks: 2 passed (anonymous access and desktop/mobile login accessibility); 7 account or preview checks skipped.
- `.env.e2e.local` is not yet available. Registration confirmation, sign-in/out with real accounts, recovery email completion, saved-data persistence, and direct two-user RLS checks remain unverified.
- Supabase's security advisor reports leaked-password protection disabled. Supabase documents that feature as available on Pro and above; this organization is on Free. Performance advisor findings are informational: five project-owner foreign keys without covering indexes and seven unused indexes on the young database.
- The private GitHub repository and Vercel project have not been created or deployed. Vercel project access for the current connector requires team authorization.

### Verification checkpoint — 11 December 2026 (Phase 1)

Target: the dedicated DevTrack project `rrhhiyqmexhqbxyzraie` only, from `main`. The two test accounts live only in the ignored `.env.e2e.local`; no credentials or addresses are recorded here. **Result: one gate blocked (password reset), so DevTrack remains not cleared for deployment.**

| Gate | Result |
| --- | --- |
| `npm run lint` | Pass |
| `npm run typecheck` | Pass |
| `npm test` | Pass: 74 tests in 12 files (73 existing, plus 1 regression test added for the bug below) |
| `npm run build` with the Supabase values present (`NODE_OPTIONS=--max-old-space-size=4096`) | Pass |
| Live Playwright (`E2E_MODE=live`): `live`, `public-live`, `rls-live` | Pass: 4/4 |
| Protected-route redirects: `/`, `/projects`, `/settings`, project pages, `/auth/update-password` go to `/login?next=…`; every data API returns 401 when signed out | Pass |
| Sign-in: a wrong password shows an error; `?next=` is honoured; `//` external `next` stays internal; a signed-in visit to `/login` goes home | Pass |
| Session renewal: an expired access token is refreshed by the proxy, and the page and API stay authenticated | Pass |
| Sign-out: returns to `/login`, then the API returns 401 and routes redirect | Pass |
| Projects: create (description, stack, status, dates), edit, pin, archive, restore, with every other field preserved | Pass (after the fix below) |
| Tasks: create, edit, move to Verified (sets `completed_at`), delete | Pass |
| Milestones: create, complete, edit, delete; Overview shows 1/1 | Pass |
| Development notes: create with date and evidence state, edit, delete | Pass |
| Documents (architecture and review note): create, edit, delete | Pass |
| Reports: create, edit, delete; Markdown export filename and content are exact | Pass |
| Preferences: display name, density, time zone, reduce motion save and survive a reload | Pass |
| Dashboard and project counts match the saved records | Pass |
| Persistence after a reload and in a fresh signed-in browser session | Pass |
| Account B against account A's data: project page shows "Page unavailable"; project list excludes it; GET of all five project resources → 404; PATCH/DELETE of the project, task, milestone, note, document and report → 404; POST of a task into A's project → 404; A's records unchanged afterwards | Pass |
| Password reset email and password update | **Blocked**: both test accounts use `example.com` addresses. Supabase Auth rejects recovery for them (`400 email_address_invalid`), so no email is sent; the app shows its generic failure message. Re-run with accounts on real inboxes. |

Bug found and fixed: partial updates reset fields the client did not send (commit `e945a0a`). Under Zod 4, `.partial()` still applies `.default()` values. As a result, pinning, archiving or restoring a project cleared its description, stack, status, dates and pin. Editing a project unpinned it. Moving a task cleared its description, sort order and due date. Completing a milestone cleared its description and target date. Partial validation now keeps only the keys that were sent. A unit test and a live Playwright assertion cover this, and the live assertion fails without the fix.

Observation: sign-out calls Supabase `signOut()` with its default global scope, so signing out in one browser ends every session of that account. Confirm this is intended.

Not covered in Phase 1:
- Registration confirmation for new accounts (the existing test accounts were already confirmed).
- The responsive and accessibility review in account-backed mode, beyond the login checks in `public-live`.

### Verification checkpoint — 11 December 2026 (Phase 1, signed-in review)

Target: the dedicated DevTrack project `rrhhiyqmexhqbxyzraie` only, from `main` after merging `feat/overview-timeline` (Activity timeline on project Overview) and `d8ac5d5` (sign-out uses scope `local`, which resolves the global sign-out observation above). No credentials or addresses are recorded here. **Result: every Phase 1 gate passes (the password reset gate passed later the same day; see below).** Deployment itself is still a separate, authorized step.

| Gate | Result |
| --- | --- |
| `npm run lint` | Pass |
| `npm run typecheck` | Pass |
| `npm test` | Pass: 90 tests in 14 files |
| `npm run build` with the Supabase values present | Pass |
| Live Playwright (`E2E_MODE=live`): `live`, `public-live`, `rls-live` | Pass: 4/4 |
| Preview Playwright (build without Supabase values): desktop, tablet, mobile | Pass: 15/15 |
| Signed-in review, desktop 1280px, tablet 768px and mobile 375px: Home, Projects, Settings, update password, not found, and every project section, including the Activity timeline; the mobile navigation drawer; the sign-in page | Pass after the fixes below: axe WCAG 2.1 A/AA plus best practice (including contrast) reports no violations; no horizontal page overflow; every focusable element has a visible focus style and a name |
| Reduced motion: OS setting emulated, and the saved "Reduce nonessential motion" preference | Pass after the fix below |
| Form errors: blank project name, `http://` repository link, blank task title, unknown time zone, short new password | Pass after the fixes below: each shows a specific message inside the open form |
| Password reset email and password update (account B, a confirmed Gmail plus-address) | **Pass**: the reset request was accepted and Supabase recorded the email; the emailed PKCE link opened `/auth/update-password` with a session; a temporary password was set; the old password was rejected and the temporary one signed in; the original password was restored, signs in again, and the temporary one no longer works. No password or link was printed. |
| Live Playwright with the new two-account pair (account A replaced by a dashboard-created, auto-confirmed account) | Pass: 4/4; both accounts sign in |

Notes from the reset run:
- Supabase's built-in email service allows about two auth emails per hour. The two registration confirmations used that up, so the first reset request was refused with `429 over_email_send_rate_limit`, and the app showed "Reset request failed. Please try again later." Configure custom SMTP before launch, or sign-up, confirmation and recovery emails will fail under any real load.
- Signing up again with an address that already has an account resends the confirmation but leaves the old password unchanged. This is Supabase's behaviour, and it is why the first replacement for account A could not sign in.

Fixed during the review, one commit each:
- Form errors: a blank project name did nothing, and server errors appeared behind the open project modal. Errors now show inside the form and clear on the next edit. Validation messages are plain ("Enter a project name.") instead of Zod defaults. An unknown time zone was saved; it is now rejected with a specific message. `Europe/Pristina` (the default, not an IANA name) is still accepted.
- Activity timeline: titles were cut to one line, so most task titles were unreadable on a phone; they now wrap. "Saved · Saved" now reads "Saved · Added".
- Narrow screens: note, document and report rows squeezed their content beside full-height buttons; actions now stack below the content under 500px. Milestone dates no longer break mid-date, and the Overview's right-hand panels line up with the left ones.
- Screen-reader names: Edit, Delete, Markdown, Open and Archive buttons now include the record's title. The milestone toggle says it reopens a completed milestone, and the evidence link says it opens a new tab.
- Landmarks: the desktop top bar is a `header`; the sign-in tab panel role moved off the `form`.
- Mobile navigation: the drawer no longer shows the desktop-only Collapse control, and Sign out has an icon.
- Task board on phones: the saved board now has the "Jump to board column" links that the preview board already had.
- Preferences: saved density and "Reduce nonessential motion" applied only while Settings was open. They now apply on every page, Framer Motion included, and reset on the sign-in screens.

### Verification checkpoint — 11 December 2026 (Phase 2, shared demo)

Target: the dedicated DevTrack project `rrhhiyqmexhqbxyzraie` only. Setup, the hourly reset, pausing and removal are documented in [`docs/DEMO.md`](DEMO.md). No credentials are recorded here.

| Gate | Result |
| --- | --- |
| Migrations `202612110005_demo_account_guard` and `202612110006_demo_workspace_reset`, applied with `supabase db push --remote` after review | Pass: the ledger versions match the files |
| Demo account (`demo@devtrack.example`, created in the dashboard with Auto Confirm) listed in `private.locked_accounts` | Pass |
| Database guard, probed in rolled-back blocks: password, email, email-change request, phone, soft delete and delete of the demo row | Pass: all refused; a sign-in timestamp update is allowed |
| Demo through Supabase Auth with the publishable key: sign-in, refresh, sign-out; password change refused; original password still works | Pass |
| Accounts A and B after both migrations: Supabase sign-in, refresh, metadata update, sign-out; app sign-in, API, sign-out | Pass |
| Try the demo: Home lists the sample projects without a reload; the shell and Settings label the shared demo; the update-password and reset forms refuse the demo; the Sofra import is refused | Pass |
| Two visitors in the demo at once: one signs out, the other stays signed in | Pass |
| No Sofra text on Home, Projects or Settings, for the demo and for account A | Pass |
| `private.reset_demo_workspace()`: owned by `postgres`, empty search path; not executable by `anon`, `authenticated` or `public` | Pass |
| `pg_cron` job `devtrack-demo-reset`: `0 * * * *`, runs as `postgres`, active | Pass |
| Seed (`npm run seed:demo`): 4 projects, 23 tasks in all five columns, 8 milestones, 7 development notes, 6 documents, 2 reports. After a visitor deleted a project, added one and renamed the profile, a second run restored an identical fingerprint. Other accounts' rows and last-change times were unchanged | Pass |
| Reset fail-safe, in rolled-back blocks: no demo listed, two listed, or a listed id that isn't a `devtrack.example` user | Pass: each stops before touching any row |
| `npm run lint`, `npm run typecheck`, `npm test` (104), the build with Supabase values, preview Playwright (15), live Playwright (4) | Pass |
| Signed-in accessibility review of the seeded demo at 1280, 768 and 375px | Pass: no findings |

Bug found and fixed: after signing in, Home showed "Sign in to continue." and no projects until a reload, because the project list was loaded only on the first page (`/login`, where it gets a 401). This affected normal sign-in too (commit `9fea249`). A live-test assertion covers it; it failed before the fix.

Open items:
- Sessions build up for the demo. Each browser that leaves without signing out keeps a session in `auth.sessions`, and the hourly reset does not touch Auth tables. Supabase session time limits need a paid plan. Pruning demo sessions that have been idle for a day would need a change to the reset function.
- Home's "Upcoming deadlines" also lists deadlines that have passed (the demo's completed Portfolio refresh project shows one).

## 4. Private GitHub repository

The local Git history already exists. If automatic creation remains unavailable, create `DevTrack` under `XtremeThaqi` at GitHub → New repository, select **Private**, and leave the README, `.gitignore`, and license initialization options unchecked. Then, from this directory:

```powershell
git remote add origin https://github.com/XtremeThaqi/DevTrack.git
git push -u origin main
```

Before pushing, run `git status --short`, `git check-ignore .env.local .env.e2e.local`, and `git ls-files .env.local .env.e2e.local` (the last command should print nothing). Do not rewrite the existing commits.

## 5. Vercel configuration, after all gates pass

Import the **private DevTrack** GitHub repository as a new Vercel project. Use the Next.js framework preset and the repository root. Set these project environment variables for Production; use distinct values and a dedicated test database for Preview if previews are enabled:

```text
NEXT_PUBLIC_SUPABASE_URL=<dedicated-project-url>
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<dedicated-publishable-key>
NEXT_PUBLIC_APP_URL=https://<final-devtrack-domain>
```

Set the Supabase Authentication Site URL to the final HTTPS DevTrack origin and add `https://<final-devtrack-domain>/auth/callback` as an exact allowed redirect. If preview deployments are used, allow only the necessary preview callback origins and set their `NEXT_PUBLIC_APP_URL` to match. Build again after changing any environment value. Do not add a service-role key to Vercel.

Do **not** create a production deployment until the authentication, persistence, and RLS gates above have recorded passing results. Deployment itself remains a separate authorized step.

## 6. Production

DevTrack runs at <https://devtrack-erblin.vercel.app>. It uses the dedicated DevTrack Supabase project `rrhhiyqmexhqbxyzraie`, and every push to `main` deploys to production.

**Production environment variables** (names only; no values are recorded here):

| Variable | Type | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Plain | The DevTrack project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Plain | The publishable key only, never a secret or service-role key |
| `NEXT_PUBLIC_APP_URL` | Plain | `https://devtrack-erblin.vercel.app`, the base of every email link |
| `DEVTRACK_DEMO_EMAIL`, `DEVTRACK_DEMO_PASSWORD` | Sensitive, Production only | Turn on **Try the demo**; see [`DEMO.md`](DEMO.md) |

Preview and Development deployments have **no** Supabase variables. On 15 December 2026, the Vercel Marketplace Supabase store `supabase-cinnabar-pocket` (a different, paused Supabase project, `hzlzyrlufbortytkajxa`) was disconnected from `dev-track`. While it was suspended, it blocked every deployment with "Resource provisioning failed". The old per-branch preview overrides were removed the same day. A preview therefore builds without persistence and shows the unconfigured state. Point previews at a dedicated test project, never at production, before relying on them.

**GitHub activity is off.** No `GITHUB_TOKEN` is set in any environment, so project pages show "GitHub access not configured" and read nothing from GitHub. The server would use that token to read activity for any repository URL a signed-in user saves, and registration is open. So if GitHub activity is re-enabled, use only a **fine-grained** token limited to **public repositories**, with read-only access. Never use a classic token or one with access to private repositories: anyone who registers could then read their commits and pull requests. Removing the old token from Vercel doesn't revoke it; revoke it at GitHub → Settings → Developer settings.

**Keep-alive.** On the Free plan, Supabase pauses a project after about a week without activity. `vercel.json` registers a daily Vercel cron job (`0 6 * * *`, 06:00 UTC) that calls `GET /api/health`. The route makes one anonymous read of `projects`. The anonymous role has no table privileges, so Postgres answers `42501 permission denied`; that answer proves the database is up and counts as activity. The route returns `{"status":"ok"}` (200) for it, and `{"status":"unavailable"}` (503) for any other error, with no data or error details. The Hobby plan allows one run a day; Vercel may run it at any time within that hour.

### Verification checkpoint — 7 December 2026 (production)

| Gate | Result |
| --- | --- |
| Origin protection on `/api/data/[resource]` and `/api/seed-sofra`: `PATCH /api/data/profiles`, `PATCH /api/data/user_preferences` and `POST /api/seed-sofra`. With the app's own `Origin` and no session, 401. With a foreign `Origin` (`https://evil.example`), 403. With `Sec-Fetch-Site: cross-site` and the app's own origin, 403 | Pass |
| Live Playwright suite against production | Not run: it writes test data to the production database |

### Verification checkpoint — 15 December 2026 (production)

Target: <https://devtrack-erblin.vercel.app>, commit `67d6bc5` on `main`, with the dedicated DevTrack Supabase project `rrhhiyqmexhqbxyzraie`. No credentials or addresses are recorded here.

| # | Gate | Result |
| --- | --- | --- |
| 1 | `DEVTRACK_DEMO_EMAIL` and `DEVTRACK_DEMO_PASSWORD` set in Production only, as sensitive variables | Pass |
| 2 | The disconnected Marketplace store's 7 variables are gone; the Production variables are present | Pass |
| 3 | Production deploys of `a400342` and `67d6bc5` | Pass (the first attempt was blocked by the suspended store; see above) |
| 4 | **Try the demo** on `/login` signs into the seeded demo, with its four sample projects | Pass |
| 5 | The demo can't change its password, in the app ("The shared demo account's password and email can't be changed.") or directly through Supabase Auth with the publishable key; the original password still signs in | Pass |
| 6 | `GET /api/health` returns 200 `{"status":"ok"}` with `Cache-Control: no-store` | Pass, after `67d6bc5` (the first version treated Postgres's `42501` answer as a failure and returned 503) |
| 7 | Vercel cron job registered: `/api/health` at `0 6 * * *` | Pass |
| 8 | Origin protection: own origin 401 when signed out, foreign origin 403, `Sec-Fetch-Site: cross-site` 403 | Pass |
| 9 | Registration with a real inbox: the confirmation email arrives, its link goes to `https://devtrack-erblin.vercel.app/auth/callback` (not localhost), and opening it signs the new account in; Supabase records the address as confirmed | Pass |
| 10 | `npm run lint`, `npm run typecheck`, `npm test` (112 tests) | Pass |

### Security review — 15 December 2026

Scope: the code on `main`, tested on localhost against the dedicated Supabase project `rrhhiyqmexhqbxyzraie`, as the two disposable test accounts. The shared demo was used only to read, through **Try the demo**. Script payloads were saved only to account A and deleted afterwards. No load, brute-force or third-party scanning against production. Already verified before this review, and not repeated: anonymous `42501` on all eight tables, the `private` schema not exposed, `reset_demo_workspace` not callable, account isolation, origin checks.

| Issue | Severity | Status | Verified by |
| --- | --- | --- | --- |
| Stored XSS. All user content, Markdown included, is React text: no `dangerouslySetInnerHTML` and no HTML or Markdown renderer. Links from saved records went to `href` unchecked; the database and API already allowed only `https://` | Low (defense in depth) | Fixed: `safeExternalHref` allows only `http(s)` links, and others are shown as text | `e2e/xss-live.spec.ts` saves 10 payloads in every field of every record type and walks 9 screens: no dialog, no handler attribute, no script URL, no payload element. A negative control with the payload injected as HTML trips the same check. The API (400) and the database (`23514`) refuse `javascript:` and `data:` links. Preview test, and unit tests |
| No Content-Security-Policy or framing protection | Medium | Fixed: a nonce CSP per request, plus `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, COOP; `X-Powered-By` off | `e2e/security-headers.spec.ts`: headers present, every script carries the response's nonce, and no CSP violation in the preview (3 viewports) or in Try the demo, the board and the charts. A negative control shows an injected handler is refused. `next dev` has no violations |
| GitHub fetch (SSRF). The host was already fixed to `api.github.com`; redirects were followed automatically, and a link with credentials or a port was accepted | Low | Fixed: manual redirects, only to `api.github.com`; stricter owner names; credentials, ports, whitespace and backslashes rejected | 30 odd links rejected; every request goes to `/repos/<owner>/<repo>`; off-host redirects refused without the token |
| No per-account record limits. A demo visitor's session can call the Data API directly | Medium | Fixed: the API answers 409, and migration `202612150008` (applied) enforces the same limits in the database. A row inserted for another account is left to RLS (42501), so the limit check can't reveal whether that account is full | Unit tests. Rolled-back dry run on the hosted project: the demo's 21st project and a bulk insert to 301 tasks refused (54000), exactly 300 accepted; updates and deletes unaffected; account A's 101st project refused; A inserting for the demo refused (42501); the reset restores 4p/23t/8m/7l/6d/2r from a full demo; the guard still refuses a password change. Live after applying: the demo's 21st project shows "The shared demo can keep up to 20 projects. Delete one to add another." (409), a direct Data API insert gets 54000, and account A can still create projects |
| Request bodies were read without a size limit; `tasks.sort_order` had no maximum | Low | Fixed: 1 MB (413) and 100,000 | Unit tests |
| Sessions on API routes and server actions | — | Sound | A route inventory test: every non-public route answers 401 to every method without a session |
| Email enumeration and the demo in auth flows | — | Sound; sign-in password capped at 256 | Unit tests: one message per outcome whatever Supabase returns; the demo can't register, reset or update a password |
| A signed-in session could set a new password without the current one or a recent sign-in | Low | Fixed: **Secure password change** is on for the hosted project, and `config.toml` now matches (`secure_password_change = true`). **Require current password** stays off: the app has no current-password field, so with it on, password users could not change their password in the app at all; the reset link (exempt from that check) would be the only way | Read-only `supabase config diff` on 15 December, 22:01 UTC: `auth.email.secure_password_change` remote `true`. Not tested in use: that needs a sign-in more than 24 hours old |
| Leaked password protection off (security advisor) | Low | Open: needs the Pro plan | Supabase advisor |
| `private.locked_accounts` has no RLS | Informational | Fixed: migration `202612150009` (applied) enables RLS with no policies | Rolled-back dry run with RLS on. The guard refused the demo's password change, email change and delete (P0001), and allowed a sign-in timestamp update and an account A update. These tests ran as `postgres`: the session can't switch to GoTrue's role, but the guard runs as its owner either way. The reset restored the sample data, the demo still got its lower limit, and `anon` and `authenticated` reads were refused (42501). The migration ledger lists `202612150008` and `202612150009` |
| Dependencies | — | `npm audit`: 0 vulnerabilities in 575 packages | `npm audit` |

Gates: `npm run lint`, `npm run typecheck`, `npm test` (149 tests in 22 files), the build with and without the Supabase values, preview Playwright (24 passed), live Playwright (10 passed).

Production, after the migrations were applied and `main` was fast-forwarded to `db42651` (deployed 15 December, 20:27 UTC), on <https://devtrack-erblin.vercel.app>. The demo was only read, and the check signed out afterwards.

| Check | Result |
| --- | --- |
| Migration ledger lists `202612150008` and `202612150009`. Applied with `supabase db push --skip-vault` after a `--dry-run` preview; no config was pushed | Pass |
| Database: 6 record limit triggers, `enforce_record_limit` not executable by `anon` or `authenticated`; RLS on `private.locked_accounts` with no policies | Pass |
| Live record limit (app on localhost, hosted database): the demo's 21st project gets 409 "The shared demo can keep up to 20 projects. Delete one to add another."; a direct Data API insert gets `54000`; the 16 test projects were deleted afterwards. Account A can still create and delete a project | Pass |
| Hourly reset at 21:00 UTC with the triggers in place: succeeded, demo at 4p/23t/8m/7l/6d/2r | Pass |
| Headers on `/login`: Content-Security-Policy with a fresh nonce per request (and `upgrade-insecure-requests`), `X-Frame-Options: DENY`, `nosniff`, `strict-origin-when-cross-origin`, Permissions-Policy, COOP, HSTS (from Vercel); no `X-Powered-By` | Pass |
| All 14 scripts on `/login` carry the response's nonce | Pass |
| `/login`, **Try the demo**, Home with the task chart, the board and every project section: 0 CSP violations and 0 other console errors | Pass |
| `GET /api/health`: 200 `{"status":"ok"}`, `Cache-Control: no-store` | Pass |

## 7. Email: custom SMTP not set up yet

Production still sends auth emails (sign-up confirmation, password reset) through Supabase's built-in service, which allows about **two emails per hour** for the whole project. Beyond that, Supabase refuses with `429 over_email_send_rate_limit`, and the app shows its generic failure message. That is enough for a portfolio demo, but not for real sign-ups.

To add custom SMTP later:

1. Pick a transactional email provider (for example Resend, Postmark, Amazon SES or SendGrid). Verify a sending domain with it (SPF and DKIM records), and create SMTP credentials.
2. In the Supabase dashboard for **DevTrack**, open **Authentication → Emails → SMTP Settings** and turn on **Enable custom SMTP**. Enter the sender address and name, host, port (usually 465 or 587), username and password. These credentials live only in Supabase, not in this repository or in Vercel.
3. Open **Authentication → Rate Limits** and raise the email limit to suit the provider's quota.
4. Register a new account on <https://devtrack-erblin.vercel.app> with an inbox you can read. Check that the confirmation email arrives from the new sender and that its link goes to `https://devtrack-erblin.vercel.app/auth/callback`.
