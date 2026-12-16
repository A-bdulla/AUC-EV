-- AUC EV database schema (exported 2026-12-16). Reference copy: tables, constraints, indexes, row-level security policies and functions.

-- TABLES (public schema)

create table public.bookings (
  id uuid not null default gen_random_uuid(),
  booking_ref text not null default ('AUCEV-'::text || lpad(((floor((random() * (900000)::double precision)) + (100000)::double precision))::text, 6, '0'::text)),
  station_id text not null,
  charger_id text not null,
  driver_id uuid not null,
  vehicle_id uuid,
  booked_by uuid,
  date date not null,
  slot text not null,
  status text not null default 'Reserved'::text,
  kwh numeric not null default 25,
  total_egp numeric not null,
  deposit_egp numeric not null default 50,
  balance_paid boolean not null default false,
  balance_method text,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now()
);

create table public.chargers (
  id text not null default ('ch-'::text || substr((gen_random_uuid())::text, 1, 8)),
  station_id text not null,
  connector_type text not null,
  power_kw integer not null,
  price_per_kwh numeric not null,
  online boolean not null default true
);

create table public.ev_models (
  id text not null,
  make text not null,
  model text not null,
  year integer,
  battery_kwh numeric,
  connector_type text not null
);

create table public.listing_plans (
  id text not null,
  name text not null,
  price_egp integer not null,
  description text
);

create table public.notifications (
  id uuid not null default gen_random_uuid(),
  user_id uuid not null,
  station_id text,
  booking_id uuid,
  type text not null,
  message text not null,
  read boolean not null default false,
  created_at timestamp with time zone not null default now()
);

create table public.payments (
  id uuid not null default gen_random_uuid(),
  reference text not null default ('PAY-'::text || upper(substr((gen_random_uuid())::text, 1, 8))),
  booking_id uuid,
  subscription_id uuid,
  station_id text,
  payer_id uuid,
  kind text not null,
  method text not null,
  amount_egp numeric not null,
  platform_fee_egp numeric,
  owner_net_egp numeric,
  created_at timestamp with time zone not null default now()
);

create table public.profiles (
  id uuid not null,
  full_name text not null default ''::text,
  phone text,
  email text,
  role text not null default 'driver'::text,
  created_at timestamp with time zone not null default now()
);

create table public.station_customers (
  id uuid not null default gen_random_uuid(),
  station_id text not null,
  profile_id uuid,
  full_name text not null,
  phone text not null,
  email text,
  vehicle text,
  connector_type text,
  plate text,
  created_by uuid,
  created_at timestamp with time zone not null default now()
);

create table public.station_staff (
  id uuid not null default gen_random_uuid(),
  station_id text not null,
  full_name text not null,
  phone text not null,
  role text not null,
  active boolean not null default true,
  created_at timestamp with time zone not null default now()
);

create table public.stations (
  id text not null default ('st-'::text || substr((gen_random_uuid())::text, 1, 8)),
  owner_id uuid,
  name text not null,
  brand text not null,
  address text not null,
  area text not null,
  lat double precision not null,
  lng double precision not null,
  hours text not null default 'Open 24 hours'::text,
  status text not null default 'active'::text,
  created_at timestamp with time zone not null default now()
);

create table public.subscriptions (
  id uuid not null default gen_random_uuid(),
  station_id text not null,
  plan_id text not null,
  status text not null default 'active'::text,
  monthly_price_egp integer not null,
  started_at date not null default CURRENT_DATE,
  renews_at date not null default (CURRENT_DATE + 30),
  created_at timestamp with time zone not null default now()
);

create table public.vehicles (
  id uuid not null default gen_random_uuid(),
  owner_id uuid not null,
  make text not null,
  model text not null,
  year integer,
  battery_kwh numeric,
  connector_type text not null,
  plate text,
  created_at timestamp with time zone not null default now()
);

create table public.waitlist_entries (
  id uuid not null default gen_random_uuid(),
  station_id text not null,
  charger_id text not null,
  date date not null,
  slot text not null,
  user_id uuid not null,
  status text not null default 'waiting'::text,
  created_at timestamp with time zone not null default now()
);

