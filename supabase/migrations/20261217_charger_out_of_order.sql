-- Out of order: owners switch a charger off (chargers.online = false); drivers can no longer book it.
create or replace function public.block_booking_on_offline_charger()
returns trigger language plpgsql as $$
begin
  if new.status in ('Reserved','Checked-in','Charging')
     and exists (select 1 from public.chargers c where c.id = new.charger_id and c.online = false) then
    raise exception 'This charger is out of order.' using errcode = 'EV001';
  end if;
  return new;
end $$;

drop trigger if exists bookings_block_offline_charger on public.bookings;
create trigger bookings_block_offline_charger
  before insert on public.bookings
  for each row execute function public.block_booking_on_offline_charger();
