-- Tell the station owner when an admin approves, rejects, suspends or reactivates their station.
create or replace function public.notify_station_status_changed()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.owner_id is null or new.status = old.status then return new; end if;
  insert into public.notifications (user_id, station_id, type, message)
  values (new.owner_id, new.id, 'station_status',
    case
      when old.status = 'pending' and new.status = 'active' then new.name || ' was approved and is now live for drivers.'
      when old.status = 'pending' and new.status = 'suspended' then new.name || ' was not approved by AUC EV. Contact the platform team to fix the details and resubmit.'
      when new.status = 'suspended' then new.name || ' was suspended and is hidden from drivers.'
      when new.status = 'active' then new.name || ' was reactivated and is live for drivers.'
      else new.name || ' status changed to ' || new.status || '.'
    end);
  return new;
end $$;

drop trigger if exists stations_status_notify on public.stations;
create trigger stations_status_notify after update of status on public.stations
  for each row execute function public.notify_station_status_changed();
