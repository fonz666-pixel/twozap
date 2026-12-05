-- =====================================================================
-- Cahier des charges POC (5 déc. 2026) : programmes Zapata, séance guidée,
-- records, habitudes du jour, bilan hebdomadaire, photos dans la messagerie.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Bibliothèque des coachs
-- ---------------------------------------------------------------------
create table public.exercices (
  id                uuid primary key default gen_random_uuid(),
  nom               text not null,
  consigne          text,
  video_url         text,                 -- lien YouTube non répertorié ou fichier Supabase
  materiel          text,
  groupe_musculaire text,
  actif             boolean not null default true,
  cree_le           timestamptz not null default now()
);

create table public.seances_types (
  id          uuid primary key default gen_random_uuid(),
  nom         text not null,
  description text,
  duree_min   int not null default 45,
  actif       boolean not null default true,
  cree_le     timestamptz not null default now()
);

create table public.seance_exercices (
  id             uuid primary key default gen_random_uuid(),
  seance_type_id uuid not null references public.seances_types(id) on delete cascade,
  ordre          int not null default 0,
  exercice_id    uuid not null references public.exercices(id),
  series         int not null default 3 check (series between 1 and 20),
  repetitions    text not null default '10',   -- « 10 », « 8-12 », « 30 s »
  charge_kg      numeric,                       -- charge conseillée (vide = poids du corps)
  repos_s        int not null default 60,
  consigne       text
);
create index on public.seance_exercices (seance_type_id, ordre);

-- Programme d'un adhérent (table programs du lot 1) : séances réparties sur des semaines.
alter table public.programs add column if not exists nom text;
alter table public.programs add column if not exists actif boolean not null default true;

create table public.programme_seances (
  id             uuid primary key default gen_random_uuid(),
  program_id     uuid not null references public.programs(id) on delete cascade,
  semaine        int not null check (semaine between 1 and 52),   -- semaine 1 = semaine du début du programme
  jour           int not null check (jour between 1 and 7),       -- 1 = lundi
  seance_type_id uuid not null references public.seances_types(id)
);
create index on public.programme_seances (program_id, semaine, jour);

-- ---------------------------------------------------------------------
-- Ce que fait l'adhérent
-- ---------------------------------------------------------------------
create table public.entrainements (
  id                  uuid primary key default gen_random_uuid(),
  adherent_id         uuid not null references public.adherents(id) on delete cascade,
  seance_type_id      uuid references public.seances_types(id),
  programme_seance_id uuid references public.programme_seances(id) on delete set null,
  debut               timestamptz not null default now(),
  fin                 timestamptz,
  ressenti            int check (ressenti between 1 and 5),
  statut              text not null default 'en_cours' check (statut in ('en_cours','termine')),
  session_id          uuid references public.sessions(id) on delete set null
);
create index on public.entrainements (adherent_id, debut);

create table public.series_realisees (
  id              uuid primary key default gen_random_uuid(),
  entrainement_id uuid not null references public.entrainements(id) on delete cascade,
  adherent_id     uuid not null references public.adherents(id) on delete cascade,
  exercice_id     uuid not null references public.exercices(id),
  numero          int not null,
  charge_kg       numeric,
  repetitions     int,
  cree_le         timestamptz not null default now(),
  unique (entrainement_id, exercice_id, numero)
);
create index on public.series_realisees (adherent_id, exercice_id);

-- Habitudes du jour à cocher (eau, sommeil, pas).
create table public.habitudes (
  adherent_id uuid not null references public.adherents(id) on delete cascade,
  date        date not null,
  eau         boolean not null default false,
  sommeil     boolean not null default false,
  pas         boolean not null default false,
  primary key (adherent_id, date)
);

-- Bilan hebdomadaire (chaque dimanche), lu et commenté par le coach dans la messagerie.
create table public.bilans_hebdo (
  id          uuid primary key default gen_random_uuid(),
  adherent_id uuid not null references public.adherents(id) on delete cascade,
  semaine     date not null,                         -- lundi de la semaine
  poids       numeric,
  energie     int check (energie between 1 and 5),
  sommeil     int check (sommeil between 1 and 5),
  difficultes text,
  photo_path  text,                                   -- stockage privé « photos »
  cree_le     timestamptz not null default now(),
  vu_le       timestamptz,
  unique (adherent_id, semaine)
);

alter table public.messages add column if not exists photo_path text;

