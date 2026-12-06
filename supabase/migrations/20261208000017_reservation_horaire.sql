-- Réservation à l'heure : les coachs ouvrent des créneaux d'une heure (« Créneau ouvert », 4 places avec un coach,
-- 6 avec deux, modifiable) ; l'adhérent choisit son heure de début, sa durée (30 min à 2 h) et sa séance.
-- Une réservation compte dans chaque créneau qu'elle chevauche ; la cryothérapie (quelques minutes) ne prend pas de place.

alter table activities add column if not exists compte_place boolean not null default true;
update activities set compte_place = false where nom ilike 'Cryo%';
insert into activities (nom, categorie, duree_min, ordre, actif, compte_place)
select 'Créneau ouvert', 'Créneau', 60, 0, true, true
 where not exists (select 1 from activities where categorie = 'Créneau');

create or replace function interne.activite_creneau() returns uuid
language sql stable security definer set search_path = public as $$
  select id from activities where categorie = 'Créneau' order by ordre limit 1
$$;

alter table slots add column if not exists coach2_id uuid references profiles(id);
alter table bookings add column if not exists activity_id uuid references activities(id);
alter table bookings add column if not exists debut timestamptz;
alter table bookings add column if not exists fin timestamptz;
alter table liste_attente add column if not exists activity_id uuid references activities(id);
alter table liste_attente add column if not exists debut timestamptz;
alter table liste_attente add column if not exists fin timestamptz;

-- Une même personne peut prendre, dans le même créneau, une séance et une cryo.
alter table bookings drop constraint if exists bookings_slot_id_adherent_id_key;
alter table bookings add constraint bookings_slot_adherent_activite_key unique nulls not distinct (slot_id, adherent_id, activity_id);

insert into reglages (cle, valeur, libelle) values
  ('heure_ouverture', '"07:30"', 'Heure d''ouverture du club'),
  ('heure_fermeture', '"19:00"', 'Heure de fermeture du club'),
  ('places_1_coach', '4', 'Places par créneau avec un coach'),
  ('places_2_coachs', '6', 'Places par créneau avec deux coachs'),
  ('durees_reservation', '[30, 45, 60, 90, 120]', 'Durées proposées à la réservation (minutes)')
on conflict (cle) do nothing;

-- Places prises dans un créneau : ses réservations, plus, pour un créneau ouvert, celles des autres créneaux ouverts qui le chevauchent.
create or replace function public.places_prises(p_slot uuid) returns integer
language sql stable security definer set search_path = public as $$
  select (select count(*) from slots s
            join bookings b on b.statut in ('reservee','honoree')
            join slots sb on sb.id = b.slot_id
            left join activities a on a.id = coalesce(b.activity_id, sb.activity_id)
           where s.id = p_slot and coalesce(a.compte_place, true)
             and (b.slot_id = s.id or (s.activity_id = interne.activite_creneau() and sb.activity_id = s.activity_id
                  and coalesce(b.debut, sb.debut) < s.fin and coalesce(b.fin, sb.fin) > s.debut)))::int
       + (select count(*) from invites where slot_id = p_slot and statut in ('prevu','venu'))::int
$$;

-- Vérifie qu'un horaire est couvert par des créneaux ouverts et renvoie le premier créneau plein (ou null).
create or replace function interne.horaire_complet(p_debut timestamptz, p_fin timestamptz, p_activity uuid)
returns uuid language plpgsql stable security definer set search_path = public as $$
declare t timestamptz; v_cr uuid := interne.activite_creneau(); s record;
begin
  for t in select generate_series(p_debut, p_fin - interval '1 minute', interval '15 minutes') loop
    if not exists (select 1 from slots where activity_id = v_cr and debut <= t and fin > t) then
      raise exception 'Pas de créneau ouvert à %', to_char(t at time zone 'Europe/Paris', 'HH24"h"MI');
    end if;
  end loop;
  if not coalesce((select compte_place from activities where id = p_activity), true) then return null; end if;
  for s in select * from slots where activity_id = v_cr and debut < p_fin and fin > p_debut order by debut loop
    if public.places_prises(s.id) >= s.capacite then return s.id; end if;
  end loop;
  return null;
end $$;