-- CONSTRAINTS (primary and foreign keys, checks)
alter table profiles add CHECK ((role = ANY (ARRAY['driver'::text, 'owner'::text, 'admin'::text, 'staff'::text])));
alter table profiles add PRIMARY KEY (id);
alter table listing_plans add PRIMARY KEY (id);
alter table stations add CHECK ((status = ANY (ARRAY['pending'::text, 'active'::text, 'suspended'::text])));
alter table stations add PRIMARY KEY (id);
alter table stations add FOREIGN KEY (owner_id) REFERENCES profiles(id) ON DELETE SET NULL;
alter table subscriptions add CHECK ((status = ANY (ARRAY['active'::text, 'past_due'::text, 'cancelled'::text])));
alter table subscriptions add PRIMARY KEY (id);
alter table subscriptions add FOREIGN KEY (station_id) REFERENCES stations(id) ON DELETE CASCADE;
alter table subscriptions add FOREIGN KEY (plan_id) REFERENCES listing_plans(id);
alter table chargers add CHECK ((connector_type = ANY (ARRAY['CCS2'::text, 'Type 2 (AC)'::text, 'CHAdeMO'::text, 'GB/T'::text])));
alter table chargers add PRIMARY KEY (id);
alter table chargers add FOREIGN KEY (station_id) REFERENCES stations(id) ON DELETE CASCADE;
alter table ev_models add CHECK ((connector_type = ANY (ARRAY['CCS2'::text, 'Type 2 (AC)'::text, 'CHAdeMO'::text, 'GB/T'::text])));
alter table ev_models add PRIMARY KEY (id);
alter table vehicles add CHECK ((connector_type = ANY (ARRAY['CCS2'::text, 'Type 2 (AC)'::text, 'CHAdeMO'::text, 'GB/T'::text])));
alter table vehicles add PRIMARY KEY (id);
alter table vehicles add FOREIGN KEY (owner_id) REFERENCES profiles(id) ON DELETE CASCADE;
alter table bookings add CHECK ((slot ~ '^[0-2][0-9]:[0-5][0-9]$'::text));
alter table bookings add CHECK ((status = ANY (ARRAY['Reserved'::text, 'Checked-in'::text, 'Charging'::text, 'Completed'::text, 'No-show – released'::text, 'Cancelled'::text])));
alter table bookings add CHECK ((balance_method = ANY (ARRAY['in_app'::text, 'at_station'::text])));
alter table bookings add PRIMARY KEY (id);
alter table bookings add FOREIGN KEY (station_id) REFERENCES stations(id) ON DELETE CASCADE;
alter table bookings add FOREIGN KEY (charger_id) REFERENCES chargers(id) ON DELETE CASCADE;
alter table bookings add FOREIGN KEY (driver_id) REFERENCES profiles(id) ON DELETE CASCADE;
alter table bookings add FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE SET NULL;
alter table bookings add FOREIGN KEY (booked_by) REFERENCES profiles(id);
alter table waitlist_entries add CHECK ((status = ANY (ARRAY['waiting'::text, 'promoted'::text, 'left'::text])));
alter table waitlist_entries add PRIMARY KEY (id);
alter table waitlist_entries add UNIQUE (charger_id, date, slot, user_id);
alter table waitlist_entries add FOREIGN KEY (station_id) REFERENCES stations(id) ON DELETE CASCADE;
alter table waitlist_entries add FOREIGN KEY (charger_id) REFERENCES chargers(id) ON DELETE CASCADE;
alter table waitlist_entries add FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
alter table payments add CHECK ((kind = ANY (ARRAY['deposit'::text, 'balance'::text, 'subscription'::text])));
alter table payments add CHECK ((method = ANY (ARRAY['card'::text, 'wallet'::text, 'instapay'::text, 'cash'::text, 'bank'::text])));
alter table payments add CHECK ((amount_egp >= (0)::numeric));
alter table payments add PRIMARY KEY (id);
alter table payments add FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE SET NULL;
alter table payments add FOREIGN KEY (subscription_id) REFERENCES subscriptions(id) ON DELETE SET NULL;
alter table payments add FOREIGN KEY (station_id) REFERENCES stations(id) ON DELETE SET NULL;
alter table payments add FOREIGN KEY (payer_id) REFERENCES profiles(id) ON DELETE SET NULL;
alter table station_customers add CHECK ((connector_type = ANY (ARRAY['CCS2'::text, 'Type 2 (AC)'::text, 'CHAdeMO'::text, 'GB/T'::text])));
alter table station_customers add PRIMARY KEY (id);
alter table station_customers add FOREIGN KEY (station_id) REFERENCES stations(id) ON DELETE CASCADE;
alter table station_customers add FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE SET NULL;
alter table station_customers add FOREIGN KEY (created_by) REFERENCES profiles(id);
alter table station_staff add CHECK ((role = ANY (ARRAY['Attendant'::text, 'Manager'::text])));
alter table station_staff add PRIMARY KEY (id);
alter table station_staff add FOREIGN KEY (station_id) REFERENCES stations(id) ON DELETE CASCADE;
alter table notifications add PRIMARY KEY (id);
alter table notifications add FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
alter table notifications add FOREIGN KEY (station_id) REFERENCES stations(id) ON DELETE CASCADE;
alter table notifications add FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE;

