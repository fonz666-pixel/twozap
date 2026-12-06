-- Ouverture automatique : horaires d'ouverture par jour de la semaine ; chaque nuit, les semaines à venir
-- sont ouvertes à la réservation (créneaux d'une heure) selon ces horaires, sauf les jours fermés (fériés, congés).
create table if not exists public.horaires_ouverture (
  jour smallint primary key check (jour between 1 and 7),          -- 1 = lundi … 7 = dimanche
  ouvert boolean not null default true,
  debut time not null default '07:30',
  fin time not null default '19:00',
  coach_id uuid references profiles(id) on delete set null,
  coach2_id uuid references profiles(id) on delete set null,
  places integer check (places is null or places > 0),           -- vide = réglage (4 avec un coach, 6 à deux)
  modifie_le timestamptz not null default now()
);
alter table public.horaires_ouverture enable row level security;
create policy staff on public.horaires_ouverture for all to authenticated using (interne.est_staff()) with check (interne.est_staff());

create table if not exists public.journees_fermees (
  jour date primary key,
  motif text,
  cree_le timestamptz not null default now()
);
alter table public.journees_fermees enable row level security;
create policy staff on public.journees_fermees for all to authenticated using (interne.est_staff()) with check (interne.est_staff());

insert into public.horaires_ouverture (jour, ouvert, coach_id)
select j, j <= 6, (select id from profiles where role in ('coach','admin') order by (prenom = 'Patrice') desc, prenom limit 1)
from generate_series(1, 7) j on conflict do nothing;

insert into reglages (cle, valeur, libelle) values
  ('ouverture_semaines', '3', 'Nombre de semaines ouvertes à l''avance à la réservation')
on conflict (cle) do nothing;

-- Crée les créneaux d'une heure d'un jour (les créneaux existants sont gardés).
create or replace function interne.ouvrir_creneaux(p_jour date, p_coach uuid, p_coach2 uuid, p_capacite integer, p_ouv time, p_ferm time)
returns integer language plpgsql security definer set search_path = public as $$
declare v_cr uuid := interne.activite_creneau(); t timestamptz; v_fin timestamptz; v_n int := 0; v_cap int;
begin
  v_cap := coalesce(p_capacite, case when p_coach2 is not null then interne.reglage_num('places_2_coachs', 6) else interne.reglage_num('places_1_coach', 4) end::int);
  v_fin := (p_jour + p_ferm) at time zone 'Europe/Paris';
  t := (p_jour + p_ouv) at time zone 'Europe/Paris';
  while t < v_fin loop
    if not exists (select 1 from slots where activity_id = v_cr and debut < least(t + interval '1 hour', v_fin) and fin > t) then
      insert into slots (activity_id, coach_id, coach2_id, debut, fin, capacite)
      values (v_cr, p_coach, p_coach2, t, least(t + interval '1 hour', v_fin), v_cap);
      v_n := v_n + 1;
    end if;
    t := t + interval '1 hour';
  end loop;
  return v_n;
end $$;

-- Ouvrir un jour à la main (il n'est plus « fermé »). Heures : celles du jour de la semaine, sinon les réglages.
create or replace function public.ouvrir_journee(p_jour date, p_coach uuid default null, p_coach2 uuid default null, p_capacite integer default null)
returns integer language plpgsql security definer set search_path = public as $$
declare h record;
begin
  if not interne.est_staff() then raise exception 'Réservé aux coachs'; end if;
  delete from journees_fermees where jour = p_jour;
  select * into h from horaires_ouverture where jour = extract(isodow from p_jour);
  return interne.ouvrir_creneaux(p_jour, p_coach, p_coach2, p_capacite,
    coalesce(h.debut, coalesce((select valeur #>> '{}' from reglages where cle = 'heure_ouverture'), '07:30')::time),
    coalesce(h.fin, coalesce((select valeur #>> '{}' from reglages where cle = 'heure_fermeture'), '19:00')::time));
end $$;

-- Chaque nuit (et après chaque changement d'horaires) : ouvre les jours à venir selon les horaires d'ouverture.
create or replace function interne.ouvrir_automatique() returns integer
language plpgsql security definer set search_path = public as $$
declare d date; h record; v_n int := 0; v_cr uuid := interne.activite_creneau();
        v_sem int := greatest(1, least(interne.reglage_num('ouverture_semaines', 3)::int, 12));
begin
  for d in select g::date from generate_series(current_date, current_date + v_sem * 7, interval '1 day') g loop
    select * into h from horaires_ouverture where jour = extract(isodow from d);
    continue when h.jour is null or not h.ouvert;
    continue when exists (select 1 from journees_fermees where jour = d);
    -- Un jour déjà ouvert (au moins un créneau) n'est pas touché : les changements faits à la main sont gardés.
    continue when exists (select 1 from slots where activity_id = v_cr and (debut at time zone 'Europe/Paris')::date = d);
    v_n := v_n + interne.ouvrir_creneaux(d, h.coach_id, h.coach2_id, h.places, h.debut, h.fin);
  end loop;
  return v_n;
end $$;

create or replace function public.appliquer_horaires() returns integer
language plpgsql security definer set search_path = public as $$
begin
  if not interne.est_staff() then raise exception 'Réservé aux coachs'; end if;
  return interne.ouvrir_automatique();
end $$;
grant execute on function public.appliquer_horaires() to authenticated;

-- Fermer un jour (férié, congés) : retire les créneaux sans inscrit et empêche la réouverture automatique.
create or replace function public.fermer_journee(p_jour date, p_motif text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_cr uuid := interne.activite_creneau(); v_suppr int; v_gardes int;
begin
  if not interne.est_staff() then raise exception 'Réservé aux coachs'; end if;
  insert into journees_fermees (jour, motif) values (p_jour, p_motif) on conflict (jour) do update set motif = excluded.motif;
  with s as (
    delete from slots sl where sl.activity_id = v_cr and (sl.debut at time zone 'Europe/Paris')::date = p_jour
      and not exists (select 1 from bookings b where b.slot_id = sl.id and b.statut in ('reservee','honoree'))
      and not exists (select 1 from bookings b where b.debut is not null and b.statut in ('reservee','honoree') and b.debut < sl.fin and b.fin > sl.debut)
    returning 1)
  select count(*) into v_suppr from s;
  select count(*) into v_gardes from slots where activity_id = v_cr and (debut at time zone 'Europe/Paris')::date = p_jour;
  return jsonb_build_object('fermes', v_suppr, 'gardes', v_gardes);
end $$;
grant execute on function public.fermer_journee(date, text) to authenticated;

select cron.schedule('twozap-ouverture', '17 2 * * *', 'select interne.ouvrir_automatique()');
