-- Rollback for migrations/202612110005_demo_account_guard.sql.
-- Run in the DevTrack SQL Editor only.

-- 1. Emergency stop: removes only the guard trigger. Every account, the demo
--    included, immediately behaves exactly as before the migration.
drop trigger if exists devtrack_guard_locked_account on auth.users;

-- 2. Optional full cleanup, after step 1. Removes the guard function, the list
--    of locked accounts and the private schema (empty apart from these), then
--    removes the ledger row so `supabase db push` would offer the migration again.
-- drop function if exists private.guard_locked_account();
-- drop table if exists private.locked_accounts;
-- drop schema if exists private;
-- delete from supabase_migrations.schema_migrations where version = '202612110005';