-- INDEXES
CREATE UNIQUE INDEX profiles_pkey ON public.profiles USING btree (id);
CREATE UNIQUE INDEX listing_plans_pkey ON public.listing_plans USING btree (id);
CREATE UNIQUE INDEX stations_pkey ON public.stations USING btree (id);
CREATE UNIQUE INDEX subscriptions_pkey ON public.subscriptions USING btree (id);
CREATE UNIQUE INDEX chargers_pkey ON public.chargers USING btree (id);
CREATE UNIQUE INDEX ev_models_pkey ON public.ev_models USING btree (id);
CREATE UNIQUE INDEX vehicles_pkey ON public.vehicles USING btree (id);
CREATE UNIQUE INDEX bookings_pkey ON public.bookings USING btree (id);
CREATE UNIQUE INDEX bookings_no_double_booking ON public.bookings USING btree (charger_id, date, slot) WHERE (status = ANY (ARRAY['Reserved'::text, 'Checked-in'::text, 'Charging'::text]));
CREATE INDEX bookings_station_date ON public.bookings USING btree (station_id, date);
CREATE INDEX bookings_driver ON public.bookings USING btree (driver_id);
CREATE INDEX bookings_date_status_idx ON public.bookings USING btree (date, status);
CREATE UNIQUE INDEX bookings_ref_slot_key ON public.bookings USING btree (booking_ref, charger_id, date, slot);
CREATE UNIQUE INDEX waitlist_entries_pkey ON public.waitlist_entries USING btree (id);
CREATE UNIQUE INDEX waitlist_entries_charger_id_date_slot_user_id_key ON public.waitlist_entries USING btree (charger_id, date, slot, user_id);
CREATE UNIQUE INDEX payments_pkey ON public.payments USING btree (id);
CREATE INDEX payments_created_at_idx ON public.payments USING btree (created_at);
CREATE UNIQUE INDEX station_customers_pkey ON public.station_customers USING btree (id);
CREATE UNIQUE INDEX station_staff_pkey ON public.station_staff USING btree (id);
CREATE UNIQUE INDEX notifications_pkey ON public.notifications USING btree (id);
CREATE INDEX notifications_user ON public.notifications USING btree (user_id, created_at DESC);

