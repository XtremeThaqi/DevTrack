-- Called only by an authenticated user's explicit "Add Sofra snapshot" action.
-- The function is an invoker; RLS and ordinary authenticated grants still apply.
create function public.seed_sofra_workspace()
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  v_owner_id uuid := (select auth.uid());
  v_project_id uuid;
begin
  if v_owner_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  insert into public.projects
    (user_id, name, description, repository_url, deadline_at, pinned, source_type)
  values
    (v_owner_id, 'Sofra / Project 02',
     'Private Sofra development workspace. Supplied historical snapshot; no live sync.',
     'https://github.com/XtremeThaqi/praktika-p2-thaqi',
     '2026-12-06 22:59:00+00', true, 'sofra_seed')
  on conflict (user_id) where source_type = 'sofra_seed' do nothing
  returning id into v_project_id;

  if v_project_id is null then
    select id into v_project_id from public.projects
    where user_id = v_owner_id and source_type = 'sofra_seed';
  end if;

  insert into public.development_logs
    (user_id, project_id, title, body, occurred_on, evidence_state, source_key)
  values
    (v_owner_id, v_project_id, 'Day 2 merged',
     'Merged on 11 November 2026.', '2026-11-11', 'merged', 'sofra-day-2')
  on conflict (project_id, source_key) do nothing;

  insert into public.development_logs
    (user_id, project_id, title, body, evidence_state, source_key)
  values
    (v_owner_id, v_project_id, 'Day 3 authentication and authorization',
     'Implemented. PR #3 open and unmerged at last reported update. Review state unknown.',
     'implemented', 'sofra-day-3')
  on conflict (project_id, source_key) do nothing;

  insert into public.project_documents
    (user_id, project_id, title, kind, body_markdown, source_key)
  values
    (v_owner_id, v_project_id, 'Verification snapshot', 'note',
     'Commit d55c1fe includes database test-safety fixes. SQLite: 37 tests passed, 203 assertions. Isolated MariaDB: 37 tests passed, 203 assertions. Final reported GitHub Actions run: three jobs passed. Job names and run timestamp unknown.',
     'sofra-verification')
  on conflict (project_id, source_key) do nothing;

  return v_project_id;
end;
$$;

revoke all on function public.seed_sofra_workspace() from public, anon;
grant execute on function public.seed_sofra_workspace() to authenticated;