-- ---------------------------------------------------------------------
-- Droits
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['exercices','seances_types','seance_exercices','programme_seances',
                           'entrainements','series_realisees','habitudes','bilans_hebdo'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
  -- Bibliothèque : lisible par tous les connectés, modifiée par les coachs.
  foreach t in array array['exercices','seances_types','seance_exercices'] loop
    execute format('create policy lecture on public.%I for select to authenticated using (true)', t);
    execute format('create policy gestion on public.%I for all to authenticated using (interne.est_staff()) with check (interne.est_staff())', t);
  end loop;
  -- Données de l'adhérent : il les lit et les écrit lui-même ; son coach aussi.
  foreach t in array array['entrainements','series_realisees','habitudes','bilans_hebdo'] loop
    execute format('create policy lecture on public.%I for select to authenticated using (interne.peut_voir_adherent(adherent_id))', t);
    execute format('create policy gestion on public.%I for all to authenticated
                    using (interne.peut_gerer_adherent(adherent_id)) with check (interne.peut_gerer_adherent(adherent_id))', t);
    execute format('create policy soi on public.%I for all to authenticated
                    using (adherent_id = interne.mon_adherent_id()) with check (adherent_id = interne.mon_adherent_id())', t);
  end loop;
end $$;

create policy lecture on public.programme_seances for select to authenticated
  using (exists (select 1 from public.programs p where p.id = program_id and interne.peut_voir_adherent(p.adherent_id)));
create policy gestion on public.programme_seances for all to authenticated
  using (interne.est_staff()) with check (interne.est_staff());

-- L'adhérent peut marquer comme lus les messages de son coach.
create policy adherent_lit on public.messages for update to authenticated
  using (adherent_id = interne.mon_adherent_id()) with check (adherent_id = interne.mon_adherent_id());

-- Photos (bilans, messagerie) : espace privé, un dossier par adhérent (<adherent_id>/...).
insert into storage.buckets (id, name, public) values ('photos', 'photos', false) on conflict (id) do nothing;
create policy photos_lecture on storage.objects for select to authenticated
  using (bucket_id = 'photos' and interne.peut_voir_adherent(((storage.foldername(name))[1])::uuid));
create policy photos_ajout on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and interne.peut_voir_adherent(((storage.foldername(name))[1])::uuid));
create policy photos_suppression on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and interne.peut_voir_adherent(((storage.foldername(name))[1])::uuid));

-- ---------------------------------------------------------------------
-- Validation d'une séance : journal (sessions), ressenti, records personnels
-- ---------------------------------------------------------------------
/** Termine la séance, l'inscrit au journal et renvoie les records battus (charge max par exercice). */
create or replace function public.valider_entrainement(p_entrainement uuid, p_ressenti int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare e record; v_session uuid; v_records jsonb;
begin
  select * into e from entrainements where id = p_entrainement for update;
  if e is null or not interne.peut_voir_adherent(e.adherent_id) then raise exception 'Séance introuvable'; end if;
  if e.statut = 'termine' then raise exception 'Séance déjà validée'; end if;
  if p_ressenti is null or p_ressenti not between 1 and 5 then raise exception 'Ressenti de 1 à 5 attendu'; end if;

  -- Records : meilleure charge de cette séance supérieure à toutes les précédentes.
  select coalesce(jsonb_agg(jsonb_build_object('exercice', x.nom, 'charge', x.charge, 'ancien', x.ancien) order by x.nom), '[]')
    into v_records
    from (select ex.nom, max(s.charge_kg) as charge,
                 (select max(s2.charge_kg) from series_realisees s2 join entrainements e2 on e2.id = s2.entrainement_id
                   where s2.adherent_id = e.adherent_id and s2.exercice_id = s.exercice_id
                     and e2.statut = 'termine' and e2.id <> e.id) as ancien
            from series_realisees s join exercices ex on ex.id = s.exercice_id
           where s.entrainement_id = e.id and s.charge_kg is not null
           group by ex.nom, s.exercice_id) x
   where x.ancien is not null and x.charge > x.ancien;

  insert into sessions (adherent_id, date, duree_min, ressenti)
  values (e.adherent_id, e.debut, greatest(1, extract(epoch from now() - e.debut)::int / 60), p_ressenti || '/5')
  returning id into v_session;
  update entrainements set statut = 'termine', fin = now(), ressenti = p_ressenti, session_id = v_session where id = e.id;
  return jsonb_build_object('records', v_records, 'session_id', v_session);
end $$;

revoke all on function public.valider_entrainement(uuid, int) from anon, public;
grant execute on function public.valider_entrainement(uuid, int) to authenticated;
