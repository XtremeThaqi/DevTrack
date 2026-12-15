-- Per-account record limits.
--
-- Anyone can sign in to the shared demo, and a signed-in session can call the
-- Supabase Data API directly with the publishable key, skipping DevTrack's
-- API. Text lengths are already limited by CHECK constraints; this limits how
-- many rows one account can keep, so one visitor cannot fill the database.
-- Accounts listed in private.locked_accounts (the shared demo) get the lower
-- second number. Keep the numbers in step with src/lib/record-limits.ts.
--
-- Over the limit, an insert fails with SQLSTATE 54000
-- (program_limit_exceeded); DevTrack's API turns that into a 409 message.
-- Rows a client inserts for another account are left to RLS, which refuses
-- them. Updates and deletes are not affected. The hourly demo reset stays well
-- under the demo limits (4 projects, 23 tasks, 8 milestones, 7 notes,
-- 6 documents, 2 reports).

create or replace function private.enforce_record_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  account_limit constant integer := tg_argv[0]::integer;
  demo_limit constant integer := tg_argv[1]::integer;
  max_rows integer;
  current_rows bigint;
begin
  -- A client inserting a row for another account: leave it to RLS, which
  -- refuses it (42501). Counting here would answer first, and tell the caller
  -- whether that other account is at its limit. Without a signed-in caller
  -- (the hourly reset, run by pg_cron), auth.uid() is null and the limit
  -- applies as usual.
  if (select auth.uid()) is not null and new.user_id is distinct from (select auth.uid()) then
    return new;
  end if;
  -- One insert at a time per account and table, so two concurrent requests
  -- cannot both pass the count. Released at the end of the transaction.
  perform pg_advisory_xact_lock(hashtextextended(tg_table_name || ':' || new.user_id::text, 0));
  max_rows := case
    when exists (select 1 from private.locked_accounts where user_id = new.user_id) then demo_limit
    else account_limit
  end;
  execute format('select count(*) from %I.%I where user_id = $1', tg_table_schema, tg_table_name)
    into current_rows
    using new.user_id;
  if current_rows >= max_rows then
    raise exception 'Record limit reached: an account can keep at most % rows in %.', max_rows, tg_table_name
      using errcode = '54000';
  end if;
  return new;
end;
$$;

revoke all on function private.enforce_record_limit() from public, anon, authenticated;

-- Arguments: account limit, shared demo limit.
drop trigger if exists projects_record_limit on public.projects;
create trigger projects_record_limit before insert on public.projects
  for each row execute function private.enforce_record_limit('100', '20');
drop trigger if exists tasks_record_limit on public.tasks;
create trigger tasks_record_limit before insert on public.tasks
  for each row execute function private.enforce_record_limit('5000', '300');
drop trigger if exists milestones_record_limit on public.milestones;
create trigger milestones_record_limit before insert on public.milestones
  for each row execute function private.enforce_record_limit('1000', '100');
drop trigger if exists development_logs_record_limit on public.development_logs;
create trigger development_logs_record_limit before insert on public.development_logs
  for each row execute function private.enforce_record_limit('2000', '100');
drop trigger if exists project_documents_record_limit on public.project_documents;
create trigger project_documents_record_limit before insert on public.project_documents
  for each row execute function private.enforce_record_limit('200', '40');
drop trigger if exists saved_reports_record_limit on public.saved_reports;
create trigger saved_reports_record_limit before insert on public.saved_reports
  for each row execute function private.enforce_record_limit('100', '20');
