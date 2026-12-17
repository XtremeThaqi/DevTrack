# Project history

Background on how DevTrack started. None of this is needed to run or use it.

## The preview and the Sofra snapshot

DevTrack began as an interface designed in Superdesign: ten screens around one populated example project, **Sofra**, built from a supplied snapshot of a separate application's development. DevTrack never connected to or changed that application.

That design is still the **preview**, which is what DevTrack shows when no Supabase settings are configured. In the preview:

- the Sofra facts come from the supplied snapshot;
- the other projects are labelled as examples;
- every interaction resets on reload;
- the sign-in screen is a preview, not authentication.

The account-backed mode came later. It added saved projects, tasks, milestones, development notes, documents, reports and preferences on Supabase, and every account starts with an empty project list. The shared demo account uses its own sample projects and never contains Sofra data.

## The optional Sofra import

An account can add the Sofra snapshot as a saved project only when both of these hold:

- `supabase/optional/*sofra_seed.sql` has been installed on the project. It is not a migration, so `supabase db push` does not apply it.
- The server sets `DEVTRACK_SOFRA_IMPORT=enabled`.

Then **Settings** offers "Add Sofra snapshot". It is never offered to the demo account, and `/api/seed-sofra` enforces both conditions. The import runs as the signed-in user under ordinary row-level security and is safe to repeat.

### Data provenance

The import stores only supplied facts:

- Day 2 merged on 11 November 2026.
- Day 3 authentication and authorization were implemented, with PR #3 open and unmerged at the last report.
- Commit [`d55c1fe`](https://github.com/XtremeThaqi/praktika-p2-thaqi/commit/d55c1fea2430aadf038fa34dcab3c58a01a8cb31) in the Sofra repository contains test-safety fixes.
- SQLite and isolated MariaDB each had 37 passing tests and 203 assertions.
- The final reported GitHub Actions run had three passing jobs.
- The deadline was 6 December 2026, 23:59 Europe/Pristina.

Review state, historical task counts, CI timestamps and GitHub activity are not inferred.

## Verification log

[`DEPLOYMENT_READINESS.md`](DEPLOYMENT_READINESS.md) records each verification checkpoint: database and policy audits, live sign-in and password recovery gates, the signed-in accessibility review, and the shared demo's checks.