-- ROW-LEVEL SECURITY POLICIES
create policy "plans readable" on public.listing_plans for SELECT to public using (true);
create policy "ev models readable" on public.ev_models for SELECT to public using (true);
create policy "stations readable" on public.stations for SELECT to public using (true);
create policy "chargers readable" on public.chargers for SELECT to public using (true);
create policy "admin manages plans" on public.listing_plans for ALL to authenticated using (is_admin()) with check (is_admin());
create policy "profiles readable by signed-in users" on public.profiles for SELECT to authenticated using (true);
create policy "update own profile" on public.profiles for UPDATE to authenticated using (((id = auth.uid()) OR is_admin())) with check (((id = auth.uid()) OR is_admin()));
create policy "owners create walk-in profiles" on public.profiles for INSERT to authenticated with check ((is_owner_role() AND (role = 'driver'::text)));
create policy "owners register stations" on public.stations for INSERT to authenticated with check (((owner_id = auth.uid()) AND is_owner_role()));
create policy "owners edit own stations" on public.stations for UPDATE to authenticated using (((owner_id = auth.uid()) OR is_admin())) with check (((owner_id = auth.uid()) OR is_admin()));
create policy "admin deletes stations" on public.stations for DELETE to authenticated using (is_admin());
create policy "owners manage chargers" on public.chargers for ALL to authenticated using ((owns_station(station_id) OR is_admin())) with check ((owns_station(station_id) OR is_admin()));
create policy "subscriptions visible to owner/admin" on public.subscriptions for SELECT to authenticated using ((owns_station(station_id) OR is_admin()));
create policy "owners subscribe" on public.subscriptions for INSERT to authenticated with check ((owns_station(station_id) OR is_admin()));
create policy "owners change plan" on public.subscriptions for UPDATE to authenticated using ((owns_station(station_id) OR is_admin())) with check ((owns_station(station_id) OR is_admin()));
create policy "vehicles visible" on public.vehicles for SELECT to authenticated using (((owner_id = auth.uid()) OR is_owner_role()));
create policy "vehicles insert" on public.vehicles for INSERT to authenticated with check (((owner_id = auth.uid()) OR is_owner_role()));
create policy "vehicles update" on public.vehicles for UPDATE to authenticated using (((owner_id = auth.uid()) OR is_admin()));
create policy "vehicles delete" on public.vehicles for DELETE to authenticated using (((owner_id = auth.uid()) OR is_admin()));
create policy "bookings visible" on public.bookings for SELECT to authenticated using (((driver_id = auth.uid()) OR owns_station(station_id) OR is_admin()));
create policy "bookings create" on public.bookings for INSERT to authenticated with check (((driver_id = auth.uid()) OR owns_station(station_id) OR is_admin()));
create policy "bookings update" on public.bookings for UPDATE to authenticated using (((driver_id = auth.uid()) OR owns_station(station_id) OR is_admin()));
create policy "waitlist visible" on public.waitlist_entries for SELECT to authenticated using (((user_id = auth.uid()) OR owns_station(station_id) OR is_admin()));
create policy "waitlist join" on public.waitlist_entries for INSERT to authenticated with check ((user_id = auth.uid()));
create policy "waitlist update" on public.waitlist_entries for UPDATE to authenticated using (((user_id = auth.uid()) OR owns_station(station_id) OR is_admin()));
create policy "payments visible" on public.payments for SELECT to authenticated using (((payer_id = auth.uid()) OR owns_station(station_id) OR is_admin()));
create policy "payments create" on public.payments for INSERT to authenticated with check (((payer_id = auth.uid()) OR owns_station(station_id) OR is_admin()));
create policy "customers by station owner" on public.station_customers for ALL to authenticated using ((owns_station(station_id) OR is_admin())) with check ((owns_station(station_id) OR is_admin()));
create policy "staff by station owner" on public.station_staff for ALL to authenticated using ((owns_station(station_id) OR is_admin())) with check ((owns_station(station_id) OR is_admin()));
create policy "own notifications" on public.notifications for SELECT to authenticated using ((user_id = auth.uid()));
create policy "mark own notifications read" on public.notifications for UPDATE to authenticated using ((user_id = auth.uid()));

