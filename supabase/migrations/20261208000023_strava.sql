-- Strava (relais de la montre Garmin : Garmin Connect → Strava → Twozap).
-- Règles de l'API Strava (accord du 1er juin 2026) :
--  * données gardées 7 jours au plus (purge chaque nuit, et à chaque synchronisation) ;
--  * activité supprimée sur Strava : retirée ici (webhook) ;
--  * montrées à l'adhérent ; aux coachs seulement s'il l'a explicitement accepté (partage_coach) ;
--  * activités privées (« Moi seul ») jamais lues (portée activity:read) ;
--  * déconnexion : jetons et activités effacés immédiatement.

-- Jetons : sécurité par ligne sans aucune règle et aucun droit : seule la fonction serveur (clé de service) y accède.
create table if not exists public.strava_jetons (
  adherent_id   uuid primary key references public.adherents(id) on delete cascade,
  athlete_id    bigint not null unique,
  access_token  text not null,
  refresh_token text not null,
  expire_le     timestamptz not null
);
alter table public.strava_jetons enable row level security;
revoke all on public.strava_jetons from anon, authenticated;

-- État de la connexion, visible de l'adhérent (et des coachs si partage).
create table if not exists public.strava_connexions (
  adherent_id      uuid primary key references public.adherents(id) on delete cascade,
  prenom_strava    text,
  partage_coach    boolean not null default false,
  connecte_le      timestamptz not null default now(),
  derniere_synchro timestamptz
);
alter table public.strava_connexions enable row level security;
drop policy if exists strava_cx_lecture on public.strava_connexions;
create policy strava_cx_lecture on public.strava_connexions for select to authenticated
  using (adherent_id = interne.mon_adherent_id() or (interne.est_staff() and partage_coach));
revoke all on public.strava_connexions from anon, authenticated;
grant select on public.strava_connexions to authenticated;

create table if not exists public.strava_activites (
  id           bigint primary key,            -- identifiant Strava de l'activité
  adherent_id  uuid not null references public.adherents(id) on delete cascade,
  nom          text,
  sport        text,
  debut        timestamptz not null,
  duree_s      int,
  distance_m   numeric,
  denivele_m   numeric,
  fc_moy       numeric,
  fc_max       numeric,
  recue_le     timestamptz not null default now()
);
create index if not exists strava_activites_adh on public.strava_activites (adherent_id, debut desc);
alter table public.strava_activites enable row level security;
drop policy if exists strava_act_lecture on public.strava_activites;
create policy strava_act_lecture on public.strava_activites for select to authenticated
  using (adherent_id = interne.mon_adherent_id()
         or (interne.est_staff() and exists (select 1 from public.strava_connexions c
                                              where c.adherent_id = strava_activites.adherent_id and c.partage_coach)));
revoke all on public.strava_activites from anon, authenticated;
grant select on public.strava_activites to authenticated;

-- L'adhérent choisit de partager (ou non) ses activités Strava avec ses coachs.
create or replace function public.strava_partage(p_partage boolean) returns void
language plpgsql security definer set search_path = public, interne as $$
begin
  update strava_connexions set partage_coach = p_partage where adherent_id = interne.mon_adherent_id();
  if not found then raise exception 'Strava n''est pas connecté'; end if;
end $$;
revoke all on function public.strava_partage(boolean) from public, anon;
grant execute on function public.strava_partage(boolean) to authenticated;

-- Purge : rien de plus vieux que 7 jours.
create or replace function interne.strava_purger() returns integer
language sql security definer set search_path = public as $$
  with d as (delete from strava_activites where debut < now() - interval '7 days' or recue_le < now() - interval '7 days' returning 1)
  select count(*)::int from d;
$$;
select cron.unschedule('twozap-strava-purge') where exists (select 1 from cron.job where jobname = 'twozap-strava-purge');
select cron.schedule('twozap-strava-purge', '41 3 * * *', 'select interne.strava_purger()');
