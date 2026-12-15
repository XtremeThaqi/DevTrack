# DevTrack

DevTrack is a project tracker for developers who need to show their work, not just list it. Each project has:

- a task board;
- milestones;
- day-by-day development notes;
- architecture and API documents;
- verification notes and progress reports;
- an activity timeline that combines all of these with the project's GitHub activity.

It is built for students, bootcamp and apprenticeship developers, and solo developers who report to a mentor, a reviewer or a client. They are the people who get asked "what did you do this week, and how do you know it works?"

**Live demo:** [devtrack-erblin.vercel.app/login](https://devtrack-erblin.vercel.app/login). Click **Try the demo** on the sign-in page to open a shared sample workspace without an account. It resets every hour.

![The DevTrack dashboard in the shared demo: project and task totals, the project list, upcoming deadlines and the task status chart](docs/screenshots/dashboard.png)

![A project's task board in the shared demo, with tasks in the Planned, In Progress, Blocked, Verified and Deferred columns](docs/screenshots/board.png)

## Features

- **Projects:** create, edit, pin, archive and restore projects, with search, filters and sorting. The pinned project opens first, or else the most recently updated one.
- **Four sections per project:** Overview, Board, Notes and Docs. The sidebar lists them on wide screens; on narrow screens they become tabs above the page. Links to the six sections of earlier versions (`/days`, `/tests`, `/architecture`, `/reports`) redirect to the section that now holds their content.
- **Overview:** the project's description, status, stack and deadline, four numbers (tasks, verified tasks, milestones done, notes), milestones with a checkbox to complete them and a "⋯" menu to edit or delete them, and the latest six activity entries, with the rest one click away. Dates read the same everywhere, for example "8 Jan 2027".
- **Board:** five columns (Planned, In Progress, Blocked, Verified, Deferred). A card shows its title, a short description and its due date. Clicking it opens the editor. Cards move by drag and drop, or with the card's "⋯" menu (Move to…, Edit, Delete), which works from the keyboard.
- **Notes:** dev logs with evidence states (implemented, merged, reviewed, verified), verifications and mentor reviews in one list, with a type filter. Each note has the same "⋯" menu.
- **Docs:** architecture and API documents in Markdown, and reports you can save and export as Markdown files.
- **Read-only GitHub activity:** recent commits, pull requests with their review state, and Actions runs for a project's github.com repository. DevTrack never writes to GitHub. It appears only when the server has a `GITHUB_TOKEN`; without one, no GitHub panel is shown.
- **Accounts:** email and password sign-up with confirmation, password reset, and a profile with display preferences (density, reduced motion, time zone).
- **Shared demo:** "Try the demo" on the sign-in page opens a sample workspace that resets every hour.

## Tech stack

| Area | Choice |
| --- | --- |
| App | [Next.js 16](https://nextjs.org/) (App Router, server actions, route handlers), React 19, TypeScript |
| UI | Tailwind CSS 4, Framer Motion, Recharts, Lucide icons |
| Data and auth | [Supabase](https://supabase.com/): PostgreSQL with row-level security, Supabase Auth, `pg_cron` |
| Validation | Zod 4 |
| Tests | Vitest, Playwright, axe-core, pgTAP |

## Architecture highlights

- **Supabase Auth, with sessions checked on the server.**
  - Sign-in, registration, password reset and sign-out run as server actions.
  - Every data request calls `auth.getUser()` on the server before it reads or writes anything.
  - Sign-out uses scope `local`, so it ends only the current browser's session.
- **Row-level security on every table.**
  - Every table has policies that let users see and change only their own rows.
  - Tasks, milestones, notes, documents and reports point to their project through a combined `(project_id, user_id)` foreign key. So a hand-written request can't attach a record to someone else's project.
  - Deleting a project also deletes its records.
- **Server-side ownership checks as well.** The data API is in `src/app/api/data/[resource]/route.ts`.
  - It filters every query by the signed-in user.
  - Before it reads or writes a project's records, it checks that the project belongs to that user.
  - It refuses writes that come from another site.
  - Row-level security is the final boundary underneath.
- **No privileged keys in the app.** The app uses only Supabase's publishable key and has no service-role key. So a bug in the app can't get around row-level security.
- **Zod validation of every write.** Every create and update is checked against a Zod schema for its table (`src/lib/data-schema.ts`). Unknown fields, the owner column and invalid values are rejected with an error message.
- **A locked demo account.**
  - The demo account's email and password are environment variables that only the server reads.
  - A database trigger on `auth.users` protects the accounts listed in `private.locked_accounts`. It refuses changes to their password, email and phone, and refuses deleting them, whichever client sends the request.
  - Other accounts are unaffected.
  - `private.locked_accounts` has row-level security with no policies (migration `202612150009`), so no client role can read it even if a grant is added by mistake.
- **An hourly reset with `pg_cron`.** A `pg_cron` job rebuilds the demo workspace every hour inside the database, so no secret key is needed anywhere.
  - The reset acts only on the single locked demo account. If it can't identify that account exactly, it stops before changing any row.
  - It also signs out demo sessions that have been idle for more than 24 hours.
  - Setup, pausing and removal are described in [`docs/DEMO.md`](docs/DEMO.md).
- **GitHub tokens stay on the server.** The optional `GITHUB_TOKEN` is read only by a server route, which returns read-only repository activity.
  - The route requests only `https://api.github.com/repos/<owner>/<repo>/…`, with the owner and repository parsed from a `github.com` link.
  - It follows a redirect only if it stays on `api.github.com`, so the token is never sent anywhere else.
- **User content is shown as text.** Titles, descriptions, notes, documents and reports (Markdown included) are rendered as plain React text, never as HTML. Links from saved records are shown only if they are `http(s)` URLs.
- **Security headers.**
  - Every response carries a Content-Security-Policy with a fresh nonce per request (`src/proxy.ts`, `src/lib/security-headers.ts`). Scripts need the nonce, and the page connects only to its own origin, because Supabase and GitHub are called by the server.
  - The other headers are `X-Frame-Options: DENY`, `frame-ancestors 'none'`, `nosniff`, `strict-origin-when-cross-origin` and a minimal Permissions-Policy. `X-Powered-By` is off.
- **Functions next to the database.** `vercel.json` runs the server functions in Frankfurt (`fra1`), the same region as the Supabase project (`eu-central-1`), so each API request reaches the database without crossing the Atlantic. The Hobby plan allows one function region.
- **Record limits.** An account can keep 100 projects, 5,000 tasks and 200 documents, among other limits. The shared demo has lower limits. The data API checks them first, for a clear message (`src/lib/record-limits.ts`). A database trigger enforces them for every insert, including direct Data API calls (migration `202612150008`). Request bodies are limited to 1 MB.

## Tests

| Suite | Command | What it covers |
| --- | --- | --- |
| Unit and API | `npm test` | Vitest tests of the validation schemas, the data API's ownership and error handling, the auth actions (including what the demo account is refused), the timeline, GitHub parsing, and helper functions |
| Preview browser tests | `npm run test:e2e` | Playwright on desktop, tablet and mobile, without Supabase: navigation, keyboard use, focus and the preview screens |
| Accessibility | included in `npm run test:e2e` | axe-core checks for WCAG 2.1 A and AA on the key screens, at all three screen sizes |
| Live browser tests | `E2E_MODE=live npx playwright test` | Playwright against a real Supabase project with two disposable accounts: saved work across sessions, isolation between accounts, row-level security, anonymous access and loading states |
| Database policies | `npx supabase test db` | pgTAP tests of ownership and row-level security (`supabase/tests/`), run against an isolated local Supabase stack |

The live tests need two things:
- a build made with your Supabase settings (run `npm run build` once `.env.local` is filled in);
- two confirmed test accounts in `.env.e2e.local`, following the template [`.env.e2e.example`](.env.e2e.example).

Use disposable accounts only.

## Local setup

You need Node.js 20.9 or later, and npm. DevTrack is tested on Node 22.

```bash
npm ci
npm run dev
```

Open <http://localhost:3000>. Without Supabase settings, DevTrack runs as a **preview**:
- it shows a bundled sample snapshot with example projects;
- changes last only until you reload;
- the sign-in screen isn't real authentication.

### Connect Supabase

1. Create a Supabase project just for DevTrack.
2. Apply the database migrations with the Supabase CLI:

   ```bash
   npx supabase login
   npx supabase link --project-ref <your-project-ref>
   npx supabase db push
   ```

   The migrations also create the demo account guard and the hourly demo reset job. If you don't set up a demo account, the job fails safely every hour without changing anything. To remove it, run `select cron.unschedule('devtrack-demo-reset');` in the SQL Editor.
3. In **Authentication → URL Configuration**, add `http://localhost:3000/auth/callback` to the redirect URLs, and your production callback URL once you have one.
4. Copy `.env.example` to `.env.local` and fill in:

   ```ini
   NEXT_PUBLIC_SUPABASE_URL=https://<your-project-ref>.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable key>
   NEXT_PUBLIC_APP_URL=http://localhost:3000
   ```

   Use the **publishable** key. Never put a service-role or secret key in a `NEXT_PUBLIC_` variable, and never commit `.env.local`.
5. Restart `npm run dev`.

Optional settings, all read only by the server (see [`.env.example`](.env.example)):

- `GITHUB_TOKEN` (optional): shows repository activity on project overviews. The server reads activity for any repository link a signed-in user saves, so if you set it, use a **fine-grained**, read-only token limited to **public repositories**. Never use a classic token or one with access to private repositories.
- `DEVTRACK_DEMO_EMAIL` and `DEVTRACK_DEMO_PASSWORD`: the shared demo account behind "Try the demo". Create and lock the account first, as described in [`docs/DEMO.md`](docs/DEMO.md).

### Checks

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
```

On Windows, if the build runs out of memory, run `$env:NODE_OPTIONS='--max-old-space-size=4096'` in PowerShell before `npm run build`.

### Windows: use the folder's exact casing

Run `npm run dev` and `npm run build` from a path whose letter casing matches the folder on disk. For example, use `C:\Users\you\Documents\devTrack`, not `documents\devtrack`.

Windows ignores letter case in paths, but webpack doesn't. From a miscased path, Next.js bundles React twice, and the production prerender fails with `Cannot read properties of null (reading 'use')`. The `predev` and `prebuild` scripts check the casing and stop early, showing the correct path.

## Further reading

- [`docs/DEMO.md`](docs/DEMO.md): the shared demo account, how it's protected, and the hourly reset.
- [`docs/DEPLOYMENT_READINESS.md`](docs/DEPLOYMENT_READINESS.md): the verification log, covering database checks, live sign-in and password recovery checks, and accessibility review results.
- [`docs/PROJECT_HISTORY.md`](docs/PROJECT_HISTORY.md): where the preview came from, and the optional imported snapshot.