create or replace function public.reserver_horaire(p_debut timestamptz, p_duree integer, p_activity uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_adh uuid := interne.mon_adherent_id(); a record; v_fin timestamptz; v_cr uuid := interne.activite_creneau();
  v_slot uuid; v_plein uuid; v_avantage uuid; v_solde int; v_engagees int; v_ouverture int; v_id uuid;
begin
  if v_adh is null then raise exception 'Réservé aux adhérents'; end if;
  select * into a from activities where id = p_activity and actif and id <> v_cr;
  if a.id is null then raise exception 'Séance inconnue'; end if;
  if p_duree is null or p_duree < 5 or p_duree > 240 then raise exception 'Durée invalide'; end if;
  if p_debut <= now() then raise exception 'Cet horaire est passé'; end if;
  v_fin := p_debut + make_interval(mins => p_duree);
  v_ouverture := interne.reglage_num('reservation_ouverte_j', 14)
               + coalesce((select sm.avance_reservation_j from adherents ad join statuts_membre sm on sm.code = ad.statut_membre where ad.id = v_adh), 0);
  if p_debut > now() + make_interval(days => v_ouverture) then
    raise exception 'Les réservations ouvrent % jours avant la séance', v_ouverture;
  end if;
  v_plein := interne.horaire_complet(p_debut, v_fin, p_activity);
  if v_plein is not null then
    return jsonb_build_object('complet', true, 'slot_id', v_plein, 'heure', (select debut from slots where id = v_plein));
  end if;
  if exists (select 1 from bookings b join slots s on s.id = b.slot_id where b.adherent_id = v_adh and b.statut = 'reservee'
              and coalesce(b.activity_id, s.activity_id) = p_activity
              and coalesce(b.debut, s.debut) < v_fin and coalesce(b.fin, s.fin) > p_debut) then
    raise exception 'Vous avez déjà réservé cette séance à cet horaire';
  end if;
  if a.necessite_screening and not exists (select 1 from health_screening where adherent_id = v_adh and valide_le is not null) then
    raise exception '% : questionnaire de contre-indications à faire valider par votre coach', a.nom;
  end if;
  v_avantage := interne.avantage_dispo(v_adh, 'seance_offerte', p_activity);
  if v_avantage is null then
    select coalesce(sum(seances_restantes), 0) into v_solde from package_purchases where adherent_id = v_adh;
    select count(*) into v_engagees from bookings b where b.adherent_id = v_adh and b.statut = 'reservee' and b.avantage_id is null;
    if v_solde - v_engagees <= 0 then raise exception 'Plus de séance disponible sur vos carnets : pensez à le recharger'; end if;
  end if;
  select id into v_slot from slots where activity_id = v_cr and debut <= p_debut and fin > p_debut order by debut limit 1;
  insert into bookings (slot_id, adherent_id, statut, avantage_id, activity_id, debut, fin)
  values (v_slot, v_adh, 'reservee', v_avantage, p_activity, p_debut, v_fin)
  on conflict (slot_id, adherent_id, activity_id) do update
    set statut = 'reservee', avantage_id = excluded.avantage_id, debut = excluded.debut, fin = excluded.fin, modifie_le = now()
  returning id into v_id;
  if v_avantage is not null then
    insert into avantages_utilises (adherent_id, avantage_id, booking_id) values (v_adh, v_avantage, v_id);
  end if;
  return jsonb_build_object('booking_id', v_id, 'offerte', v_avantage is not null);
end $$;
grant execute on function public.reserver_horaire(timestamptz, integer, uuid) to authenticated;

-- Liste d'attente sur un horaire complet.
create or replace function public.attente_horaire(p_debut timestamptz, p_duree integer, p_activity uuid)
returns integer language plpgsql security definer set search_path = public as $$
declare v_adh uuid := interne.mon_adherent_id(); v_fin timestamptz := p_debut + make_interval(mins => p_duree);
        v_slot uuid; v_cr uuid := interne.activite_creneau(); v_rang int;
begin
  if v_adh is null then raise exception 'Réservé aux adhérents'; end if;
  if interne.horaire_complet(p_debut, v_fin, p_activity) is null then raise exception 'Il reste de la place : réservez directement'; end if;
  select id into v_slot from slots where activity_id = v_cr and debut <= p_debut and fin > p_debut order by debut limit 1;
  insert into liste_attente (slot_id, adherent_id, activity_id, debut, fin) values (v_slot, v_adh, p_activity, p_debut, v_fin)
  on conflict (slot_id, adherent_id) do update set statut = 'attente', activity_id = excluded.activity_id,
    debut = excluded.debut, fin = excluded.fin, modifie_le = now();
  select count(*) into v_rang from liste_attente w where w.slot_id = v_slot and w.statut = 'attente'
     and w.cree_le <= (select cree_le from liste_attente where slot_id = v_slot and adherent_id = v_adh);
  return v_rang;
end $$;
grant execute on function public.attente_horaire(timestamptz, integer, uuid) to authenticated;

-- Promotion de la liste d'attente : pour un créneau ouvert, on vérifie tout l'horaire demandé.
create or replace function interne.promouvoir_attente(p_slot uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare s record; w record; v_avantage uuid; v_solde int; v_engagees int; v_n int := 0; v_act uuid; v_ouvert boolean; v_scr boolean;
begin
  select sl.* into s from slots sl where sl.id = p_slot;
  if s.id is null or s.debut <= now() + make_interval(hours => interne.reglage_num('attente_limite_h', 2)::int) then return 0; end if;
  v_ouvert := s.activity_id = interne.activite_creneau();
  for w in select * from liste_attente where slot_id = p_slot and statut = 'attente' order by cree_le loop
    v_act := coalesce(w.activity_id, s.activity_id);
    if v_ouvert then
      continue when interne.horaire_complet(coalesce(w.debut, s.debut), coalesce(w.fin, s.fin), v_act) is not null;
    else
      exit when public.places_prises(p_slot) >= s.capacite;
    end if;
    if exists (select 1 from bookings where slot_id = p_slot and adherent_id = w.adherent_id and activity_id is not distinct from w.activity_id
               and statut in ('reservee','honoree')) then
      update liste_attente set statut = 'retire', modifie_le = now() where id = w.id; continue;
    end if;
    select necessite_screening into v_scr from activities where id = v_act;
    if v_scr and not exists (select 1 from health_screening where adherent_id = w.adherent_id and valide_le is not null) then continue; end if;
    v_avantage := interne.avantage_dispo(w.adherent_id, 'seance_offerte', v_act);
    if v_avantage is null then
      select coalesce(sum(seances_restantes), 0) into v_solde from package_purchases where adherent_id = w.adherent_id;
      select count(*) into v_engagees from bookings where adherent_id = w.adherent_id and statut = 'reservee' and avantage_id is null;
      if v_solde - v_engagees <= 0 then continue; end if;
    end if;
    update liste_attente set statut = 'inscrit', modifie_le = now() where id = w.id;
    insert into bookings (slot_id, adherent_id, statut, avantage_id, activity_id, debut, fin)
    values (p_slot, w.adherent_id, 'reservee', v_avantage, w.activity_id, w.debut, w.fin)
    on conflict (slot_id, adherent_id, activity_id) do update set statut = 'reservee', avantage_id = excluded.avantage_id, modifie_le = now();
    if v_avantage is not null then
      insert into avantages_utilises (adherent_id, avantage_id, booking_id)
      select w.adherent_id, v_avantage, id from bookings where slot_id = p_slot and adherent_id = w.adherent_id and activity_id is not distinct from w.activity_id;
    end if;
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

-- Ancienne réservation (séance à activité fixe) : nouvelle contrainte d'unicité.
create or replace function public.reserver(p_slot uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_adh uuid := interne.mon_adherent_id();
  s record; v_avantage uuid; v_engagees int; v_solde int; v_ouverture int; v_id uuid;
begin
  if v_adh is null then raise exception 'Réservé aux adhérents'; end if;
  select sl.*, ac.nom, ac.necessite_screening into s from slots sl join activities ac on ac.id = sl.activity_id where sl.id = p_slot;
  if s.id is null then raise exception 'Créneau introuvable'; end if;
  if s.activity_id = interne.activite_creneau() then raise exception 'Choisissez votre heure et votre séance'; end if;
  if s.debut <= now() then raise exception 'Ce créneau est passé'; end if;
  v_ouverture := interne.reglage_num('reservation_ouverte_j', 14)
               + coalesce((select sm.avance_reservation_j from adherents a join statuts_membre sm on sm.code = a.statut_membre where a.id = v_adh), 0);
  if s.debut > now() + make_interval(days => v_ouverture) then
    raise exception 'Les réservations ouvrent % jours avant la séance', v_ouverture;
  end if;
  if exists (select 1 from bookings where slot_id = p_slot and adherent_id = v_adh and statut in ('reservee','honoree')) then
    raise exception 'Vous êtes déjà inscrit à cette séance';
  end if;
  if public.places_prises(p_slot) >= s.capacite then raise exception 'Séance complète'; end if;
  if s.necessite_screening and not exists (select 1 from health_screening where adherent_id = v_adh and valide_le is not null) then
    raise exception '% : questionnaire de contre-indications à faire valider par votre coach', s.nom;
  end if;
  v_avantage := interne.avantage_dispo(v_adh, 'seance_offerte', s.activity_id);
  if v_avantage is null then
    select coalesce(sum(seances_restantes), 0) into v_solde from package_purchases where adherent_id = v_adh;
    select count(*) into v_engagees from bookings b where b.adherent_id = v_adh and b.statut = 'reservee' and b.avantage_id is null;
    if v_solde - v_engagees <= 0 then raise exception 'Plus de séance disponible sur vos carnets : pensez à le recharger'; end if;
  end if;
  insert into bookings (slot_id, adherent_id, statut, avantage_id) values (p_slot, v_adh, 'reservee', v_avantage)
  on conflict (slot_id, adherent_id, activity_id) do update set statut = 'reservee', avantage_id = excluded.avantage_id, modifie_le = now()
  returning id into v_id;
  if v_avantage is not null then
    insert into avantages_utilises (adherent_id, avantage_id, booking_id) values (v_adh, v_avantage, v_id);
  end if;
  return jsonb_build_object('booking_id', v_id, 'offerte', v_avantage is not null);
end $$;

-- Ouvrir une journée : un créneau par heure entre l'ouverture et la fermeture (les créneaux existants sont gardés).
create or replace function public.ouvrir_journee(p_jour date, p_coach uuid default null, p_coach2 uuid default null, p_capacite integer default null)
returns integer language plpgsql security definer set search_path = public as $$
declare v_cr uuid := interne.activite_creneau(); t timestamptz; v_fin timestamptz; v_n int := 0; v_cap int;
        v_ouv time := coalesce((select valeur #>> '{}' from reglages where cle = 'heure_ouverture'), '07:30')::time;
        v_ferm time := coalesce((select valeur #>> '{}' from reglages where cle = 'heure_fermeture'), '19:00')::time;
begin
  if not interne.est_staff() then raise exception 'Réservé aux coachs'; end if;
  v_cap := coalesce(p_capacite, case when p_coach2 is not null then interne.reglage_num('places_2_coachs', 6) else interne.reglage_num('places_1_coach', 4) end::int);
  v_fin := (p_jour + v_ferm) at time zone 'Europe/Paris';
  t := (p_jour + v_ouv) at time zone 'Europe/Paris';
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
grant execute on function public.ouvrir_journee(date, uuid, uuid, integer) to authenticated;

-- E-mails, rappels, pointage, séance honorée : la séance et l'heure de la réservation priment sur celles du créneau.
create or replace function interne.honorer(p_booking uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare b record; v_session uuid; v_carnet uuid;
begin
  select bk.*, coalesce(bk.debut, s.debut) as h_debut, coalesce(bk.fin, s.fin) as h_fin,
         coalesce(bk.activity_id, s.activity_id) as act, s.coach_id into b
    from bookings bk join slots s on s.id = bk.slot_id where bk.id = p_booking for update of bk;
  if b.statut = 'honoree' then return b.session_id; end if;
  if b.avantage_id is null then v_carnet := interne.debiter(b.adherent_id); end if;
  insert into sessions (adherent_id, activity_id, coach_id, date, duree_min, purchase_id)
  values (b.adherent_id, b.act, b.coach_id, b.h_debut, extract(epoch from b.h_fin - b.h_debut)::int / 60, v_carnet)
  returning id into v_session;
  update bookings set statut = 'honoree', session_id = v_session, modifie_le = now() where id = p_booking;
  return v_session;
end $$;

create or replace function public.pointer_accueil(p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_adh uuid := interne.mon_adherent_id(); b record;
begin
  if v_adh is null then raise exception 'Connectez-vous à votre espace pour pointer'; end if;
  if p_code is distinct from (select valeur from salle_secrets where cle = 'code_accueil') then raise exception 'QR code non reconnu'; end if;
  select bk.id, coalesce(bk.debut, s.debut) as debut, ac.nom into b
    from bookings bk join slots s on s.id = bk.slot_id join activities ac on ac.id = coalesce(bk.activity_id, s.activity_id)
   where bk.adherent_id = v_adh and bk.statut = 'reservee'
     and coalesce(bk.debut, s.debut) between now() - interval '30 minutes' and now() + interval '60 minutes'
   order by ac.compte_place desc, coalesce(bk.debut, s.debut) limit 1;
  if b.id is null then raise exception 'Aucune séance réservée dans l''heure : voyez avec votre coach'; end if;
  perform interne.honorer(b.id);
  return jsonb_build_object('activite', b.nom, 'debut', b.debut);
end $$;

create or replace function interne.email_reservation() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record; v_quand text; v_type text; v_sujet text; v_texte text; v_attente boolean;
begin
  if tg_op = 'UPDATE' and new.statut = old.statut then return new; end if;
  if new.statut not in ('reservee','annulee','annulee_tardive') then return new; end if;
  select coalesce(new.debut, s.debut) as debut, coalesce(new.fin, s.fin) as fin, s.coach_id, ac.nom as activite, a.profile_id, pa.prenom, pc.prenom as coach
    into r
    from slots s join activities ac on ac.id = coalesce(new.activity_id, s.activity_id)
    join adherents a on a.id = new.adherent_id join profiles pa on pa.id = a.profile_id
    left join profiles pc on pc.id = s.coach_id
   where s.id = new.slot_id;
  v_quand := interne.date_fr(r.debut) || case when new.fin is not null then ' (' || (extract(epoch from r.fin - r.debut) / 60)::int || ' min)' else '' end;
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

create or replace function interne.rappels_seances() returns integer
language plpgsql security definer set search_path = public as $$
declare b record; n int := 0; v_sujet text;
begin
  for b in
    select bk.id, bk.adherent_id, coalesce(bk.debut, s.debut) as debut, ac.nom as activite, ac.a_apporter, a.profile_id, p.prenom
      from bookings bk join slots s on s.id = bk.slot_id join activities ac on ac.id = coalesce(bk.activity_id, s.activity_id)
      join adherents a on a.id = bk.adherent_id join profiles p on p.id = a.profile_id
     where bk.statut = 'reservee' and bk.rappel_envoye_le is null
       and coalesce(bk.debut, s.debut) > now()
       and coalesce(bk.debut, s.debut) <= now() + make_interval(hours => interne.reglage_num('rappel_veille_h', 24)::int)
  loop
    v_sujet := 'Rappel : ' || b.activite || ', ' || interne.date_fr(b.debut);
    perform interne.email_profil(b.profile_id, b.adherent_id, 'rappel', v_sujet,
      interne.email_html(v_sujet, 'Bonjour ' || coalesce(b.prenom, '') || ',<br><br>À bientôt pour votre séance <b>' || b.activite || '</b>, le <b>'
        || interne.date_fr(b.debut) || '</b>.'
        || case when b.a_apporter is not null then '<br><br><b>À apporter :</b> ' || b.a_apporter else '' end
        || '<br><br>Un empêchement ? Annulez depuis l''appli pour libérer la place.', 'Voir mes séances', '/seances'));
    perform interne.notifier(b.profile_id, 'rappel', b.activite || ', ' || interne.date_fr(b.debut),
      coalesce('À apporter : ' || b.a_apporter, 'À bientôt ! Un empêchement ? Annulez depuis l''appli.'), '/seances');
    update bookings set rappel_envoye_le = now() where id = b.id;
    n := n + 1;
  end loop;
  return n;
end $$;
