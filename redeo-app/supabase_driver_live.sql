-- Live ride tracking for passengers + "driver started" notification.
-- Run once in the Supabase SQL editor of the Redeo project.

create or replace function public.get_driver_live(p_trip_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
declare uid uuid := auth.uid(); t record; s record; st text; nm text;
begin
  if uid is null then return jsonb_build_object('status','not_found'); end if;
  select * into t from trips where id = p_trip_id;
  if t.id is null then return jsonb_build_object('status','not_found'); end if;
  if not (t.driver_id = uid or exists (
        select 1 from bookings b where b.trip_id = p_trip_id and b.passenger_id = uid and b.status = 'confirmed')) then
    return jsonb_build_object('status','not_found');
  end if;
  select split_part(coalesce(nullif(btrim(name),''),'Redeo'),' ',1) into nm from profiles where id = t.driver_id;
  select * into s from trip_shares where trip_id = p_trip_id and user_id = t.driver_id order by created_at desc limit 1;
  if s.id is null then
    return jsonb_build_object('status','waiting','name',nm,'from',t.from_location,'to',t.to_location,'date',t.departure_date,'time',t.departure_time,'now',now());
  end if;
  st := case when not s.is_active then 'ended' when s.expires_at <= now() then 'expired' when s.last_at is null then 'waiting' else 'live' end;
  if st in ('ended','expired') then
    return jsonb_build_object('status', st, 'name', nm, 'from', t.from_location, 'to', t.to_location);
  end if;
  return jsonb_build_object('status', st, 'name', nm, 'from', t.from_location, 'to', t.to_location,
    'date', t.departure_date, 'time', t.departure_time, 'lat', s.lat, 'lng', s.lng, 'heading', s.heading, 'speed', s.speed,
    'accuracy', s.accuracy, 'last_at', s.last_at, 'started_at', s.created_at, 'trail', s.trail, 'now', now());
end
$function$;

revoke all on function public.get_driver_live(uuid) from public, anon;
grant execute on function public.get_driver_live(uuid) to authenticated;

create or replace function public.trip_shares_notify_passengers()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare t record; nm text;
begin
  select * into t from trips where id = new.trip_id;
  if t.id is null or t.driver_id is distinct from new.user_id then return new; end if;
  if exists (select 1 from notifications n where n.link = '/ride/' || t.id::text and n.created_at > now() - interval '3 hours' and n.title = 'i18n:notif.ride_started_title') then
    return new;
  end if;
  nm := coalesce(new.sharer_name, 'Redeo');
  insert into notifications (user_id, type, title, message, link, read)
  select b.passenger_id, 'info', 'i18n:notif.ride_started_title',
         'i18n:notif.ride_started_msg|' || jsonb_build_object('name', nm, 'from', t.from_location, 'to', t.to_location)::text,
         '/ride/' || t.id::text, false
    from bookings b
   where b.trip_id = t.id and b.status = 'confirmed' and b.passenger_id is distinct from t.driver_id;
  return new;
end
$function$;

revoke all on function public.trip_shares_notify_passengers() from public, anon, authenticated;

drop trigger if exists trip_shares_notify_passengers_trg on public.trip_shares;
create trigger trip_shares_notify_passengers_trg
after insert on public.trip_shares
for each row execute function public.trip_shares_notify_passengers();
