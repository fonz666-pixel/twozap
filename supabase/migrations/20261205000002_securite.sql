-- =====================================================================
-- Twozap : sécurité (RLS), création de profil, score de forme
-- Règle : un adhérent ne voit que ses données ; un coach voit ses
-- adhérents (ou tous si le réglage « coachs_voient_tous » est vrai).
-- =====================================================================

-- ---------------------------------------------------------------------
-- Fonctions de sécurité (security definer : lisent sans passer par RLS)
-- ---------------------------------------------------------------------
create or replace function interne.mon_role() returns text
language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = auth.uid()
$$;

create or replace function interne.est_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select role in ('coach','admin') from public.profiles where id = auth.uid()), false)
$$;

create or replace function interne.est_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select role = 'admin' from public.profiles where id = auth.uid()), false)
$$;

create or replace function interne.mon_adherent_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.adherents where profile_id = auth.uid()
$$;

-- Peut-on voir (et, pour le staff, modifier) les données de cet adhérent ?
create or replace function interne.peut_voir_adherent(p_adherent uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select
    -- l'adhérent lui-même
    exists (select 1 from public.adherents a where a.id = p_adherent and a.profile_id = auth.uid())
    -- un admin
    or interne.est_admin()
    -- un coach : son adhérent, ou tous si le réglage l'autorise ([HYPOTHÈSE] vrai par défaut)
    or (interne.mon_role() = 'coach' and (
          exists (select 1 from public.adherents a where a.id = p_adherent and a.coach_id = auth.uid())
          or coalesce((select (valeur)::boolean from public.reglages where cle = 'coachs_voient_tous'), true)
       ))
$$;

create or replace function interne.peut_gerer_adherent(p_adherent uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select interne.est_staff() and interne.peut_voir_adherent(p_adherent)
$$;

grant usage on schema interne to authenticated;
grant execute on all functions in schema interne to authenticated;

-- ---------------------------------------------------------------------
-- Création automatique du profil à l'inscription.
-- Le rôle est toujours « adherent » : jamais lu dans les métadonnées
-- envoyées par le client (sinon n'importe qui pourrait se dire coach).
-- ---------------------------------------------------------------------
create or replace function interne.nouveau_compte() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, prenom, nom)
  values (new.id, new.email,
          new.raw_user_meta_data->>'prenom', new.raw_user_meta_data->>'nom')
  on conflict (id) do nothing;
  return new;
end $$;

create trigger nouveau_compte after insert on auth.users
  for each row execute function interne.nouveau_compte();

-- Un utilisateur ne peut pas changer son propre rôle ni son coach.
create or replace function interne.protege_profil() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and not interne.est_admin()
     and (new.role is distinct from old.role
          or (new.coach_id is distinct from old.coach_id and not interne.est_staff())) then
    raise exception 'Modification du rôle ou du coach non autorisée';
  end if;
  return new;
end $$;

create trigger protege_profil before update on public.profiles
  for each row execute function interne.protege_profil();

-- ---------------------------------------------------------------------
-- Score de forme du jour ([HYPOTHÈSE] du brief)
-- Moyenne pondérée sur 100 : sommeil 30 %, fatigue 30 %, douleurs 25 %,
-- motivation 15 %. Poids lus dans reglages.score_forme_poids.
-- Fatigue et douleurs sont inversées (5 = mauvais état).
-- Outil d'aide au coach, jamais un avis médical.
-- ---------------------------------------------------------------------
create or replace function interne.calcule_score_forme() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  p jsonb := coalesce((select valeur from public.reglages where cle = 'score_forme_poids'),
                      '{"sommeil":30,"fatigue":30,"douleurs":25,"motivation":15}');
  total numeric := (p->>'sommeil')::numeric + (p->>'fatigue')::numeric
                 + (p->>'douleurs')::numeric + (p->>'motivation')::numeric;
begin
  new.score := round(100 * (
      (p->>'sommeil')::numeric    * (new.sommeil - 1)    / 4.0
    + (p->>'fatigue')::numeric    * (5 - new.fatigue)    / 4.0
    + (p->>'douleurs')::numeric   * (5 - new.douleurs)   / 4.0
    + (p->>'motivation')::numeric * (new.motivation - 1) / 4.0
  ) / nullif(total, 0));
  return new;
end $$;

create trigger score_forme before insert or update on public.readiness_checks
  for each row execute function interne.calcule_score_forme();

-- ---------------------------------------------------------------------
-- RLS : activée sur toutes les tables
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- Catalogues et contenus : lisibles par tout utilisateur connecté,
-- modifiables par les coachs (ils adaptent tout sans toucher au code).
do $$
declare t text;
begin
  foreach t in array array['reglages','methode_etapes','activities','program_templates',
                           'packages','products','promotions','contents','slots','inbody_column_map'] loop
    execute format('create policy lecture on public.%I for select to authenticated using (true)', t);
    execute format('create policy gestion on public.%I for all to authenticated
                    using (interne.est_staff()) with check (interne.est_staff())', t);
  end loop;
end $$;

-- Tables rattachées à un adhérent : lecture par l'adhérent et son coach,
-- écriture par le coach.
do $$
declare t text;
begin
  foreach t in array array['health_screening','assessments','measurements','fitness_tests','hr_zones',
                           'programs','package_purchases','sessions','readiness_checks','bookings',
                           'orders','messages','device_data'] loop
    execute format('create policy lecture on public.%I for select to authenticated
                    using (interne.peut_voir_adherent(adherent_id))', t);
    execute format('create policy gestion on public.%I for all to authenticated
                    using (interne.peut_gerer_adherent(adherent_id))
                    with check (interne.peut_gerer_adherent(adherent_id))', t);
  end loop;
end $$;

-- Ce que l'adhérent peut écrire lui-même
create policy adherent_ajoute on public.readiness_checks for insert to authenticated
  with check (adherent_id = interne.mon_adherent_id());
create policy adherent_ajoute on public.health_screening for insert to authenticated
  with check (adherent_id = interne.mon_adherent_id() and valide_le is null and valide_par is null);
create policy adherent_ajoute on public.bookings for insert to authenticated
  with check (adherent_id = interne.mon_adherent_id() and statut = 'reservee');
create policy adherent_annule on public.bookings for update to authenticated
  using (adherent_id = interne.mon_adherent_id())
  with check (adherent_id = interne.mon_adherent_id() and statut in ('reservee','annulee'));
create policy adherent_ecrit on public.messages for insert to authenticated
  with check (adherent_id = interne.mon_adherent_id() and auteur_id = auth.uid());
create policy adherent_commande on public.orders for insert to authenticated
  with check (adherent_id = interne.mon_adherent_id() and statut = 'en_attente');

-- Profils : chacun voit le sien ; le staff voit tout ; l'adhérent voit les coachs.
create policy lecture on public.profiles for select to authenticated
  using (id = auth.uid() or interne.est_staff() or role in ('coach','admin')
         or interne.peut_voir_adherent((select a.id from public.adherents a where a.profile_id = profiles.id)));
create policy modif_soi on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
create policy gestion on public.profiles for all to authenticated
  using (interne.est_staff()) with check (interne.est_staff());

-- Fiche adhérent
create policy lecture on public.adherents for select to authenticated
  using (interne.peut_voir_adherent(id));
create policy gestion on public.adherents for all to authenticated
  using (interne.est_staff()) with check (interne.est_staff());

-- Aucun accès anonyme
revoke all on all tables in schema public from anon;
