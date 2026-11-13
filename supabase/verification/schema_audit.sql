-- Read-only checks for a dedicated DevTrack Supabase project after migrations.
-- Every boolean in the first two result sets should be true. Do not run this
-- against Sofra or any unrelated database.

with expected(table_name, primary_key, check_count) as (
  values
    ('profiles', 'id', 1),
    ('user_preferences', 'user_id', 2),
    ('projects', 'id', 6),
    ('tasks', 'id', 4),
    ('milestones', 'id', 2),
    ('development_logs', 'id', 5),
    ('project_documents', 'id', 4),
    ('saved_reports', 'id', 3)
)
select e.table_name,
       to_regclass('public.' || e.table_name) is not null as table_present,
       coalesce(c.relrowsecurity, false) as rls_enabled,
       exists (
         select 1 from pg_constraint k
         where k.conrelid = c.oid and k.contype = 'p'
           and pg_get_constraintdef(k.oid) like 'PRIMARY KEY (' || e.primary_key || ')%'
       ) as primary_key_present,
       exists (
         select 1 from information_schema.columns col
         where col.table_schema = 'public' and col.table_name = e.table_name
           and col.column_name = e.primary_key and col.data_type = 'uuid'
       ) as uuid_primary_key,
       (select count(*) >= e.check_count from pg_constraint k
        where k.conrelid = c.oid and k.contype = 'c') as check_constraints_present,
       exists (
         select 1 from information_schema.columns col
         where col.table_schema = 'public' and col.table_name = e.table_name
           and col.column_name = 'updated_at' and col.is_nullable = 'NO'
       ) as timestamp_present,
       exists (
         select 1 from pg_trigger tr
         where tr.tgrelid = c.oid and tr.tgname like '%updated_at'
           and not tr.tgisinternal
       ) as timestamp_trigger_present,
       (
         select count(distinct p.cmd) = 4
         from pg_policies p
         where p.schemaname = 'public' and p.tablename = e.table_name
           and p.cmd in ('SELECT', 'INSERT', 'UPDATE', 'DELETE')
           and 'authenticated' = any(p.roles)
       ) as four_authenticated_policies
from expected e
left join pg_class c on c.oid = to_regclass('public.' || e.table_name)
order by e.table_name;

with children(table_name) as (
  values ('tasks'), ('milestones'), ('development_logs'),
         ('project_documents'), ('saved_reports')
)
select table_name,
       exists (
         select 1 from pg_constraint k
         where k.conrelid = to_regclass('public.' || children.table_name)
           and k.contype = 'f'
           and pg_get_constraintdef(k.oid) like
             'FOREIGN KEY (project_id, user_id) REFERENCES projects(id, user_id)%'
       ) as composite_project_owner_fk
from children;

with expected(index_name) as (
  values ('projects_one_sofra_seed_per_user'),
         ('projects_user_current_idx'), ('projects_user_deadline_idx'),
         ('tasks_project_column_idx'), ('tasks_user_completed_idx'),
         ('milestones_project_target_idx'),
         ('development_logs_project_date_idx'),
         ('project_documents_project_kind_idx'),
         ('saved_reports_project_created_idx')
)
select index_name, to_regclass('public.' || index_name) is not null as index_present
from expected;

select to_regprocedure('public.seed_sofra_workspace()') is not null as optional_seed_function_present;
