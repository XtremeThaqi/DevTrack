-- Run with `supabase test db` against an isolated local Supabase stack.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

insert into auth.users (id, email) values
  ('11111111-1111-4111-8111-111111111111', 'devtrack-owner-1@example.invalid'),
  ('22222222-2222-4222-8222-222222222222', 'devtrack-owner-2@example.invalid');

insert into public.projects (id, user_id, name) values
  ('aaaa1111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-111111111111', 'Owner one'),
  ('aaaa2222-2222-4222-8222-222222222222', '22222222-2222-4222-8222-222222222222', 'Owner two');
insert into public.tasks (id, user_id, project_id, title) values
  ('bbbb1111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-111111111111', 'aaaa1111-1111-4111-8111-111111111111', 'Owner one task'),
  ('bbbb2222-2222-4222-8222-222222222222', '22222222-2222-4222-8222-222222222222', 'aaaa2222-2222-4222-8222-222222222222', 'Owner two task');
insert into public.milestones (user_id, project_id, title) values
  ('11111111-1111-4111-8111-111111111111', 'aaaa1111-1111-4111-8111-111111111111', 'Owner one milestone'),
  ('22222222-2222-4222-8222-222222222222', 'aaaa2222-2222-4222-8222-222222222222', 'Owner two milestone');
insert into public.development_logs (user_id, project_id, title) values
  ('11111111-1111-4111-8111-111111111111', 'aaaa1111-1111-4111-8111-111111111111', 'Owner one log'),
  ('22222222-2222-4222-8222-222222222222', 'aaaa2222-2222-4222-8222-222222222222', 'Owner two log');
insert into public.project_documents (user_id, project_id, title) values
  ('11111111-1111-4111-8111-111111111111', 'aaaa1111-1111-4111-8111-111111111111', 'Owner one document'),
  ('22222222-2222-4222-8222-222222222222', 'aaaa2222-2222-4222-8222-222222222222', 'Owner two document');
insert into public.saved_reports (user_id, project_id, title, body_markdown) values
  ('11111111-1111-4111-8111-111111111111', 'aaaa1111-1111-4111-8111-111111111111', 'Owner one report', '# Report'),
  ('22222222-2222-4222-8222-222222222222', 'aaaa2222-2222-4222-8222-222222222222', 'Owner two report', '# Report');

set local role authenticated;
set local request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';

select results_eq('select count(*) from public.profiles where id in (''11111111-1111-4111-8111-111111111111'', ''22222222-2222-4222-8222-222222222222'')', array[1::bigint], 'Profile is owner-only');
select results_eq('select count(*) from public.user_preferences where user_id in (''11111111-1111-4111-8111-111111111111'', ''22222222-2222-4222-8222-222222222222'')', array[1::bigint], 'Preferences are owner-only');
select results_eq('select count(*) from public.projects where id in (''aaaa1111-1111-4111-8111-111111111111'', ''aaaa2222-2222-4222-8222-222222222222'')', array[1::bigint], 'Projects are owner-only');
select results_eq('select count(*) from public.tasks where id in (''bbbb1111-1111-4111-8111-111111111111'', ''bbbb2222-2222-4222-8222-222222222222'')', array[1::bigint], 'Tasks are owner-only');
select results_eq('select count(*) from public.milestones where title like ''Owner % milestone''', array[1::bigint], 'Milestones are owner-only');
select results_eq('select count(*) from public.development_logs where title like ''Owner % log''', array[1::bigint], 'Logs are owner-only');
select results_eq('select count(*) from public.project_documents where title like ''Owner % document''', array[1::bigint], 'Documents are owner-only');
select results_eq('select count(*) from public.saved_reports where title like ''Owner % report''', array[1::bigint], 'Reports are owner-only');

select results_eq(
  $sql$insert into public.projects (id, user_id, name)
    values ('aaaa3333-3333-4333-8333-333333333333', '11111111-1111-4111-8111-111111111111', 'New owned project')
    returning id::text$sql$,
  array['aaaa3333-3333-4333-8333-333333333333'], 'Owner can create a project');
select throws_ok(
  $sql$insert into public.projects (user_id, name)
    values ('22222222-2222-4222-8222-222222222222', 'Forged owner')$sql$,
  '42501', 'Cannot insert for another user');
select is_empty(
  $sql$update public.projects set name = 'Hacked'
    where id = 'aaaa2222-2222-4222-8222-222222222222' returning id$sql$,
  'Cannot update another user project');
select is_empty(
  $sql$delete from public.projects
    where id = 'aaaa2222-2222-4222-8222-222222222222' returning id$sql$,
  'Cannot delete another user project');
select is_empty(
  $sql$update public.tasks set title = 'Hacked'
    where id = 'bbbb2222-2222-4222-8222-222222222222' returning id$sql$,
  'Cannot update another user task');
select throws_ok(
  $sql$insert into public.tasks (user_id, project_id, title)
    values ('11111111-1111-4111-8111-111111111111',
      'aaaa2222-2222-4222-8222-222222222222', 'Cross-user child')$sql$,
  '23503', 'Composite foreign key blocks cross-user child');
select results_eq(
  $sql$update public.tasks set column_name = 'Blocked'
    where id = 'bbbb1111-1111-4111-8111-111111111111'
    returning column_name$sql$,
  array['Blocked'], 'Owner can move own task');

set local role anon;
select throws_ok('select count(*) from public.projects', '42501', 'Anonymous users cannot read projects');
select * from finish();
rollback;
