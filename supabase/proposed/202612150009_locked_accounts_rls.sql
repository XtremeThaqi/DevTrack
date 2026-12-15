-- Defense in depth: row-level security on private.locked_accounts.
--
-- No policies: no client role may read or change the table. Only the
-- security-definer functions use it (private.guard_locked_account,
-- private.reset_demo_workspace and, once applied,
-- private.enforce_record_limit). They run as the table's owner, postgres,
-- which RLS does not restrict unless it is FORCEd; it is not forced here.
-- The private schema is not exposed to the Data API, and anon and
-- authenticated have no privileges on it, so this changes nothing for
-- clients today: it keeps the table closed if a grant is ever added by
-- mistake.
--
-- Proposed only. Check it in a rolled-back transaction (tmp/dryrun-rls.sql
-- in the review), then move it to supabase/migrations/ to apply.

alter table private.locked_accounts enable row level security;
