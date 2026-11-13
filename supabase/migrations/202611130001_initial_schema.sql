-- DevTrack user-owned records. Apply with the Supabase CLI.
create extension if not exists pgcrypto with schema extensions;

create function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  density text not null default 'compact' check (density in ('compact', 'comfortable')),
  reduce_motion boolean not null default false,
  time_zone text not null default 'Europe/Pristina' check (char_length(time_zone) between 1 and 64),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  description text not null default '' check (char_length(description) <= 300),
  stack text not null default '' check (char_length(stack) <= 200),
  repository_url text check (repository_url is null or (char_length(repository_url) <= 500 and repository_url ~ '^https://[^[:space:]]+$')),
  status text not null default 'Unspecified' check (status in ('Unspecified', 'Active', 'Paused', 'Completed')),
  start_date date,
  deadline_at timestamptz,
  pinned boolean not null default false,
  archived_at timestamptz,
  source_type text not null default 'manual' check (source_type in ('manual', 'sofra_seed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create unique index projects_one_sofra_seed_per_user on public.projects (user_id) where source_type = 'sofra_seed';
create index projects_user_current_idx on public.projects (user_id, archived_at, pinned desc, name);
create index projects_user_deadline_idx on public.projects (user_id, deadline_at) where archived_at is null and deadline_at is not null;

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid not null,
  title text not null check (char_length(trim(title)) between 1 and 160),
  description text not null default '' check (char_length(description) <= 4000),
  column_name text not null default 'Planned' check (column_name in ('Planned', 'In Progress', 'Blocked', 'Verified', 'Deferred')),
  sort_order integer not null default 0 check (sort_order >= 0),
  due_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (project_id, user_id) references public.projects(id, user_id) on delete cascade
);
create index tasks_project_column_idx on public.tasks (user_id, project_id, column_name, sort_order, created_at);
create index tasks_user_completed_idx on public.tasks (user_id, completed_at) where completed_at is not null;

create table public.milestones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid not null,
  title text not null check (char_length(trim(title)) between 1 and 160),
  description text not null default '' check (char_length(description) <= 4000),
  target_date date,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (project_id, user_id) references public.projects(id, user_id) on delete cascade
);
create index milestones_project_target_idx on public.milestones (user_id, project_id, target_date);

create table public.development_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid not null,
  title text not null check (char_length(trim(title)) between 1 and 160),
  body text not null default '' check (char_length(body) <= 12000),
  occurred_on date,
  evidence_state text check (evidence_state is null or evidence_state in ('implemented', 'verified', 'reviewed', 'merged')),
  source_key text check (source_key is null or char_length(source_key) <= 80),
  source_url text check (source_url is null or (char_length(source_url) <= 500 and source_url ~ '^https://[^[:space:]]+$')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (project_id, user_id) references public.projects(id, user_id) on delete cascade,
  unique (project_id, source_key)
);
create index development_logs_project_date_idx on public.development_logs (user_id, project_id, occurred_on desc, created_at desc);

create table public.project_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid not null,
  title text not null check (char_length(trim(title)) between 1 and 160),
  kind text not null default 'note' check (kind in ('note', 'architecture', 'api', 'review')),
  source_key text check (source_key is null or char_length(source_key) <= 80),
  body_markdown text not null default '' check (char_length(body_markdown) <= 100000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (project_id, user_id) references public.projects(id, user_id) on delete cascade,
  unique (project_id, source_key)
);
create index project_documents_project_kind_idx on public.project_documents (user_id, project_id, kind, updated_at desc);

create table public.saved_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid not null,
  title text not null check (char_length(trim(title)) between 1 and 160),
  body_markdown text not null check (char_length(body_markdown) between 1 and 100000),
  source_note text not null default 'User-authored or generated from saved DevTrack records' check (char_length(source_note) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (project_id, user_id) references public.projects(id, user_id) on delete cascade
);
create index saved_reports_project_created_idx on public.saved_reports (user_id, project_id, created_at desc);

create trigger profiles_updated_at before update on public.profiles for each row execute function public.set_updated_at();
create trigger preferences_updated_at before update on public.user_preferences for each row execute function public.set_updated_at();
create trigger projects_updated_at before update on public.projects for each row execute function public.set_updated_at();
create trigger tasks_updated_at before update on public.tasks for each row execute function public.set_updated_at();
create trigger milestones_updated_at before update on public.milestones for each row execute function public.set_updated_at();
create trigger logs_updated_at before update on public.development_logs for each row execute function public.set_updated_at();
create trigger documents_updated_at before update on public.project_documents for each row execute function public.set_updated_at();
create trigger reports_updated_at before update on public.saved_reports for each row execute function public.set_updated_at();

create function public.initialize_devtrack_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id);
  insert into public.user_preferences (user_id) values (new.id);
  return new;
end;
$$;
create trigger devtrack_auth_user_created after insert on auth.users for each row execute function public.initialize_devtrack_user();

revoke all on function public.set_updated_at() from public;
revoke all on function public.initialize_devtrack_user() from public;
