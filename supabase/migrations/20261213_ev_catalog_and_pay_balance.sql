insert into public.ev_models (id, make, model, year, battery_kwh, connector_type)
select v.id, v.make, v.model, v.year, v.battery_kwh, v.connector_type
from (values
('m001','BYD','Dolphin Surf',2026,43.2,'CCS2'),
('m002','BYD','Dolphin',2025,60.4,'CCS2'),
('m003','BYD','Atto 3',2024,60.5,'CCS2'),
('m004','BYD','Sealion 6 EV',2026,71.8,'CCS2'),
('m005','BYD','Sealion 7',2025,82.5,'CCS2'),
('m006','BYD','Seal',2025,82.5,'CCS2'),
('m007','BYD','Han EV',2025,85.4,'CCS2'),
('m008','BYD','Tang EV',2025,108.8,'CCS2'),
('m009','BYD','Seagull (China import)',2025,38.9,'GB/T'),
('m010','BYD','Song Plus EV (China import)',2025,71.8,'GB/T'),
('m011','BYD','Leopard 5',2025,31.8,'GB/T'),
('m012','MG','MG4 Electric',2025,64,'CCS2'),
('m013','MG','ZS EV',2025,51,'CCS2'),
('m014','MG','MG5 Electric',2024,61.1,'CCS2'),
('m015','MG','Marvel R',2024,70,'CCS2'),
('m016','MG','Cyberster',2025,77,'CCS2'),
('m017','Tesla','Model 3',2025,60,'CCS2'),
('m018','Tesla','Model 3 Long Range',2025,78,'CCS2'),
('m019','Tesla','Model Y',2025,62.5,'CCS2'),
('m020','Tesla','Model Y Long Range',2025,78.1,'CCS2'),
('m021','Tesla','Model S',2025,100,'CCS2'),
('m022','Tesla','Model X',2025,100,'CCS2'),
('m023','Hyundai','Ioniq 5',2025,77.4,'CCS2'),
('m024','Hyundai','Ioniq 6',2025,77.4,'CCS2'),
('m025','Hyundai','Kona Electric',2025,65.4,'CCS2'),
('m026','Kia','EV6',2025,77.4,'CCS2'),
('m027','Kia','EV9',2025,99.8,'CCS2'),
('m028','Kia','Niro EV',2024,64.8,'CCS2'),
('m029','Kia','EV5',2025,88,'CCS2'),
('m030','Mercedes-Benz','EQA',2025,70.5,'CCS2'),
('m031','Mercedes-Benz','EQB',2025,70.5,'CCS2'),
('m032','Mercedes-Benz','EQE',2025,90.6,'CCS2'),
('m033','Mercedes-Benz','EQE SUV',2025,90.6,'CCS2'),
('m034','Mercedes-Benz','EQS',2025,108.4,'CCS2'),
('m035','BMW','i3 eDrive40L (China import)',2025,70.3,'GB/T'),
('m036','BMW','i4',2025,83.9,'CCS2'),
('m037','BMW','i5',2025,83.9,'CCS2'),
('m038','BMW','i7',2025,101.7,'CCS2'),
('m039','BMW','iX1',2025,64.7,'CCS2'),
('m040','BMW','iX3',2023,80,'CCS2'),
('m041','BMW','iX',2025,105.2,'CCS2'),
('m042','Audi','Q4 e-tron',2025,82,'CCS2'),
('m043','Audi','Q8 e-tron',2025,114,'CCS2'),
('m044','Audi','e-tron GT',2025,105,'CCS2'),
('m045','Audi','Q6 e-tron',2025,100,'CCS2'),
('m046','Porsche','Taycan',2025,97,'CCS2'),
('m047','Porsche','Macan Electric',2025,100,'CCS2'),
('m048','Volkswagen','ID.4',2025,77,'CCS2'),
('m049','Volkswagen','ID.3',2025,58,'CCS2'),
('m050','Volkswagen','ID.6 (China import)',2025,83.4,'GB/T'),
('m051','Nissan','Leaf',2024,40,'CHAdeMO'),
('m052','Nissan','Leaf e+',2024,62,'CHAdeMO'),
('m053','Peugeot','e-2008',2026,54,'CCS2'),
('m054','Peugeot','e-208',2025,51,'CCS2'),
('m055','Citroen','e-C4',2025,54,'CCS2'),
('m056','Opel','Corsa Electric',2025,51,'CCS2'),
('m057','Renault','Megane E-Tech',2025,60,'CCS2'),
('m058','Renault','Zoe',2024,52,'CCS2'),
('m059','Volvo','EX30',2025,69,'CCS2'),
('m060','Volvo','EX40',2025,82,'CCS2'),
('m061','Volvo','EC40',2025,82,'CCS2'),
('m062','Polestar','Polestar 2',2025,82,'CCS2'),
('m063','Polestar','Polestar 3',2026,111,'CCS2'),
('m064','Polestar','Polestar 4',2026,100,'CCS2'),
('m065','Jaguar','I-Pace',2024,90,'CCS2'),
('m066','Zeekr','001',2025,100,'CCS2'),
('m067','Zeekr','X',2025,66,'CCS2'),
('m068','Zeekr','7X',2025,100,'CCS2'),
('m069','Xpeng','G6',2025,87.5,'CCS2'),
('m070','Xpeng','G9',2026,98,'CCS2'),
('m071','Xpeng','P7',2025,86.2,'CCS2'),
('m072','Avatr','11',2026,90.4,'CCS2'),
('m073','Avatr','12',2026,94.5,'CCS2'),
('m074','Geely','EX2',2026,40.2,'CCS2'),
('m075','Geely','EX5',2025,60.2,'CCS2'),
('m076','Geely','Geometry C',2024,70,'CCS2'),
('m077','Chery','Tiggo 7 EV',2025,65,'GB/T'),
('m078','Chery','eQ7',2025,67,'GB/T'),
('m079','Smart','#1',2026,66,'CCS2'),
('m080','Smart','#3',2026,66,'CCS2'),
('m081','Smart','#5',2026,100,'CCS2'),
('m082','Arcfox','T1',2026,37.2,'GB/T'),
('m083','Dongfeng','Box',2026,42.3,'CCS2'),
('m084','Dongfeng','Voyah Free',2025,106,'CCS2'),
('m085','Chevrolet','Spark EUV',2026,42,'CCS2'),
('m086','Toyota','bZ3X (China import)',2025,58,'GB/T'),
('m087','Toyota','bZ4X',2026,71.4,'CCS2'),
('m088','Hongqi','E-HS9',2025,99,'GB/T'),
('m089','NIO','ES6',2025,100,'GB/T'),
('m090','Leapmotor','C10',2025,69.9,'CCS2'),
('m091','Leapmotor','T03',2025,37.3,'CCS2'),
('m092','GAC','Aion Y Plus',2025,63.2,'CCS2'),
('m093','Deepal','S07',2026,79.97,'CCS2'),
('m094','Lynk & Co','Z10',2026,95,'CCS2'),
('m095','IM','LS6',2026,100,'CCS2'),
('m096','Skywell','ET5',2024,86,'CCS2'),
('m097','Cadillac','Lyriq',2025,102,'CCS2'),
('m098','Genesis','GV60',2025,77.4,'CCS2'),
('m099','Lucid','Air',2025,92,'CCS2')
) as v(id, make, model, year, battery_kwh, connector_type)
where not exists (select 1 from public.ev_models e where lower(e.make) = lower(v.make) and lower(e.model) = lower(v.model));

-- One round trip to settle a booking balance: records the payment and completes the booking.
create or replace function public.pay_booking_balance(p_booking uuid, p_method text)
returns numeric language plpgsql security definer set search_path = public as $$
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
end $$;
revoke execute on function public.pay_booking_balance(uuid, text) from public, anon;
grant execute on function public.pay_booking_balance(uuid, text) to authenticated;

-- Tidy duplicate MG naming after the import
delete from public.ev_models where id = 'm012';
update public.ev_models set model = '4 Electric' where id = 'v2';
update public.ev_models set model = '5 Electric' where id = 'm014';
