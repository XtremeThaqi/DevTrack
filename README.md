# DevTrack

DevTrack is a separate developer project-management application. It keeps the Phase 1 Superdesign interface and adds an account-backed mode for saved projects, tasks, milestones, development notes, documents, reports, and preferences. It does not modify or connect to the Sofra application.

## Modes

- **Unconfigured preview:** Run without Supabase values to inspect the original ten screens. The Sofra facts are a supplied snapshot, example projects are labeled, and interactions reset on reload. The login screen is a preview, not authentication.
- **Account-backed mode:** Set the three values in `.env.local`, apply migrations to a dedicated Supabase project, then rebuild/restart. The app uses Supabase Auth, server-side session checks and mutations, and owner-only database policies. Each user starts with an empty project directory. The Sofra snapshot can be added explicitly from Settings.

Project Overview can show read-only GitHub activity (recent commits, pull requests with review state, and Actions runs) for a project whose repository URL is on github.com. The server reads it with `GITHUB_TOKEN`, a server-side variable that must never be given a `NEXT_PUBLIC_` prefix; without it the panel says GitHub access is not configured. Nothing is written to GitHub or stored in the database.

## Local setup

```powershell
npm ci
npm run dev
```

Open <http://localhost:3000>. The ignored `.env.local` now contains values for the dedicated DevTrack Supabase project. Restart the app to use account-backed mode. The required settings are:

```text
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

Use a **publishable** Supabase key. Never add a service-role or secret key to a `NEXT_PUBLIC_` variable. Add `http://localhost:3000/auth/callback` and the corresponding production callback URL to the Supabase Auth redirect allowlist. Configure the site's URL and email confirmation settings in the dedicated Supabase project. Keep `.env.local` out of Git.

The project-scoped Supabase CLI is linked to the dedicated DevTrack project. Schema, RLS, and trigger-function privilege migrations `001`, `002`, and `004` are applied. The Sofra helper retains its `003` filename under `supabase/optional/` and is **not** applied by `db push`. See [`docs/DEPLOYMENT_READINESS.md`](docs/DEPLOYMENT_READINESS.md) for the verified database checks and remaining live gates. The SQL RLS regression test has been authored but has **not** run against an isolated local stack.

## Routes and saved features

| Route | Account-backed behavior |
| --- | --- |
| `/` | Saved project and task totals, current task distribution, upcoming deadlines |
| `/projects` | Create, edit, pin, archive, restore, search, filter, sort |
| `/projects/[id]` | Current task metrics, milestone progress, deadline, activity count |
| `/projects/[id]/days` | Create and edit development notes with distinct evidence states |
| `/projects/[id]/board` | Create, edit, delete, search, drag and move tasks by keyboard-accessible selector |
| `/projects/[id]/architecture` | Create and edit project documents |
| `/projects/[id]/tests` | Supplied Sofra verification note when seeded; no live CI data |
| `/projects/[id]/reports` | Save, edit, delete and export Markdown reports; review notes |
| `/settings` | Save profile and preferences; explicitly add the Sofra snapshot |
| `/login` | Supabase email/password registration, sign-in and reset request |
| `/auth/update-password` | Update password after an authenticated recovery link |

The REST handlers under `src/app/api/data/[resource]/route.ts` validate inputs, establish the current user server-side, check project ownership, and filter every query by owner. RLS in PostgreSQL provides the final ownership boundary. No service-role key is used. The optional Sofra import function is not installed on the linked project. If installed later, it runs as the signed-in user under ordinary RLS and is safe to call repeatedly.

## Verification

```powershell
npm run lint
npm run typecheck
npm test
$env:NODE_OPTIONS='--max-old-space-size=4096'; npm run build
npm run test:e2e
```

The Node memory option avoids a Windows webpack heap failure seen during this checkout's build. Run `dev` and `build` from the folder's exact on-disk casing (`C:\Users\ET\Documents\devTrack`): from a miscased path such as `documents\devtrack`, webpack bundles React twice and prerender fails with `Cannot read properties of null (reading 'use')`. A `predev`/`prebuild` check stops early with the correct path. TypeScript, lint, local unit/API boundary tests, the unconfigured production build, and desktop/tablet/mobile preview browser and automated accessibility checks pass. The account-backed Playwright test in `e2e/live.spec.ts` is deliberately skipped until a dedicated Supabase project and two disposable, confirmed users are configured in ignored `.env.e2e.local` (template: `.env.e2e.example`). Build with valid Supabase values before setting `E2E_MODE=live` and running that suite. The remote schema and policy catalog have been verified, and the Supabase security advisor and schema lint report no issues. Live registration, email recovery, and signed-in cross-user integration remain unverified; run them before declaring production readiness.

## Data provenance

The optional Sofra import stores only supplied facts: Day 2 merged on 11 November 2026; Day 3 authentication and authorization implemented with PR #3 open and unmerged at the last report; commit `d55c1fe` contains test-safety fixes; SQLite and isolated MariaDB each had 37 passing tests and 203 assertions; the final reported GitHub Actions run had three passing jobs; the deadline is 6 December 2026, 23:59 Europe/Pristina. Review state, historical task counts, CI timestamps, and GitHub activity are not inferred. Other projects are examples only in the unconfigured preview and are never imported into accounts.
