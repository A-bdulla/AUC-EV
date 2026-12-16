-- Premium listing benefit: drivers can't read subscriptions (RLS), so expose only the ids of stations with an active Premium plan.
create or replace function public.featured_station_ids()
returns table(station_id text)
language sql stable security definer set search_path = public
as $$
  select s.station_id from public.subscriptions s
  where s.plan_id = 'premium' and s.status = 'active';
$$;
revoke all on function public.featured_station_ids() from public;
grant execute on function public.featured_station_ids() to anon, authenticated;
