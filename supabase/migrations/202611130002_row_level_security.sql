-- Authenticated users own every row; anonymous clients have no table privileges.
alter table public.profiles enable row level security;
alter table public.user_preferences enable row level security;
alter table public.projects enable row level security;
alter table public.tasks enable row level security;
alter table public.milestones enable row level security;
alter table public.development_logs enable row level security;
alter table public.project_documents enable row level security;
alter table public.saved_reports enable row level security;

revoke all on table
  public.profiles,
  public.user_preferences,
  public.projects,
  public.tasks,
  public.milestones,
  public.development_logs,
  public.project_documents,
  public.saved_reports
from anon, authenticated;
grant select, insert, update, delete on table
  public.profiles,
  public.user_preferences,
  public.projects,
  public.tasks,
  public.milestones,
  public.development_logs,
  public.project_documents,
  public.saved_reports
to authenticated;

create policy profiles_select on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy profiles_insert on public.profiles for insert to authenticated with check (id = (select auth.uid()));
create policy profiles_update on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy profiles_delete on public.profiles for delete to authenticated using (id = (select auth.uid()));

create policy user_preferences_select on public.user_preferences for select to authenticated using (user_id = (select auth.uid()));
create policy user_preferences_insert on public.user_preferences for insert to authenticated with check (user_id = (select auth.uid()));
create policy user_preferences_update on public.user_preferences for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy user_preferences_delete on public.user_preferences for delete to authenticated using (user_id = (select auth.uid()));

create policy projects_select on public.projects for select to authenticated using (user_id = (select auth.uid()));
create policy projects_insert on public.projects for insert to authenticated with check (user_id = (select auth.uid()));
create policy projects_update on public.projects for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy projects_delete on public.projects for delete to authenticated using (user_id = (select auth.uid()));

create policy tasks_select on public.tasks for select to authenticated using (user_id = (select auth.uid()));
create policy tasks_insert on public.tasks for insert to authenticated with check (user_id = (select auth.uid()));
create policy tasks_update on public.tasks for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy tasks_delete on public.tasks for delete to authenticated using (user_id = (select auth.uid()));

create policy milestones_select on public.milestones for select to authenticated using (user_id = (select auth.uid()));
create policy milestones_insert on public.milestones for insert to authenticated with check (user_id = (select auth.uid()));
create policy milestones_update on public.milestones for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy milestones_delete on public.milestones for delete to authenticated using (user_id = (select auth.uid()));

create policy development_logs_select on public.development_logs for select to authenticated using (user_id = (select auth.uid()));
create policy development_logs_insert on public.development_logs for insert to authenticated with check (user_id = (select auth.uid()));
create policy development_logs_update on public.development_logs for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy development_logs_delete on public.development_logs for delete to authenticated using (user_id = (select auth.uid()));

create policy project_documents_select on public.project_documents for select to authenticated using (user_id = (select auth.uid()));
create policy project_documents_insert on public.project_documents for insert to authenticated with check (user_id = (select auth.uid()));
create policy project_documents_update on public.project_documents for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy project_documents_delete on public.project_documents for delete to authenticated using (user_id = (select auth.uid()));

create policy saved_reports_select on public.saved_reports for select to authenticated using (user_id = (select auth.uid()));
create policy saved_reports_insert on public.saved_reports for insert to authenticated with check (user_id = (select auth.uid()));
create policy saved_reports_update on public.saved_reports for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy saved_reports_delete on public.saved_reports for delete to authenticated using (user_id = (select auth.uid()));
