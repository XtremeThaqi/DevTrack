-- Demo reset, second version: realistic times of day, and idle demo sessions
-- are signed out.
--
-- Replaces private.reset_demo_workspace() from 202612110006; the hourly
-- pg_cron job 'devtrack-demo-reset' calls it by name and needs no change.
--
-- 1. Sample records get spread-out working-hours times (Kosovo time,
--    Europe/Belgrade; PostgreSQL has no Europe/Pristina zone) instead of
--    whole-day offsets from the reset time. Days are still counted back from
--    the reset: from the current day once it is past 18:30, otherwise from
--    the day before, so no record is ever dated in the future. Running the
--    reset twice gives the same result.
-- 2. Before resetting the data, it deletes the demo account's Supabase Auth
--    sessions that have been idle for more than 24 hours. Deleting a session
--    also deletes its refresh tokens (auth.refresh_tokens.session_id is
--    ON DELETE CASCADE). Demo refresh tokens without a session that are idle
--    for more than 24 hours are deleted too. Nothing else in auth is touched.
--
-- Both steps run only after the same checks as before: exactly one
-- 'public demo' account in private.locked_accounts, and it is a
-- devtrack.example user. Otherwise the function stops before touching a row.
--
-- Run by hand:   select private.reset_demo_workspace();
-- Pause:         select cron.alter_job((select jobid from cron.job where jobname = 'devtrack-demo-reset'), active := false);
-- Resume:        select cron.alter_job((select jobid from cron.job where jobname = 'devtrack-demo-reset'), active := true);
-- Remove:        select cron.unschedule('devtrack-demo-reset');

