-- Liste d'attente des créneaux ouverts : une place libérée (annulation, places ajoutées) relance
-- la liste d'attente de tous les créneaux ouverts du même jour, car une réservation horaire peut couvrir plusieurs créneaux.
create or replace function interne.promouvoir_autour(p_slot uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare s record; x record; v_n int := 0;
begin
  select * into s from slots where id = p_slot;
  if s.id is null then return 0; end if;
  if s.activity_id <> interne.activite_creneau() then return interne.promouvoir_attente(p_slot); end if;
  for x in select id from slots where activity_id = s.activity_id
             and (debut at time zone 'Europe/Paris')::date = (s.debut at time zone 'Europe/Paris')::date order by debut loop
    v_n := v_n + interne.promouvoir_attente(x.id);
  end loop;
  return v_n;
end $$;

create or replace function interne.place_liberee() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'bookings' then
    if old.statut in ('reservee','honoree') and new.statut not in ('reservee','honoree') then perform interne.promouvoir_autour(new.slot_id); end if;
  elsif tg_table_name = 'invites' then
    if old.statut in ('prevu','venu') and new.statut not in ('prevu','venu') then perform interne.promouvoir_autour(new.slot_id); end if;
  elsif tg_table_name = 'slots' then
    if new.capacite > old.capacite then perform interne.promouvoir_autour(new.id); end if;
  end if;
  return new;
end $$;

create or replace function interne.place_liberee_suppr() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.statut in ('reservee','honoree') then perform interne.promouvoir_autour(old.slot_id); end if;
  return old;
end $$;
