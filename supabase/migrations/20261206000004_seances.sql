-- =====================================================================
-- Lot 3 : réservations, annulation, pointage, statuts de membre, avantages, invités
-- Toutes les règles sont dans la base (fonctions ci-dessous) et lisent les réglages :
-- l'appli n'a qu'à appeler reserver / annuler / pointer / inviter.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Statuts de membre et avantages (réglables par les coachs)
-- ---------------------------------------------------------------------
create table public.statuts_membre (
  code                 text primary key,
  libelle              text not null,
  description          text,
  couleur              text,
  ordre                int not null default 0,
  avance_reservation_j int not null default 0,   -- jours de réservation en avance en plus du délai normal
  remise_boutique_pct  int not null default 0
);

create table public.avantages (
  id           uuid primary key default gen_random_uuid(),
  statut_code  text not null references public.statuts_membre(code) on delete cascade,
  type         text not null check (type in ('seance_offerte','invite')),
  activity_id  uuid references public.activities(id),  -- séance offerte : activité concernée (vide = toutes)
  quantite     int not null check (quantite > 0),
  periode      text not null default 'mois' check (periode in ('mois','trimestre','an')),
  libelle      text not null,
  actif        boolean not null default true
);

alter table public.adherents add column statut_membre text not null default 'membre';
-- (clé étrangère vers statuts_membre ajoutée après l'insertion des statuts : voir la fin de seed.sql et ci-dessous)

create table public.invites (
  id           uuid primary key default gen_random_uuid(),
  adherent_id  uuid not null references public.adherents(id) on delete cascade,  -- qui invite
  slot_id      uuid not null references public.slots(id) on delete cascade,
  prenom       text not null,
  telephone    text,
  code         text not null unique default substr(md5(gen_random_uuid()::text), 1, 10),
  statut       text not null default 'prevu' check (statut in ('prevu','venu','absent','annule')),
  created_at   timestamptz not null default now()
);

-- Chaque utilisation d'un avantage (séance offerte ou invitation), pour les quotas et le suivi du coût.
create table public.avantages_utilises (
  id           uuid primary key default gen_random_uuid(),
  adherent_id  uuid not null references public.adherents(id) on delete cascade,
  avantage_id  uuid not null references public.avantages(id) on delete cascade,
  booking_id   uuid references public.bookings(id) on delete cascade,
  invite_id    uuid references public.invites(id) on delete cascade,
  utilise_le   timestamptz not null default now()
);
create index on public.avantages_utilises (adherent_id, avantage_id, utilise_le);

-- Réservation : avantage utilisé, séance créée au pointage, annulation tardive (séance due).
alter table public.bookings drop constraint bookings_statut_check;
alter table public.bookings add constraint bookings_statut_check
  check (statut in ('reservee','annulee','annulee_tardive','honoree','absente'));
alter table public.bookings add column avantage_id uuid references public.avantages(id);
alter table public.bookings add column session_id uuid references public.sessions(id) on delete set null;
alter table public.bookings add column modifie_le timestamptz;

-- Code du QR affiché à l'accueil : lisible par le staff seulement (un adhérent ne peut pas pointer de chez lui).
create table public.salle_secrets (
  cle    text primary key,
  valeur text not null
);
insert into public.salle_secrets values ('code_accueil', substr(md5(gen_random_uuid()::text), 1, 16));

-- ---------------------------------------------------------------------
-- Sécurité
-- ---------------------------------------------------------------------
alter table public.statuts_membre enable row level security;
alter table public.avantages enable row level security;
alter table public.invites enable row level security;
alter table public.avantages_utilises enable row level security;
alter table public.salle_secrets enable row level security;

create policy lecture on public.statuts_membre for select to authenticated using (true);
create policy gestion on public.statuts_membre for all to authenticated using (interne.est_staff()) with check (interne.est_staff());
create policy lecture on public.avantages for select to authenticated using (true);
create policy gestion on public.avantages for all to authenticated using (interne.est_staff()) with check (interne.est_staff());
create policy lecture on public.invites for select to authenticated using (interne.peut_voir_adherent(adherent_id));
create policy gestion on public.invites for all to authenticated using (interne.est_staff()) with check (interne.est_staff());
create policy lecture on public.avantages_utilises for select to authenticated using (interne.peut_voir_adherent(adherent_id));
create policy gestion on public.avantages_utilises for all to authenticated using (interne.est_staff()) with check (interne.est_staff());
create policy staff on public.salle_secrets for all to authenticated using (interne.est_staff()) with check (interne.est_staff());
revoke all on public.statuts_membre, public.avantages, public.invites, public.avantages_utilises, public.salle_secrets from anon;

-- L'adhérent ne réserve et n'annule plus directement : il passe par les fonctions (règles de délai, carnet, avantages).
drop policy if exists adherent_ajoute on public.bookings;
drop policy if exists adherent_annule on public.bookings;

-- ---------------------------------------------------------------------
-- Fonctions internes
-- ---------------------------------------------------------------------
create or replace function interne.reglage_num(p_cle text, p_defaut numeric) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce((select (valeur #>> '{}')::numeric from reglages where cle = p_cle), p_defaut)
$$;

/** Avantage disponible pour cet adhérent (statut, type, activité), quota de la période non atteint. */
create or replace function interne.avantage_dispo(p_adherent uuid, p_type text, p_activity uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select av.id
    from avantages av
    join adherents a on a.statut_membre = av.statut_code and a.id = p_adherent
   where av.actif and av.type = p_type
     and (av.activity_id is null or av.activity_id = p_activity)
     and (select count(*) from avantages_utilises u
           where u.adherent_id = p_adherent and u.avantage_id = av.id
             and u.utilise_le >= date_trunc(case av.periode when 'mois' then 'month' when 'trimestre' then 'quarter' else 'year' end,
                                            now() at time zone 'Europe/Paris') at time zone 'Europe/Paris') < av.quantite
   order by av.activity_id nulls last
   limit 1
$$;

/** Débite une séance du carnet le plus ancien encore crédité. Renvoie le carnet débité (null si aucun). */
create or replace function interne.debiter(p_adherent uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  select id into v from package_purchases
   where adherent_id = p_adherent and seances_restantes > 0
   order by achete_le limit 1 for update;
  if v is not null then
    update package_purchases set seances_restantes = seances_restantes - 1 where id = v;
  end if;
  return v;
end $$;

/** Séance honorée : crée la séance (journal) et débite le carnet, sauf si un avantage la rend gratuite. */
create or replace function interne.honorer(p_booking uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare b record; v_session uuid; v_carnet uuid;
begin
  select bk.*, s.debut, s.fin, s.activity_id, s.coach_id into b
    from bookings bk join slots s on s.id = bk.slot_id where bk.id = p_booking for update of bk;
  if b.statut = 'honoree' then return b.session_id; end if;
  if b.avantage_id is null then v_carnet := interne.debiter(b.adherent_id); end if;
  insert into sessions (adherent_id, activity_id, coach_id, date, duree_min, purchase_id)
  values (b.adherent_id, b.activity_id, b.coach_id, b.debut, extract(epoch from b.fin - b.debut)::int / 60, v_carnet)
  returning id into v_session;
  update bookings set statut = 'honoree', session_id = v_session, modifie_le = now() where id = p_booking;
  return v_session;
end $$;

-- ---------------------------------------------------------------------
-- Fonctions appelées par l'appli
-- ---------------------------------------------------------------------

/** Places prises sur un créneau (réservations actives + invités). */
create or replace function public.places_prises(p_slot uuid) returns int
language sql stable security definer set search_path = public as $$
  select (select count(*) from bookings where slot_id = p_slot and statut in ('reservee','honoree'))::int
       + (select count(*) from invites where slot_id = p_slot and statut in ('prevu','venu'))::int
$$;

/**
 * Réservation par l'adhérent.
 * Règles : créneau à venir et ouvert (délai réglable + avance selon le statut), place libre,
 * questionnaire de contre-indications validé pour EMS / cryothérapie,
 * séance offerte par un avantage si disponible, sinon une séance de carnet non déjà engagée.
 */
create or replace function public.reserver(p_slot uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_adh uuid := interne.mon_adherent_id();
  s record; v_avantage uuid; v_engagees int; v_solde int; v_ouverture int; v_id uuid;
begin
  if v_adh is null then raise exception 'Réservé aux adhérents'; end if;
  select sl.*, ac.nom, ac.necessite_screening into s from slots sl join activities ac on ac.id = sl.activity_id where sl.id = p_slot;
  if s.id is null then raise exception 'Créneau introuvable'; end if;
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
  if s.necessite_screening and not exists (
       select 1 from health_screening where adherent_id = v_adh and valide_le is not null) then
    raise exception '% : questionnaire de contre-indications à faire valider par votre coach', s.nom;
  end if;

  v_avantage := interne.avantage_dispo(v_adh, 'seance_offerte', s.activity_id);
  if v_avantage is null then
    -- Carnet : le solde doit couvrir aussi les réservations déjà prises (non offertes).
    select coalesce(sum(seances_restantes), 0) into v_solde from package_purchases where adherent_id = v_adh;
    select count(*) into v_engagees from bookings b join slots sl on sl.id = b.slot_id
     where b.adherent_id = v_adh and b.statut = 'reservee' and b.avantage_id is null;
    if v_solde - v_engagees <= 0 then
      raise exception 'Plus de séance disponible sur vos carnets : pensez à le recharger';
    end if;
  end if;

  insert into bookings (slot_id, adherent_id, statut, avantage_id)
  values (p_slot, v_adh, 'reservee', v_avantage)
  on conflict (slot_id, adherent_id) do update set statut = 'reservee', avantage_id = excluded.avantage_id, modifie_le = now()
  returning id into v_id;
  if v_avantage is not null then
    insert into avantages_utilises (adherent_id, avantage_id, booking_id) values (v_adh, v_avantage, v_id);
  end if;
  return jsonb_build_object('booking_id', v_id, 'offerte', v_avantage is not null);
end $$;

/**
 * Annulation par l'adhérent (ou par un coach, sans pénalité).
 * Avant le délai réglable (24 h par défaut) : gratuite, l'éventuel avantage est rendu.
 * Après : séance due (débitée du carnet, ou avantage consommé).
 */
create or replace function public.annuler(p_booking uuid, p_confirmer_tardive boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b record; v_delai numeric := interne.reglage_num('delai_annulation_h', 24); v_tardive boolean;
begin
  select bk.*, s.debut into b from bookings bk join slots s on s.id = bk.slot_id where bk.id = p_booking for update of bk;
  if b.id is null then raise exception 'Réservation introuvable'; end if;
  if not (b.adherent_id = interne.mon_adherent_id() or interne.est_staff()) then raise exception 'Non autorisé'; end if;
  if b.statut <> 'reservee' then raise exception 'Cette réservation ne peut plus être annulée'; end if;

  v_tardive := not interne.est_staff() and now() > b.debut - make_interval(hours => v_delai::int);
  if v_tardive and not p_confirmer_tardive then
    return jsonb_build_object('tardive', true, 'delai_h', v_delai);   -- l'appli demande confirmation
  end if;

  if v_tardive then
    if b.avantage_id is null then perform interne.debiter(b.adherent_id); end if;
    update bookings set statut = 'annulee_tardive', modifie_le = now() where id = p_booking;
  else
    delete from avantages_utilises where booking_id = p_booking;
    update bookings set statut = 'annulee', avantage_id = null, modifie_le = now() where id = p_booking;
  end if;
  return jsonb_build_object('tardive', v_tardive, 'annulee', true);
end $$;

/** Pointage par le coach : présent (séance créée et débitée) ou absent (séance due, selon le réglage). */
create or replace function public.pointer_coach(p_booking uuid, p_present boolean) returns void
language plpgsql security definer set search_path = public as $$
declare b record;
begin
  if not interne.est_staff() then raise exception 'Réservé aux coachs'; end if;
  select * into b from bookings where id = p_booking;
  if p_present then
    perform interne.honorer(p_booking);
  elsif b.statut = 'reservee' then
    if b.avantage_id is null and interne.reglage_num('absence_decomptee', 1) = 1 then perform interne.debiter(b.adherent_id); end if;
    update bookings set statut = 'absente', modifie_le = now() where id = p_booking;
  end if;
end $$;

/**
 * Pointage par l'adhérent en scannant le QR code affiché à l'accueil.
 * Le code n'est connu que du staff ; il faut une réservation qui commence dans l'heure (ou a commencé depuis moins de 30 min).
 */
create or replace function public.pointer_accueil(p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_adh uuid := interne.mon_adherent_id(); b record;
begin
  if v_adh is null then raise exception 'Connectez-vous à votre espace pour pointer'; end if;
  if p_code is distinct from (select valeur from salle_secrets where cle = 'code_accueil') then
    raise exception 'QR code non reconnu';
  end if;
  select bk.id, s.debut, ac.nom into b from bookings bk join slots s on s.id = bk.slot_id join activities ac on ac.id = s.activity_id
   where bk.adherent_id = v_adh and bk.statut = 'reservee'
     and s.debut between now() - interval '30 minutes' and now() + interval '60 minutes'
   order by s.debut limit 1;
  if b.id is null then
    raise exception 'Aucune séance réservée dans l''heure : voyez avec votre coach';
  end if;
  perform interne.honorer(b.id);
  return jsonb_build_object('activite', b.nom, 'debut', b.debut);
end $$;

/** Invitation d'une personne sur un créneau, avec l'avantage « invité » du statut. */
create or replace function public.inviter(p_slot uuid, p_prenom text, p_telephone text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_adh uuid := interne.mon_adherent_id(); s record; v_avantage uuid; v_inv record;
begin
  if v_adh is null then raise exception 'Réservé aux adhérents'; end if;
  if coalesce(trim(p_prenom), '') = '' then raise exception 'Prénom de l''invité obligatoire'; end if;
  select * into s from slots where id = p_slot;
  if s.id is null or s.debut <= now() then raise exception 'Créneau indisponible'; end if;
  if public.places_prises(p_slot) >= s.capacite then raise exception 'Séance complète'; end if;
  v_avantage := interne.avantage_dispo(v_adh, 'invite', null);
  if v_avantage is null then raise exception 'Aucune invitation disponible pour le moment'; end if;
  insert into invites (adherent_id, slot_id, prenom, telephone) values (v_adh, p_slot, trim(p_prenom), nullif(trim(p_telephone), ''))
  returning * into v_inv;
  insert into avantages_utilises (adherent_id, avantage_id, invite_id) values (v_adh, v_avantage, v_inv.id);
  return jsonb_build_object('invite_id', v_inv.id, 'code', v_inv.code);
end $$;

/** Annulation d'une invitation par l'adhérent qui l'a faite (l'avantage est rendu). */
create or replace function public.annuler_invitation(p_invite uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from invites where id = p_invite and statut = 'prevu'
                   and (adherent_id = interne.mon_adherent_id() or interne.est_staff())) then
    raise exception 'Invitation introuvable';
  end if;
  update invites set statut = 'annule' where id = p_invite;
  delete from avantages_utilises where invite_id = p_invite;
end $$;

/** Page publique de l'invitation (lien envoyé à l'invité) : seulement le strict nécessaire. */
create or replace function public.voir_invitation(p_code text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('prenom', i.prenom, 'statut', i.statut, 'debut', s.debut, 'activite', ac.nom,
                            'invite_par', p.prenom)
    from invites i join slots s on s.id = i.slot_id join activities ac on ac.id = s.activity_id
    join adherents a on a.id = i.adherent_id join profiles p on p.id = a.profile_id
   where i.code = p_code
$$;

/** Avantages de l'adhérent connecté pour la période en cours (jauges « mes avantages »). */
create or replace function public.mes_avantages(p_adherent uuid default null) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', av.id, 'libelle', av.libelle, 'type', av.type, 'quantite', av.quantite, 'periode', av.periode,
           'utilises', (select count(*) from avantages_utilises u where u.adherent_id = a.id and u.avantage_id = av.id
                          and u.utilise_le >= date_trunc(case av.periode when 'mois' then 'month' when 'trimestre' then 'quarter' else 'year' end,
                                                         now() at time zone 'Europe/Paris') at time zone 'Europe/Paris'))
           order by av.type, av.libelle), '[]'::jsonb)
    from adherents a join avantages av on av.statut_code = a.statut_membre and av.actif
   where a.id = coalesce(p_adherent, interne.mon_adherent_id())
     and interne.peut_voir_adherent(a.id)
$$;

/** Code du QR de l'accueil (staff) ; p_nouveau = true pour le changer (l'ancien QR ne marche plus). */
create or replace function public.code_accueil(p_nouveau boolean default false) returns text
language plpgsql security definer set search_path = public as $$
begin
  if not interne.est_staff() then raise exception 'Réservé aux coachs'; end if;
  if p_nouveau then
    update salle_secrets set valeur = substr(md5(gen_random_uuid()::text), 1, 16) where cle = 'code_accueil';
  end if;
  return (select valeur from salle_secrets where cle = 'code_accueil');
end $$;

revoke execute on function public.reserver(uuid), public.annuler(uuid, boolean), public.pointer_coach(uuid, boolean),
  public.pointer_accueil(text), public.inviter(uuid, text, text), public.annuler_invitation(uuid),
  public.mes_avantages(uuid), public.code_accueil(boolean), public.places_prises(uuid) from anon, public;
grant execute on function public.reserver(uuid), public.annuler(uuid, boolean), public.pointer_coach(uuid, boolean),
  public.pointer_accueil(text), public.inviter(uuid, text, text), public.annuler_invitation(uuid),
  public.mes_avantages(uuid), public.code_accueil(boolean), public.places_prises(uuid) to authenticated;
-- L'invité n'a pas de compte : la page d'invitation est lisible avec le seul code.
revoke execute on function public.voir_invitation(text) from public;
grant execute on function public.voir_invitation(text) to anon, authenticated;
revoke execute on function interne.reglage_num(text, numeric), interne.avantage_dispo(uuid, text, uuid),
  interne.debiter(uuid), interne.honorer(uuid) from public, anon, authenticated;

-- Statut « membre » par défaut, puis clé étrangère (appliquée après la création des statuts).
insert into public.statuts_membre (code, libelle, ordre) values ('membre', 'Membre', 3) on conflict do nothing;
alter table public.adherents add constraint adherents_statut_membre_fkey foreign key (statut_membre) references public.statuts_membre(code);

/** Créneaux à venir avec les places restantes (un adhérent ne voit pas les réservations des autres). */
create or replace function public.creneaux_disponibles(p_jours int default 14) returns table (
  id uuid, debut timestamptz, fin timestamptz, activity_id uuid, activite text, coach text,
  capacite int, places_restantes int, inscrit boolean, ouvert boolean)
language sql stable security definer set search_path = public as $$
  select s.id, s.debut, s.fin, s.activity_id, ac.nom, p.prenom, s.capacite,
         greatest(s.capacite - public.places_prises(s.id), 0),
         exists (select 1 from bookings b where b.slot_id = s.id and b.adherent_id = interne.mon_adherent_id() and b.statut in ('reservee','honoree')),
         s.debut <= now() + make_interval(days => (interne.reglage_num('reservation_ouverte_j', 14)
           + coalesce((select sm.avance_reservation_j from adherents a join statuts_membre sm on sm.code = a.statut_membre
                        where a.id = interne.mon_adherent_id()), 0))::int)
    from slots s join activities ac on ac.id = s.activity_id left join profiles p on p.id = s.coach_id
   where s.debut > now() and s.debut < now() + make_interval(days => p_jours) and auth.uid() is not null
   order by s.debut
$$;
revoke execute on function public.creneaux_disponibles(int) from anon, public;
grant execute on function public.creneaux_disponibles(int) to authenticated;
