-- =====================================================================
-- Planning des coachs : semaine type, modification d'une séance,
-- liste d'attente (place libérée -> premier en attente inscrit + e-mail).
-- =====================================================================

-- ---------------------------------------------------------------------
-- Semaine type : les séances habituelles, publiées sur N semaines en un clic
-- ---------------------------------------------------------------------
create table public.semaine_type (
  id          uuid primary key default gen_random_uuid(),
  jour        int  not null check (jour between 1 and 7),          -- 1 = lundi ... 7 = dimanche
  heure       time not null,
  activity_id uuid not null references public.activities(id) on delete cascade,
  coach_id    uuid references public.profiles(id) on delete set null,
  capacite    int  not null default 4 check (capacite > 0),
  actif       boolean not null default true,
  cree_le     timestamptz not null default now()
);
alter table public.semaine_type enable row level security;
create policy staff on public.semaine_type for all to authenticated
  using (interne.est_staff()) with check (interne.est_staff());

/**
 * Crée les créneaux de la semaine type, de la semaine de p_debut sur p_semaines semaines
 * (heure de Paris). Un créneau déjà présent (même activité, même début) n'est pas recréé.
 */
create or replace function public.publier_semaine_type(p_debut date, p_semaines int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_lundi date := p_debut - (extract(isodow from p_debut)::int - 1);
        v_crees int := 0; v_existants int := 0; t record; k int; v_debut timestamptz; v_duree int;
begin
  if not interne.est_staff() then raise exception 'Réservé aux coachs'; end if;
  if p_semaines < 1 or p_semaines > 26 then raise exception 'Entre 1 et 26 semaines'; end if;
  for t in select st.*, ac.duree_min from semaine_type st join activities ac on ac.id = st.activity_id where st.actif loop
    for k in 0 .. p_semaines - 1 loop
      v_debut := ((v_lundi + (k * 7) + (t.jour - 1)) + t.heure) at time zone 'Europe/Paris';
      if v_debut <= now() then continue; end if;
      if exists (select 1 from slots where activity_id = t.activity_id and debut = v_debut) then
        v_existants := v_existants + 1;
      else
        v_duree := coalesce(t.duree_min, 60);
        insert into slots (activity_id, coach_id, debut, fin, capacite)
        values (t.activity_id, t.coach_id, v_debut, v_debut + make_interval(mins => v_duree), t.capacite);
        v_crees := v_crees + 1;
      end if;
    end loop;
  end loop;
  return jsonb_build_object('crees', v_crees, 'existants', v_existants);
end $$;
revoke execute on function public.publier_semaine_type(date, int) from anon, public;
grant execute on function public.publier_semaine_type(date, int) to authenticated;

-- ---------------------------------------------------------------------
-- Liste d'attente
-- ---------------------------------------------------------------------
insert into public.reglages (cle, valeur, libelle) values
  ('attente_limite_h', '2', 'Liste d''attente : plus de passage automatique à moins de N heures de la séance')
on conflict (cle) do nothing;

create table public.liste_attente (
  id          uuid primary key default gen_random_uuid(),
  slot_id     uuid not null references public.slots(id) on delete cascade,
  adherent_id uuid not null references public.adherents(id) on delete cascade,
  statut      text not null default 'attente' check (statut in ('attente','inscrit','retire')),
  cree_le     timestamptz not null default now(),
  modifie_le  timestamptz not null default now(),
  unique (slot_id, adherent_id)
);
create index on public.liste_attente (slot_id, statut, cree_le);
alter table public.liste_attente enable row level security;
create policy lecture on public.liste_attente for select to authenticated
  using (interne.est_staff() or adherent_id = interne.mon_adherent_id());
create policy staff on public.liste_attente for all to authenticated
  using (interne.est_staff()) with check (interne.est_staff());

/**
 * Place libérée sur un créneau : inscrit les premiers de la liste d'attente qui le peuvent
 * (carnet suffisant ou avantage, questionnaire validé si l'activité l'exige).
 * Rien à moins de « attente_limite_h » heures du début (la personne n'aurait pas le temps de venir).
 */
create or replace function interne.promouvoir_attente(p_slot uuid) returns int
language plpgsql security definer set search_path = public as $$
declare s record; w record; v_avantage uuid; v_solde int; v_engagees int; v_n int := 0;
begin
  select sl.*, ac.necessite_screening into s from slots sl join activities ac on ac.id = sl.activity_id where sl.id = p_slot;
  if s.id is null or s.debut <= now() + make_interval(hours => interne.reglage_num('attente_limite_h', 2)::int) then return 0; end if;
  for w in select * from liste_attente where slot_id = p_slot and statut = 'attente' order by cree_le loop
    exit when public.places_prises(p_slot) >= s.capacite;
    if exists (select 1 from bookings where slot_id = p_slot and adherent_id = w.adherent_id and statut in ('reservee','honoree')) then
      update liste_attente set statut = 'retire', modifie_le = now() where id = w.id; continue;
    end if;
    if s.necessite_screening and not exists (select 1 from health_screening where adherent_id = w.adherent_id and valide_le is not null) then
      continue;
    end if;
    v_avantage := interne.avantage_dispo(w.adherent_id, 'seance_offerte', s.activity_id);
    if v_avantage is null then
      select coalesce(sum(seances_restantes), 0) into v_solde from package_purchases where adherent_id = w.adherent_id;
      select count(*) into v_engagees from bookings where adherent_id = w.adherent_id and statut = 'reservee' and avantage_id is null;
      if v_solde - v_engagees <= 0 then continue; end if;
    end if;
    -- D'abord la liste (l'e-mail de réservation la lit pour dire « une place s'est libérée »).
    update liste_attente set statut = 'inscrit', modifie_le = now() where id = w.id;
    insert into bookings (slot_id, adherent_id, statut, avantage_id) values (p_slot, w.adherent_id, 'reservee', v_avantage)
    on conflict (slot_id, adherent_id) do update set statut = 'reservee', avantage_id = excluded.avantage_id, modifie_le = now();
    if v_avantage is not null then
      insert into avantages_utilises (adherent_id, avantage_id, booking_id)
      select w.adherent_id, v_avantage, id from bookings where slot_id = p_slot and adherent_id = w.adherent_id;
    end if;
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

/** Adhérent : se mettre en liste d'attente d'une séance complète. Renvoie son rang. */
create or replace function public.rejoindre_attente(p_slot uuid) returns int
language plpgsql security definer set search_path = public as $$
declare v_adh uuid := interne.mon_adherent_id(); s record; v_rang int;
begin
  if v_adh is null then raise exception 'Réservé aux adhérents'; end if;
  select * into s from slots where id = p_slot;
  if s.id is null or s.debut <= now() then raise exception 'Créneau indisponible'; end if;
  if public.places_prises(p_slot) < s.capacite then raise exception 'Il reste de la place : réservez directement'; end if;
  if exists (select 1 from bookings where slot_id = p_slot and adherent_id = v_adh and statut in ('reservee','honoree')) then
    raise exception 'Vous êtes déjà inscrit à cette séance';
  end if;
  insert into liste_attente (slot_id, adherent_id) values (p_slot, v_adh)
  on conflict (slot_id, adherent_id) do update set statut = 'attente', cree_le = case when liste_attente.statut = 'attente' then liste_attente.cree_le else now() end, modifie_le = now();
  select count(*) into v_rang from liste_attente w
   where w.slot_id = p_slot and w.statut = 'attente'
     and w.cree_le <= (select cree_le from liste_attente where slot_id = p_slot and adherent_id = v_adh);
  return v_rang;
end $$;

create or replace function public.quitter_attente(p_slot uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update liste_attente set statut = 'retire', modifie_le = now()
   where slot_id = p_slot and adherent_id = interne.mon_adherent_id() and statut = 'attente';
end $$;
revoke execute on function public.rejoindre_attente(uuid), public.quitter_attente(uuid) from anon, public;
grant execute on function public.rejoindre_attente(uuid), public.quitter_attente(uuid) to authenticated;

-- Une place se libère : réservation annulée (même tardivement), invité annulé, places augmentées.
create or replace function interne.place_liberee() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'bookings' then
    if old.statut in ('reservee','honoree') and new.statut not in ('reservee','honoree') then perform interne.promouvoir_attente(new.slot_id); end if;
  elsif tg_table_name = 'invites' then
    if old.statut in ('prevu','venu') and new.statut not in ('prevu','venu') then perform interne.promouvoir_attente(new.slot_id); end if;
  elsif tg_table_name = 'slots' then
    if new.capacite > old.capacite then perform interne.promouvoir_attente(new.id); end if;
  end if;
  return new;
end $$;
create trigger place_liberee after update of statut on public.bookings for each row execute function interne.place_liberee();
create trigger place_liberee after update of statut on public.invites  for each row execute function interne.place_liberee();
create trigger place_liberee after update of capacite on public.slots  for each row execute function interne.place_liberee();
-- Réservation supprimée par un coach : même effet.
create or replace function interne.place_liberee_suppr() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.statut in ('reservee','honoree') then perform interne.promouvoir_attente(old.slot_id); end if;
  return old;
end $$;
create trigger place_liberee_suppr after delete on public.bookings for each row execute function interne.place_liberee_suppr();

-- ---------------------------------------------------------------------
-- Modification d'une séance par un coach
-- ---------------------------------------------------------------------
/** Pas moins de places que de personnes déjà inscrites. */
create or replace function interne.slot_controle() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_prises int;
begin
  if new.capacite < old.capacite then
    v_prises := public.places_prises(new.id);
    if new.capacite < v_prises then
      raise exception 'Déjà % inscrit(s) : impossible de passer à % place(s)', v_prises, new.capacite;
    end if;
  end if;
  if new.fin <= new.debut then raise exception 'La fin doit être après le début'; end if;
  return new;
end $$;
create trigger slot_controle before update on public.slots for each row execute function interne.slot_controle();

/** Horaire déplacé : e-mail aux inscrits. */
create or replace function interne.email_slot_deplace() returns trigger
language plpgsql security definer set search_path = public as $$
declare b record; v_sujet text; v_act text;
begin
  if new.debut = old.debut then return new; end if;
  select nom into v_act from activities where id = new.activity_id;
  v_sujet := 'Séance déplacée : ' || v_act || ', ' || interne.date_fr(new.debut);
  for b in select bk.adherent_id, a.profile_id, p.prenom from bookings bk join adherents a on a.id = bk.adherent_id
             join profiles p on p.id = a.profile_id where bk.slot_id = new.id and bk.statut = 'reservee' loop
    perform interne.email_profil(b.profile_id, b.adherent_id, 'deplacement', v_sujet,
      interne.email_html(v_sujet, 'Bonjour ' || coalesce(b.prenom, '') || ',<br><br>Votre séance <b>' || v_act || '</b> prévue le '
        || interne.date_fr(old.debut) || ' est déplacée au <b>' || interne.date_fr(new.debut) || '</b>.<br>'
        || 'Si ce nouvel horaire ne vous convient pas, vous pouvez l''annuler sans frais depuis l''appli.', 'Voir mes séances', '/seances'));
  end loop;
  return new;
end $$;
create trigger email_slot_deplace after update of debut on public.slots for each row execute function interne.email_slot_deplace();

-- E-mail de réservation : « une place s'est libérée » quand elle vient de la liste d'attente.
create or replace function interne.email_reservation() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record; v_quand text; v_type text; v_sujet text; v_texte text; v_attente boolean;
begin
  if tg_op = 'UPDATE' and new.statut = old.statut then return new; end if;
  if new.statut not in ('reservee','annulee','annulee_tardive') then return new; end if;
  select s.debut, s.coach_id, ac.nom as activite, a.profile_id, pa.prenom, pc.prenom as coach
    into r
    from slots s join activities ac on ac.id = s.activity_id
    join adherents a on a.id = new.adherent_id join profiles pa on pa.id = a.profile_id
    left join profiles pc on pc.id = s.coach_id
   where s.id = new.slot_id;
  v_quand := interne.date_fr(r.debut);
  v_attente := new.statut = 'reservee' and exists (
    select 1 from liste_attente where slot_id = new.slot_id and adherent_id = new.adherent_id and statut = 'inscrit'
      and modifie_le > now() - interval '1 minute');

  if new.statut = 'reservee' then
    v_type := case when v_attente then 'reservation_attente' else 'reservation' end;
    v_sujet := case when v_attente then 'Une place s''est libérée : ' else 'Réservation confirmée : ' end || r.activite || ', ' || v_quand;
    v_texte := 'Bonjour ' || coalesce(r.prenom, '') || ',<br><br>'
            || case when v_attente then 'Bonne nouvelle : une place s''est libérée. Vous étiez sur la liste d''attente, votre séance <b>'
                    else 'Votre séance <b>' end
            || r.activite || '</b> est réservée pour le <b>' || v_quand || '</b>'
            || coalesce(' avec ' || r.coach, '') || '.<br>'
            || case when new.avantage_id is not null then 'Elle vous est offerte grâce à vos avantages.<br>' else 'Elle sera décomptée de votre carnet.<br>' end
            || '<br>Annulation gratuite jusqu''à ' || interne.reglage_num('delai_annulation_h', 24) || ' h avant la séance, depuis l''appli.'
            || '<br>En arrivant, scannez le QR code de l''accueil pour pointer votre présence.';
  else
    v_type := 'annulation';
    v_sujet := 'Séance annulée : ' || r.activite || ', ' || v_quand;
    v_texte := 'Bonjour ' || coalesce(r.prenom, '') || ',<br><br>Votre séance <b>' || r.activite || '</b> du <b>' || v_quand || '</b> est annulée.<br>'
            || case when new.statut = 'annulee_tardive' then 'L''annulation étant intervenue moins de ' || interne.reglage_num('delai_annulation_h', 24) || ' h avant, la séance est due.'
                    else 'Rien n''est décompté de votre carnet.' end;
  end if;
  perform interne.email_profil(r.profile_id, new.adherent_id, v_type, v_sujet,
                               interne.email_html(v_sujet, v_texte, 'Voir mes séances', '/seances'));

  if r.coach_id is not null and coalesce((select (valeur #>> '{}')::boolean from reglages where cle = 'email_copie_coach'), true) then
    perform interne.email_profil(r.coach_id, new.adherent_id, v_type || '_coach',
      (case when new.statut = 'reservee' then case when v_attente then 'Liste d''attente → inscrit' else 'Nouvelle réservation' end else 'Annulation' end)
        || ' : ' || coalesce(r.prenom, '') || ', ' || r.activite || ', ' || v_quand,
      interne.email_html(case when new.statut = 'reservee' then 'Nouvelle réservation' else 'Annulation' end,
        coalesce(r.prenom, '') || ' · <b>' || r.activite || '</b> · ' || v_quand
        || case when v_attente then '<br>Inscrit automatiquement depuis la liste d''attente.' else '' end
        || case when new.statut = 'annulee_tardive' then '<br>Annulation tardive : séance décomptée.' else '' end,
        'Voir le planning', '/coach/planning'));
  end if;
  return new;
end $$;

-- Créneaux vus par l'adhérent : + sa place en liste d'attente (0 = pas en attente) et la longueur de la liste.
drop function public.creneaux_disponibles(int);
create function public.creneaux_disponibles(p_jours int default 14) returns table (
  id uuid, debut timestamptz, fin timestamptz, activity_id uuid, activite text, coach text,
  capacite int, places_restantes int, inscrit boolean, ouvert boolean, rang_attente int, en_attente int)
language sql stable security definer set search_path = public as $$
  select s.id, s.debut, s.fin, s.activity_id, ac.nom, p.prenom, s.capacite,
         greatest(s.capacite - public.places_prises(s.id), 0),
         exists (select 1 from bookings b where b.slot_id = s.id and b.adherent_id = interne.mon_adherent_id() and b.statut in ('reservee','honoree')),
         s.debut <= now() + make_interval(days => (interne.reglage_num('reservation_ouverte_j', 14)
           + coalesce((select sm.avance_reservation_j from adherents a join statuts_membre sm on sm.code = a.statut_membre
                        where a.id = interne.mon_adherent_id()), 0))::int),
         coalesce((select count(*)::int from liste_attente w, liste_attente moi
                    where moi.slot_id = s.id and moi.adherent_id = interne.mon_adherent_id() and moi.statut = 'attente'
                      and w.slot_id = s.id and w.statut = 'attente' and w.cree_le <= moi.cree_le), 0),
         (select count(*)::int from liste_attente w where w.slot_id = s.id and w.statut = 'attente')
    from slots s join activities ac on ac.id = s.activity_id left join profiles p on p.id = s.coach_id
   where s.debut > now() and s.debut < now() + make_interval(days => p_jours) and auth.uid() is not null
   order by s.debut
$$;
revoke execute on function public.creneaux_disponibles(int) from anon, public;
grant execute on function public.creneaux_disponibles(int) to authenticated;

revoke execute on function interne.promouvoir_attente(uuid) from public, anon, authenticated;
