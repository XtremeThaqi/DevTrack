# DevTrack

DevTrack is a separate developer project-management frontend. Phase 1 implements the Superdesign prototype in Next.js, TypeScript, Tailwind CSS, Framer Motion, and Recharts. It does not connect authentication, Supabase, GitHub synchronization, or a server-side data store.
Geist Sans and JetBrains Mono are bundled locally for consistent typography.

## Run locally

```powershell
npm ci
npm run dev
```

Open http://localhost:3000. No environment variables or credentials are needed.
The project-level `.npmrc` keeps installation consistent with the lockfile on npm 10.

## Checks

```powershell
npm run lint
npm run typecheck
npm test
npm run build
```

## Screens

| Route | Interface |
| --- | --- |
| `/` | Global Home |
| `/projects` | Project directory, filters, session-only project controls |
| `/projects/sofra` | Sofra overview |
| `/projects/sofra/days` | Development Days |
| `/projects/sofra/board` | Task Board |
| `/projects/sofra/architecture` | API & Architecture |
| `/projects/sofra/tests` | Tests & CI |
| `/projects/sofra/reports` | Mentor Reports |
| `/settings` | Appearance and disconnected integration states |
| `/login` | Sign-in preview; no credentials are sent or stored |

Example projects use the same six project routes and show explicit empty states. New directory projects, edits, board moves, and settings remain in React memory and reset on reload. The report screen downloads a local Markdown snapshot.

## Data boundaries

The factual mock layer is in `src/lib/mock-data.ts`. It preserves the supplied Sofra facts and labels BLINI Restaurant and Personal Portfolio as examples. Unknown historical metrics, task totals, file inventories, endpoint lists, CI run times, and review outcomes are shown as unavailable. The deadline is represented as `2026-12-06T22:59:00Z`, equivalent to 23:59 in Europe/Pristina on 6 December 2026.

The product is deliberately not presented as live or persistent. Phase 2 can introduce a database model, secure authentication, project persistence, and read-only GitHub synchronization after the frontend contract is stable.
