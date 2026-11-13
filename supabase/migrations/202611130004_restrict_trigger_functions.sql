-- Trigger functions are invoked by database triggers, not by API clients.
-- Supabase may grant client roles EXECUTE directly despite a PUBLIC revoke.
revoke all on function public.initialize_devtrack_user() from public, anon, authenticated;
revoke all on function public.set_updated_at() from public, anon, authenticated;
