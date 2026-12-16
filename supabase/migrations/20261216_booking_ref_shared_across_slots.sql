-- A multi-slot trip shares one reference across its slot rows; uniqueness is per slot instead.
alter table public.bookings drop constraint if exists bookings_booking_ref_key;
drop index if exists public.bookings_booking_ref_key;
create unique index if not exists bookings_ref_slot_key on public.bookings (booking_ref, charger_id, date, slot);
