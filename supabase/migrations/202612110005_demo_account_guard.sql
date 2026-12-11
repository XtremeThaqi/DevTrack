-- Lock listed accounts (the public demo) against credential and identity
-- changes. The demo password is public, so a visitor could call Supabase Auth
-- directly with the publishable key; this guard holds whatever the client.
-- Normal sign-in still works: GoTrue only touches sign-in timestamps then.
-- To remove a locked account later, delete its row here first.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.locked_accounts (
  user_id uuid primary key,
  reason text not null default 'public demo' check (char_length(reason) <= 120),
  created_at timestamptz not null default now()
);
revoke all on table private.locked_accounts from public, anon, authenticated;

create or replace function private.guard_locked_account()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from private.locked_accounts where user_id = old.id) then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if tg_op = 'DELETE' then
    raise exception 'This account is locked and cannot be deleted.'
      using errcode = 'P0001';
  end if;
  if new.encrypted_password is distinct from old.encrypted_password
    or new.email is distinct from old.email
    or new.phone is distinct from old.phone
    or new.deleted_at is distinct from old.deleted_at
    or (coalesce(new.email_change, '') <> ''
        and new.email_change is distinct from old.email_change)
    or (coalesce(new.phone_change, '') <> ''
        and new.phone_change is distinct from old.phone_change)
  then
    raise exception 'This account is locked: its password, email and phone cannot be changed.'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke all on function private.guard_locked_account() from public, anon, authenticated;

drop trigger if exists devtrack_guard_locked_account on auth.users;
create trigger devtrack_guard_locked_account
  before update or delete on auth.users
  for each row execute function private.guard_locked_account();