create or replace function private.reset_demo_workspace()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  demo uuid;
  matches integer;
  z constant text := 'Europe/Belgrade';
  t timestamptz := date_trunc('minute', now());
  local_now timestamp;
  day0 timestamp;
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

  -- Sign out demo sessions idle for more than 24 hours. A session's last
  -- activity is the latest of its creation, update, refresh, and its newest
  -- refresh token. refreshed_at is stored without a time zone, in UTC.
  delete from auth.sessions s
  where s.user_id = demo
    and greatest(
          s.created_at,
          s.updated_at,
          s.refreshed_at at time zone 'UTC',
          (select max(r.updated_at) from auth.refresh_tokens r where r.session_id = s.id)
        ) < now() - interval '24 hours';
  delete from auth.refresh_tokens
  where user_id = demo::text
    and session_id is null
    and coalesce(updated_at, created_at) < now() - interval '24 hours';

  -- The newest sample day: today once it is past 18:30 local time, else
  -- yesterday. Every sample time below is at most 18:15 on that day.
  local_now := t at time zone z;
  day0 := date_trunc('day', local_now)
          - case when local_now::time >= time '18:30' then interval '0 days' else interval '1 day' end;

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

  -- Projects. Times are local; "day0 + interval '-40 days 09:40'" is 09:40
  -- local time, 40 days before the newest sample day.
  insert into public.projects (user_id, name, description, stack, status, start_date, deadline_at, pinned, created_at, updated_at)
  values (demo, 'Trailhead', 'Plan day hikes with offline maps, elevation profiles and shareable routes.',
          'Next.js · TypeScript · Mapbox GL · Supabase', 'Active', (day0 - interval '40 days')::date,
          (day0 + interval '24 days 23:59') at time zone z, true,
          (day0 + interval '-40 days 09:40') at time zone z, (day0 + interval '17:52') at time zone z)
  returning id into p1;
  insert into public.projects (user_id, name, description, stack, status, start_date, deadline_at, created_at, updated_at)
  values (demo, 'Ledger Lite', 'A small REST API for shared household budgets with monthly summaries.',
          'Node.js · Fastify · PostgreSQL · Vitest', 'Active', (day0 - interval '25 days')::date,
          (day0 + interval '45 days 23:59') at time zone z,
          (day0 + interval '-25 days 11:05') at time zone z, (day0 + interval '16:48') at time zone z)
  returning id into p2;
  insert into public.projects (user_id, name, description, stack, status, start_date, created_at, updated_at)
  values (demo, 'Pocket Recipes', 'Offline-first recipe box with shopping lists and step timers.',
          'React Native · Expo · SQLite', 'Paused', (day0 - interval '70 days')::date,
          (day0 + interval '-70 days 14:20') at time zone z, (day0 + interval '-31 days 15:10') at time zone z)
  returning id into p3;
  insert into public.projects (user_id, name, description, stack, status, start_date, deadline_at, created_at, updated_at)
  values (demo, 'Portfolio refresh', 'Rebuild of a personal portfolio with case studies and a blog.',
          'Astro · Tailwind CSS · MDX', 'Completed', (day0 - interval '90 days')::date,
          (day0 + interval '-20 days 23:59') at time zone z,
          (day0 + interval '-90 days 10:15') at time zone z, (day0 + interval '-21 days 11:25') at time zone z)
  returning id into p4;

  -- Tasks: every board column is used in Trailhead, Ledger Lite and Pocket Recipes.
  insert into public.tasks (user_id, project_id, title, description, column_name, sort_order, due_at, completed_at, created_at)
  values
    (demo, p1, 'Share routes with a public link', 'Read-only link; no account needed to view.', 'Planned', 0,
     (day0 + interval '10 days 17:00') at time zone z, null, (day0 + interval '-9 days 10:12') at time zone z),
    (demo, p1, 'Export routes as GPX', '', 'Planned', 1,
     null, null, (day0 + interval '-9 days 10:26') at time zone z),
    (demo, p1, 'Elevation profile chart for each route', 'Use the terrain API; show total ascent and descent.', 'In Progress', 0,
     (day0 + interval '4 days 17:00') at time zone z, null, (day0 + interval '-7 days 14:38') at time zone z),
    (demo, p1, 'Cache map tiles for offline use', 'Service worker; cap storage at 100 MB.', 'In Progress', 1,
     (day0 + interval '8 days 17:00') at time zone z, null, (day0 + interval '-5 days 09:47') at time zone z),
    (demo, p1, 'Rotate the Mapbox token used in CI', 'Waiting for the team account upgrade so a second token can be issued.', 'Blocked', 0,
     null, null, (day0 + interval '-4 days 16:05') at time zone z),
    (demo, p1, 'Draw routes by clicking on the map', 'Snap to trails; undo the last point.', 'Verified', 0,
     null, (day0 + interval '-6 days 15:22') at time zone z, (day0 + interval '-20 days 11:34') at time zone z),
    (demo, p1, 'Sign in with email and password', '', 'Verified', 1,
     null, (day0 + interval '-12 days 13:56') at time zone z, (day0 + interval '-30 days 09:18') at time zone z),
    (demo, p1, 'Import activities from Strava', 'Revisit after launch.', 'Deferred', 0,
     null, null, (day0 + interval '-15 days 12:40') at time zone z),
    (demo, p2, 'Monthly summary endpoint', 'Totals per category and member.', 'Planned', 0,
     (day0 + interval '14 days 17:00') at time zone z, null, (day0 + interval '-3 days 10:03') at time zone z),
    (demo, p2, 'Split expenses between members', 'Equal, percentage and exact-amount splits.', 'In Progress', 0,
     (day0 + interval '6 days 17:00') at time zone z, null, (day0 + interval '-2 days 11:27') at time zone z),
    (demo, p2, 'Choose a currency rates provider', 'The current free tier dropped historical rates; comparing two alternatives.', 'Blocked', 0,
     null, null, (day0 + interval '-6 days 14:09') at time zone z),
    (demo, p2, 'CRUD endpoints for transactions', '', 'Verified', 0,
     null, (day0 + interval '-3 days 16:44') at time zone z, (day0 + interval '-18 days 09:52') at time zone z),
    (demo, p2, 'Validate requests with JSON schemas', 'Errors name the field and the rule.', 'Verified', 1,
     null, (day0 + interval '-8 days 12:15') at time zone z, (day0 + interval '-20 days 15:31') at time zone z),
    (demo, p2, 'CSV import from bank exports', '', 'Deferred', 0,
     null, null, (day0 + interval '-10 days 13:48') at time zone z),
    (demo, p3, 'Scale ingredients by servings', '', 'Planned', 0,
     null, null, (day0 + interval '-40 days 10:36') at time zone z),
    (demo, p3, 'Shopping list from selected recipes', 'Merge duplicate ingredients.', 'In Progress', 0,
     null, null, (day0 + interval '-35 days 14:02') at time zone z),
    (demo, p3, 'Background step timers on iOS', 'Notifications stop when the app is suspended; needs a config plugin.', 'Blocked', 0,
     null, null, (day0 + interval '-33 days 11:19') at time zone z),
    (demo, p3, 'Recipe list with search', '', 'Verified', 0,
     null, (day0 + interval '-31 days 15:05') at time zone z, (day0 + interval '-60 days 09:58') at time zone z),
    (demo, p3, 'Import recipes from web pages', '', 'Deferred', 0,
     null, null, (day0 + interval '-50 days 16:23') at time zone z),
    (demo, p4, 'Case study pages', '', 'Verified', 0,
     null, (day0 + interval '-30 days 14:47') at time zone z, (day0 + interval '-80 days 10:30') at time zone z),
    (demo, p4, 'Blog with MDX', '', 'Verified', 1,
     null, (day0 + interval '-25 days 11:12') at time zone z, (day0 + interval '-70 days 13:44') at time zone z),
    (demo, p4, 'Lighthouse score above 95 on mobile', '', 'Verified', 2,
     null, (day0 + interval '-21 days 10:58') at time zone z, (day0 + interval '-40 days 15:16') at time zone z),
    (demo, p4, 'Dark mode toggle', '', 'Deferred', 0,
     null, null, (day0 + interval '-40 days 16:02') at time zone z);

  insert into public.milestones (user_id, project_id, title, description, target_date, completed_at, created_at)
  values
    (demo, p1, 'Route drawing MVP', 'Draw, save and reopen a route.', (day0 - interval '5 days')::date,
     (day0 + interval '-6 days 15:40') at time zone z, (day0 + interval '-40 days 09:55') at time zone z),
    (demo, p1, 'Offline maps beta', 'A saved route works with no connection.', (day0 + interval '12 days')::date,
     null, (day0 + interval '-40 days 10:02') at time zone z),
    (demo, p1, 'Public launch', '', (day0 + interval '24 days')::date,
     null, (day0 + interval '-40 days 10:07') at time zone z),
    (demo, p2, 'Transactions API', '', (day0 - interval '2 days')::date,
     (day0 + interval '-3 days 17:05') at time zone z, (day0 + interval '-25 days 11:20') at time zone z),
    (demo, p2, 'Budget summaries', '', (day0 + interval '20 days')::date,
     null, (day0 + interval '-25 days 11:24') at time zone z),
    (demo, p3, 'Recipe browser', '', (day0 - interval '30 days')::date,
     (day0 + interval '-31 days 15:30') at time zone z, (day0 + interval '-70 days 14:35') at time zone z),
    (demo, p3, 'Shopping lists', '', null,
     null, (day0 + interval '-70 days 14:41') at time zone z),
    (demo, p4, 'Site launch', '', (day0 - interval '20 days')::date,
     (day0 + interval '-21 days 11:20') at time zone z, (day0 + interval '-90 days 10:28') at time zone z);

  insert into public.development_logs (user_id, project_id, title, body, occurred_on, evidence_state, created_at)
  values
    (demo, p1, 'Tile cache prototype', 'The service worker caches tiles for the visible area at zoom 10–14. A 20 km route uses about 40 MB.',
     (day0 - interval '1 day')::date, 'implemented', (day0 + interval '-1 days 17:34') at time zone z),
    (demo, p1, 'Route drawing merged', 'Clicking adds a point snapped to the nearest trail. Undo removes the last point.',
     (day0 - interval '6 days')::date, 'merged', (day0 + interval '-6 days 16:12') at time zone z),
    (demo, p1, 'Email sign-in verified', 'Registration, confirmation, sign-in and sign-out checked on desktop and mobile.',
     (day0 - interval '12 days')::date, 'verified', (day0 + interval '-12 days 14:25') at time zone z),
    (demo, p2, 'Expense splitting design', 'Splits are stored as basis points so totals always add up to 100%.',
     day0::date, null, (day0 + interval '16:40') at time zone z),
    (demo, p2, 'Transactions endpoints reviewed', 'Review asked for pagination on the list endpoint; added before merging.',
     (day0 - interval '3 days')::date, 'reviewed', (day0 + interval '-3 days 15:58') at time zone z),
    (demo, p3, 'Search verified on Android and iOS', 'Search matches titles and ingredients, ignoring accents.',
     (day0 - interval '31 days')::date, 'verified', (day0 + interval '-31 days 15:18') at time zone z),
    (demo, p4, 'Launch checklist complete', 'Redirects, sitemap, analytics and a 404 page are in place.',
     (day0 - interval '21 days')::date, 'verified', (day0 + interval '-21 days 11:05') at time zone z);

  insert into public.project_documents (user_id, project_id, title, kind, source_key, body_markdown, created_at)
  values
    (demo, p1, 'Offline map architecture', 'architecture', null,
     E'## Components\n\n- **Route editor**: client component; routes are saved as GeoJSON.\n- **Tile cache**: service worker with a 100 MB limit, oldest tiles removed first.\n- **API**: Supabase tables for routes and shares, protected by row level security.\n\n## Decisions\n\n- Store routes as GeoJSON so they can be exported as GPX without conversion loss.',
     (day0 + interval '-30 days 11:42') at time zone z),
    (demo, p1, 'Mentor review: route editor', 'review', null,
     E'- Snapping feels right; show a hint when a click is too far from a trail.\n- Keyboard users need a way to add points: arrow keys plus Enter.\n- Next review after the offline beta.',
     (day0 + interval '-4 days 13:30') at time zone z),
    (demo, p1, 'Checked route drawing on mobile Safari', 'note', 'verification:' || gen_random_uuid()::text,
     E'Drew, saved and reopened a 12-point route on an iPhone. Undo works; pinch zoom does not add points.',
     (day0 + interval '-6 days 17:08') at time zone z),
    (demo, p2, 'Endpoints', 'api', null,
     E'| Method | Path | Purpose |\n| --- | --- | --- |\n| GET | /transactions | List, newest first, 50 per page |\n| POST | /transactions | Create |\n| PATCH | /transactions/:id | Update |\n| DELETE | /transactions/:id | Delete |',
     (day0 + interval '-18 days 10:21') at time zone z),
    (demo, p2, 'Review: validation errors', 'review', null,
     E'Error responses are consistent. Consider returning all field errors at once instead of the first one.',
     (day0 + interval '-2 days 15:45') at time zone z),
    (demo, p3, 'Notification limits on iOS', 'note', null,
     E'Local notifications are delivered while suspended, but JavaScript timers are not. Schedule each step as a notification instead.',
     (day0 + interval '-33 days 12:06') at time zone z);

  insert into public.saved_reports (user_id, project_id, title, body_markdown, source_note, created_at)
  values
    (demo, p1, 'Weekly progress report',
     E'# Trailhead: weekly progress\n\n**Done**\n- Route drawing merged and checked on mobile Safari.\n\n**In progress**\n- Offline tile cache (prototype working).\n- Elevation profile chart.\n\n**Blocked**\n- Mapbox token rotation in CI.\n\n**Next**\n- Offline maps beta.',
     'Sample report for the DevTrack demo', (day0 + interval '-2 days 17:15') at time zone z),
    (demo, p2, 'Sprint 3 summary',
     E'# Ledger Lite: sprint 3\n\n- Transactions API complete, with schema validation.\n- Expense splitting started.\n- Currency rates provider still undecided.',
     'Sample report for the DevTrack demo', (day0 + interval '-1 days 16:50') at time zone z);
end;
$$;

revoke all on function private.reset_demo_workspace() from public, anon, authenticated;
