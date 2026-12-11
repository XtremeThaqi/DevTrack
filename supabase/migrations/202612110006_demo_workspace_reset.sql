-- Hourly reset of the public demo workspace.
--
-- private.reset_demo_workspace() replaces everything the demo account owns
-- with fixed sample data, in one transaction, so visitors never see a half
-- reset and running it twice gives the same result. It acts only on the single
-- account recorded in private.locked_accounts with reason 'public demo', and
-- does nothing if that account cannot be identified exactly. No Sofra data.
--
-- Run by hand:   select private.reset_demo_workspace();
-- Pause:         select cron.alter_job((select jobid from cron.job where jobname = 'devtrack-demo-reset'), active := false);
-- Resume:        select cron.alter_job((select jobid from cron.job where jobname = 'devtrack-demo-reset'), active := true);
-- Remove:        select cron.unschedule('devtrack-demo-reset');

create extension if not exists pg_cron with schema pg_catalog;

create or replace function private.reset_demo_workspace()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  demo uuid;
  matches integer;
  t timestamptz := date_trunc('minute', now());
  d interval := interval '1 day';
  p1 uuid;
  p2 uuid;
  p3 uuid;
  p4 uuid;
begin
  -- Identify the demo account. Anything other than exactly one locked
  -- 'public demo' account with a devtrack.example address stops the reset
  -- before any row is touched.
  select count(*) into matches
  from private.locked_accounts
  where reason = 'public demo';
  if matches <> 1 then
    raise exception 'Demo reset stopped: expected one public demo account in private.locked_accounts, found %.', matches;
  end if;

  select la.user_id into demo
  from private.locked_accounts la
  join auth.users u on u.id = la.user_id
  where la.reason = 'public demo'
    and u.email like '%@devtrack.example';
  if demo is null then
    raise exception 'Demo reset stopped: the locked demo account does not exist or is not a devtrack.example address.';
  end if;

  -- Remove only the demo account's projects. Tasks, milestones, development
  -- notes, documents and reports belong to a project through the
  -- (project_id, user_id) foreign keys and are removed with it.
  delete from public.projects where user_id = demo;

  insert into public.profiles (id, display_name)
  values (demo, 'Demo visitor')
  on conflict (id) do update set display_name = excluded.display_name;

  insert into public.user_preferences (user_id, density, reduce_motion, time_zone)
  values (demo, 'compact', false, 'Europe/Pristina')
  on conflict (user_id) do update
    set density = excluded.density,
        reduce_motion = excluded.reduce_motion,
        time_zone = excluded.time_zone;

  -- Projects
  insert into public.projects (user_id, name, description, stack, status, start_date, deadline_at, pinned, created_at)
  values (demo, 'Trailhead', 'Plan day hikes with offline maps, elevation profiles and shareable routes.',
          'Next.js · TypeScript · Mapbox GL · Supabase', 'Active', (t - 40 * d)::date, t + 24 * d, true, t - 40 * d)
  returning id into p1;
  insert into public.projects (user_id, name, description, stack, status, start_date, deadline_at, created_at)
  values (demo, 'Ledger Lite', 'A small REST API for shared household budgets with monthly summaries.',
          'Node.js · Fastify · PostgreSQL · Vitest', 'Active', (t - 25 * d)::date, t + 45 * d, t - 25 * d)
  returning id into p2;
  insert into public.projects (user_id, name, description, stack, status, start_date, created_at)
  values (demo, 'Pocket Recipes', 'Offline-first recipe box with shopping lists and step timers.',
          'React Native · Expo · SQLite', 'Paused', (t - 70 * d)::date, t - 70 * d)
  returning id into p3;
  insert into public.projects (user_id, name, description, stack, status, start_date, deadline_at, created_at)
  values (demo, 'Portfolio refresh', 'Rebuild of a personal portfolio with case studies and a blog.',
          'Astro · Tailwind CSS · MDX', 'Completed', (t - 90 * d)::date, t - 20 * d, t - 90 * d)
  returning id into p4;

  -- Tasks: every board column is used in Trailhead, Ledger Lite and Pocket Recipes.
  insert into public.tasks (user_id, project_id, title, description, column_name, sort_order, due_at, completed_at, created_at)
  values
    (demo, p1, 'Share routes with a public link', 'Read-only link; no account needed to view.', 'Planned', 0, t + 10 * d, null, t - 9 * d),
    (demo, p1, 'Export routes as GPX', '', 'Planned', 1, null, null, t - 9 * d),
    (demo, p1, 'Elevation profile chart for each route', 'Use the terrain API; show total ascent and descent.', 'In Progress', 0, t + 4 * d, null, t - 7 * d),
    (demo, p1, 'Cache map tiles for offline use', 'Service worker; cap storage at 100 MB.', 'In Progress', 1, t + 8 * d, null, t - 5 * d),
    (demo, p1, 'Rotate the Mapbox token used in CI', 'Waiting for the team account upgrade so a second token can be issued.', 'Blocked', 0, null, null, t - 4 * d),
    (demo, p1, 'Draw routes by clicking on the map', 'Snap to trails; undo the last point.', 'Verified', 0, null, t - 6 * d, t - 20 * d),
    (demo, p1, 'Sign in with email and password', '', 'Verified', 1, null, t - 12 * d, t - 30 * d),
    (demo, p1, 'Import activities from Strava', 'Revisit after launch.', 'Deferred', 0, null, null, t - 15 * d),
    (demo, p2, 'Monthly summary endpoint', 'Totals per category and member.', 'Planned', 0, t + 14 * d, null, t - 3 * d),
    (demo, p2, 'Split expenses between members', 'Equal, percentage and exact-amount splits.', 'In Progress', 0, t + 6 * d, null, t - 2 * d),
    (demo, p2, 'Choose a currency rates provider', 'The current free tier dropped historical rates; comparing two alternatives.', 'Blocked', 0, null, null, t - 6 * d),
    (demo, p2, 'CRUD endpoints for transactions', '', 'Verified', 0, null, t - 3 * d, t - 18 * d),
    (demo, p2, 'Validate requests with JSON schemas', 'Errors name the field and the rule.', 'Verified', 1, null, t - 8 * d, t - 20 * d),
    (demo, p2, 'CSV import from bank exports', '', 'Deferred', 0, null, null, t - 10 * d),
    (demo, p3, 'Scale ingredients by servings', '', 'Planned', 0, null, null, t - 40 * d),
    (demo, p3, 'Shopping list from selected recipes', 'Merge duplicate ingredients.', 'In Progress', 0, null, null, t - 35 * d),
    (demo, p3, 'Background step timers on iOS', 'Notifications stop when the app is suspended; needs a config plugin.', 'Blocked', 0, null, null, t - 33 * d),
    (demo, p3, 'Recipe list with search', '', 'Verified', 0, null, t - 31 * d, t - 60 * d),
    (demo, p3, 'Import recipes from web pages', '', 'Deferred', 0, null, null, t - 50 * d),
    (demo, p4, 'Case study pages', '', 'Verified', 0, null, t - 30 * d, t - 80 * d),
    (demo, p4, 'Blog with MDX', '', 'Verified', 1, null, t - 25 * d, t - 70 * d),
    (demo, p4, 'Lighthouse score above 95 on mobile', '', 'Verified', 2, null, t - 21 * d, t - 40 * d),
    (demo, p4, 'Dark mode toggle', '', 'Deferred', 0, null, null, t - 40 * d);

  insert into public.milestones (user_id, project_id, title, description, target_date, completed_at, created_at)
  values
    (demo, p1, 'Route drawing MVP', 'Draw, save and reopen a route.', (t - 5 * d)::date, t - 6 * d, t - 40 * d),
    (demo, p1, 'Offline maps beta', 'A saved route works with no connection.', (t + 12 * d)::date, null, t - 40 * d),
    (demo, p1, 'Public launch', '', (t + 24 * d)::date, null, t - 40 * d),
    (demo, p2, 'Transactions API', '', (t - 2 * d)::date, t - 3 * d, t - 25 * d),
    (demo, p2, 'Budget summaries', '', (t + 20 * d)::date, null, t - 25 * d),
    (demo, p3, 'Recipe browser', '', (t - 30 * d)::date, t - 31 * d, t - 70 * d),
    (demo, p3, 'Shopping lists', '', null, null, t - 70 * d),
    (demo, p4, 'Site launch', '', (t - 20 * d)::date, t - 21 * d, t - 90 * d);

  insert into public.development_logs (user_id, project_id, title, body, occurred_on, evidence_state, created_at)
  values
    (demo, p1, 'Tile cache prototype', 'The service worker caches tiles for the visible area at zoom 10–14. A 20 km route uses about 40 MB.', (t - 1 * d)::date, 'implemented', t - 1 * d),
    (demo, p1, 'Route drawing merged', 'Clicking adds a point snapped to the nearest trail. Undo removes the last point.', (t - 6 * d)::date, 'merged', t - 6 * d),
    (demo, p1, 'Email sign-in verified', 'Registration, confirmation, sign-in and sign-out checked on desktop and mobile.', (t - 12 * d)::date, 'verified', t - 12 * d),
    (demo, p2, 'Expense splitting design', 'Splits are stored as basis points so totals always add up to 100%.', t::date, null, t - 2 * interval '1 hour'),
    (demo, p2, 'Transactions endpoints reviewed', 'Review asked for pagination on the list endpoint; added before merging.', (t - 3 * d)::date, 'reviewed', t - 3 * d),
    (demo, p3, 'Search verified on Android and iOS', 'Search matches titles and ingredients, ignoring accents.', (t - 31 * d)::date, 'verified', t - 31 * d),
    (demo, p4, 'Launch checklist complete', 'Redirects, sitemap, analytics and a 404 page are in place.', (t - 21 * d)::date, 'verified', t - 21 * d);

  insert into public.project_documents (user_id, project_id, title, kind, source_key, body_markdown, created_at)
  values
    (demo, p1, 'Offline map architecture', 'architecture', null,
     E'## Components\n\n- **Route editor**: client component; routes are saved as GeoJSON.\n- **Tile cache**: service worker with a 100 MB limit, oldest tiles removed first.\n- **API**: Supabase tables for routes and shares, protected by row level security.\n\n## Decisions\n\n- Store routes as GeoJSON so they can be exported as GPX without conversion loss.',
     t - 30 * d),
    (demo, p1, 'Mentor review: route editor', 'review', null,
     E'- Snapping feels right; show a hint when a click is too far from a trail.\n- Keyboard users need a way to add points: arrow keys plus Enter.\n- Next review after the offline beta.',
     t - 4 * d),
    (demo, p1, 'Checked route drawing on mobile Safari', 'note', 'verification:' || gen_random_uuid()::text,
     E'Drew, saved and reopened a 12-point route on an iPhone. Undo works; pinch zoom does not add points.',
     t - 6 * d),
    (demo, p2, 'Endpoints', 'api', null,
     E'| Method | Path | Purpose |\n| --- | --- | --- |\n| GET | /transactions | List, newest first, 50 per page |\n| POST | /transactions | Create |\n| PATCH | /transactions/:id | Update |\n| DELETE | /transactions/:id | Delete |',
     t - 18 * d),
    (demo, p2, 'Review: validation errors', 'review', null,
     E'Error responses are consistent. Consider returning all field errors at once instead of the first one.',
     t - 2 * d),
    (demo, p3, 'Notification limits on iOS', 'note', null,
     E'Local notifications are delivered while suspended, but JavaScript timers are not. Schedule each step as a notification instead.',
     t - 33 * d);

  insert into public.saved_reports (user_id, project_id, title, body_markdown, source_note, created_at)
  values
    (demo, p1, 'Week 49 progress report',
     E'# Trailhead: week 49\n\n**Done**\n- Route drawing merged and checked on mobile Safari.\n\n**In progress**\n- Offline tile cache (prototype working).\n- Elevation profile chart.\n\n**Blocked**\n- Mapbox token rotation in CI.\n\n**Next**\n- Offline maps beta.',
     'Sample report for the DevTrack demo', t - 2 * d),
    (demo, p2, 'Sprint 3 summary',
     E'# Ledger Lite: sprint 3\n\n- Transactions API complete, with schema validation.\n- Expense splitting started.\n- Currency rates provider still undecided.',
     'Sample report for the DevTrack demo', t - 1 * d);
end;
$$;

revoke all on function private.reset_demo_workspace() from public, anon, authenticated;

-- Every hour, on the hour (UTC). cron.schedule replaces a job of the same name.
select cron.schedule('devtrack-demo-reset', '0 * * * *', 'select private.reset_demo_workspace();');