-- FUNCTIONS
CREATE OR REPLACE FUNCTION public.release_no_show(p_booking uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  b public.bookings; w public.waitlist_entries; v_new uuid;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found then raise exception 'Booking not found'; end if;
  if not (b.driver_id = auth.uid() or public.owns_station(b.station_id) or public.is_admin()) then
    raise exception 'Not allowed';
  end if;
  if b.status not in ('Reserved') then raise exception 'Only reserved bookings can be released'; end if;
  update public.bookings set status = 'No-show – released' where id = b.id;
  select * into w from public.waitlist_entries
    where charger_id = b.charger_id and date = b.date and slot = b.slot and status = 'waiting'
    order by created_at limit 1 for update;
  if found then
    insert into public.bookings (station_id, charger_id, driver_id, booked_by, date, slot, kwh, total_egp, deposit_egp)
    values (b.station_id, b.charger_id, w.user_id, w.user_id, b.date, b.slot, b.kwh, b.total_egp, 0)
    returning id into v_new;
    update public.waitlist_entries set status = 'promoted' where id = w.id;
    insert into public.notifications (user_id, station_id, booking_id, type, message)
    values (w.user_id, b.station_id, v_new, 'waitlist_promoted',
      'Good news: the ' || b.slot || ' slot on ' || b.date || ' is now yours.');
  end if;
  return v_new;
end $function$;

CREATE OR REPLACE FUNCTION public.booked_slots(p_station text, p_date date)
 RETURNS TABLE(charger_id text, slot text, status text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select charger_id, slot, status from public.bookings
  where station_id = p_station and date = p_date and status in ('Reserved','Checked-in','Charging');
$function$;

CREATE OR REPLACE FUNCTION public.pay_booking_balance(p_booking uuid, p_method text)
 RETURNS numeric
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare b public.bookings; v_amount numeric;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found then raise exception 'Booking not found'; end if;
  if not (b.driver_id = auth.uid() or public.owns_station(b.station_id) or public.is_admin()) then raise exception 'Not allowed'; end if;
  if b.status in ('Cancelled', 'No-show – released') then raise exception 'This booking is no longer active'; end if;
  v_amount := greatest(0, coalesce(b.total_egp, 0) - coalesce(b.deposit_egp, 0));
  if not b.balance_paid and v_amount > 0 then
    insert into public.payments (reference, booking_id, station_id, payer_id, kind, method, amount_egp)
    values ('PAY-' || upper(substr(md5(random()::text), 1, 10)), b.id, b.station_id, auth.uid(), 'balance', p_method, v_amount);
  end if;
  update public.bookings set balance_paid = true, status = 'Completed',
    balance_method = case when p_method = 'cash' then 'at_station' else 'in_app' end
  where id = b.id;
  return v_amount;
end $function$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  insert into public.profiles (id, full_name, phone, email, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    new.raw_user_meta_data->>'phone',
    new.email,
    case when new.raw_user_meta_data->>'role' = 'owner' then 'owner' else 'driver' end
  )
  on conflict (id) do nothing;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.protect_profile_role()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.role is distinct from old.role and not public.is_admin() and auth.uid() is not null then
    new.role := old.role;
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.notify_booking_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_owner uuid; v_station text; v_driver text;
begin
  select owner_id, name into v_owner, v_station from public.stations where id = new.station_id;
  select coalesce(nullif(full_name,''), 'A driver') into v_driver from public.profiles where id = new.driver_id;
  if v_owner is null then return new; end if;
  if tg_op = 'INSERT' then
    insert into public.notifications (user_id, station_id, booking_id, type, message)
    values (v_owner, new.station_id, new.id, 'booking_created',
      v_driver || ' booked charger ' || new.charger_id || ' at ' || v_station || ' on ' || new.date || ' ' || new.slot);
  elsif new.status is distinct from old.status then
    insert into public.notifications (user_id, station_id, booking_id, type, message)
    values (v_owner, new.station_id, new.id,
      case new.status when 'Cancelled' then 'booking_cancelled' when 'No-show – released' then 'booking_no_show'
        when 'Checked-in' then 'booking_checked_in' when 'Completed' then 'booking_completed' else 'booking_updated' end,
      v_driver || '''s booking ' || new.booking_ref || ' at ' || v_station || ' is now ' || new.status);
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.notify_station_registered()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  insert into public.notifications (user_id, station_id, type, message)
  select p.id, new.id, 'station_registered', 'New station registered: ' || new.name || ' (' || new.area || ')'
  from public.profiles p where p.role = 'admin';
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$function$;

CREATE OR REPLACE FUNCTION public.is_owner_role()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (select 1 from public.profiles where id = auth.uid() and role in ('owner','admin'));
$function$;

CREATE OR REPLACE FUNCTION public.owns_station(p_station text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (select 1 from public.stations where id = p_station and owner_id = auth.uid());
$function$;

CREATE OR REPLACE FUNCTION public.rls_auto_enable()
 RETURNS event_trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  cmd record;
  tbl name;
BEGIN
  FOR cmd IN
    SELECT *
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table','partitioned table')
  LOOP
     IF cmd.schema_name IS NOT NULL AND cmd.schema_name IN ('public') AND cmd.schema_name NOT IN ('pg_catalog','information_schema') AND cmd.schema_name NOT LIKE 'pg_toast%' AND cmd.schema_name NOT LIKE 'pg_temp%' THEN
      BEGIN
        SELECT c.relname INTO tbl FROM pg_catalog.pg_class c WHERE c.oid = cmd.objid;
        EXECUTE format('alter table if exists %I.%I enable row level security', cmd.schema_name, tbl);
        RAISE LOG 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      EXCEPTION
        WHEN OTHERS THEN
          RAISE LOG 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      END;
     ELSE
        RAISE LOG 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
     END IF;
  END LOOP;
END;
$function$;

CREATE OR REPLACE FUNCTION public.touch_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin new.updated_at := now(); return new; end $function$;

CREATE OR REPLACE FUNCTION public.payments_fill_station()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.station_id is null and new.booking_id is not null then
    select station_id into new.station_id from public.bookings where id = new.booking_id;
  end if;
  if new.station_id is null and new.subscription_id is not null then
    select station_id into new.station_id from public.subscriptions where id = new.subscription_id;
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.release_expired_reservations()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  b public.bookings; w public.waitlist_entries; v_new uuid; n integer := 0; v_start timestamptz;
begin
  for b in
    select * from public.bookings
    where status = 'Reserved'
      and ((date + slot::time) at time zone 'Africa/Cairo') + interval '15 minutes' <= now()
    for update skip locked
  loop
    v_start := (b.date + b.slot::time) at time zone 'Africa/Cairo';
    update public.bookings set status = 'No-show – released' where id = b.id;
    insert into public.notifications (user_id, station_id, booking_id, type, message)
    values (b.driver_id, b.station_id, b.id, 'no_show',
      'Your ' || b.slot || ' reservation on ' || b.date || ' was released after the 15-minute grace period.');
    if v_start + interval '30 minutes' > now() then
      select * into w from public.waitlist_entries
        where charger_id = b.charger_id and date = b.date and slot = b.slot and status = 'waiting'
        order by created_at limit 1 for update;
      if found then
        insert into public.bookings (station_id, charger_id, driver_id, booked_by, date, slot, kwh, total_egp, deposit_egp)
        values (b.station_id, b.charger_id, w.user_id, w.user_id, b.date, b.slot, b.kwh, b.total_egp, 0)
        returning id into v_new;
        update public.waitlist_entries set status = 'promoted' where id = w.id;
        insert into public.notifications (user_id, station_id, booking_id, type, message)
        values (w.user_id, b.station_id, v_new, 'waitlist_promoted',
          'Good news: the ' || b.slot || ' slot on ' || b.date || ' is now yours.');
      end if;
    end if;
    n := n + 1;
  end loop;
  return n;
end $function$;

CREATE OR REPLACE FUNCTION public.network_booked_slots(p_date date)
 RETURNS TABLE(station_id text, charger_id text, slot text, status text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select b.station_id, b.charger_id, b.slot, b.status::text
  from public.bookings b
  where b.date = p_date and b.status in ('Reserved', 'Checked-in', 'Charging')
$function$;

CREATE OR REPLACE FUNCTION public.featured_station_ids()
 RETURNS TABLE(station_id text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select s.station_id from public.subscriptions s
  where s.plan_id = 'premium' and s.status = 'active';
$function$;
