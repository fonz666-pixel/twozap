-- Publications (photos et vidéos), stages et offres entreprises, réglages expliqués,
-- tableau de pilotage, un seul scan pour la séance et la cryo.

-- ---------------------------------------------------------------------
-- Médias des publications : stockage public (images et vidéos), écriture par les coachs
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('publications', 'publications', true, 104857600)
on conflict (id) do nothing;
create policy publications_lecture on storage.objects for select using (bucket_id = 'publications');
create policy publications_ajout on storage.objects for insert to authenticated with check (bucket_id = 'publications' and interne.est_staff());
create policy publications_maj on storage.objects for update to authenticated using (bucket_id = 'publications' and interne.est_staff());
create policy publications_suppr on storage.objects for delete to authenticated using (bucket_id = 'publications' and interne.est_staff());

alter table public.promotions add column if not exists lien text;
alter table public.contents add column if not exists visuel_url text;
alter table public.contents add column if not exists texte text;
alter table public.contents drop constraint if exists contents_type_check;
alter table public.contents add constraint contents_type_check check (type in ('video','article','photo'));

-- ---------------------------------------------------------------------
-- Stages, ateliers et team building
-- ---------------------------------------------------------------------
create table if not exists public.evenements (
  id            uuid primary key default gen_random_uuid(),
  titre         text not null,
  categorie     text not null default 'stage' check (categorie in ('stage','atelier','team_building','evenement')),
  public_cible  text not null default 'adherents' check (public_cible in ('adherents','entreprises','tous')),
  accroche      text,
  description   text,
  programme     jsonb not null default '[]',      -- [{ "heure": "9h00", "titre": "...", "detail": "..." }]
  debut         timestamptz,                       -- vide : sur demande (entreprises)
  fin           timestamptz,
  lieu          text,
  places        int check (places > 0),
  prix_texte    text,                              -- « 45 € », « Sur devis »…
  visuel_url    text,
  actif         boolean not null default true,
  cree_le       timestamptz not null default now()
);
alter table public.evenements enable row level security;
create policy lecture on public.evenements for select to authenticated using (actif or interne.est_staff());
create policy gestion on public.evenements for all to authenticated using (interne.est_staff()) with check (interne.est_staff());

create table if not exists public.inscriptions_evenement (
  id            uuid primary key default gen_random_uuid(),
  evenement_id  uuid not null references public.evenements(id) on delete cascade,
  adherent_id   uuid references public.adherents(id) on delete cascade,
  -- Demande d'entreprise (ou d'un adhérent pour son entreprise)
  entreprise    text,
  contact       text,
  email         text,
  telephone     text,
  personnes     int not null default 1 check (personnes between 1 and 500),
  date_souhaitee text,
  message       text,
  statut        text not null default 'nouvelle' check (statut in ('nouvelle','confirmee','traitee','annulee')),
  cree_le       timestamptz not null default now()
);
create unique index if not exists inscriptions_evenement_unique on public.inscriptions_evenement (evenement_id, adherent_id)
  where adherent_id is not null and entreprise is null;
alter table public.inscriptions_evenement enable row level security;
create policy staff on public.inscriptions_evenement for all to authenticated using (interne.est_staff()) with check (interne.est_staff());
create policy adherent_lecture on public.inscriptions_evenement for select to authenticated using (adherent_id = interne.mon_adherent_id());

/** Places prises sur un événement (inscriptions d'adhérents non annulées). */
create or replace function public.places_evenement(p_evt uuid) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(sum(personnes), 0)::int from inscriptions_evenement
   where evenement_id = p_evt and entreprise is null and statut in ('nouvelle','confirmee','traitee')
$$;
grant execute on function public.places_evenement(uuid) to authenticated;

/** Prévient les coachs par e-mail. */
create or replace function interne.email_coachs(p_type text, p_sujet text, p_texte text, p_chemin text) returns void
language plpgsql security definer set search_path = public as $$
declare c record;
begin
  for c in select id from profiles where role in ('coach','admin') loop
    perform interne.email_profil(c.id, null, p_type, p_sujet, interne.email_html(p_sujet, p_texte, 'Voir dans l''appli', p_chemin));
  end loop;
end $$;

/**
 * Inscription d'un adhérent à un stage, ou demande pour une entreprise (p_entreprise renseigné).
 * Les coachs sont prévenus par e-mail ; l'adhérent reçoit une confirmation.
 */
create or replace function public.s_inscrire_evenement(p_evt uuid, p_personnes int default 1, p_message text default null,
  p_entreprise text default null, p_contact text default null, p_email text default null, p_telephone text default null,
  p_date text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_adh uuid := interne.mon_adherent_id(); e record; v_id uuid; v_prenom text; v_pro boolean;
begin
  if v_adh is null then raise exception 'Réservé aux adhérents'; end if;
  select * into e from evenements where id = p_evt and actif;
  if e.id is null then raise exception 'Événement introuvable'; end if;
  v_pro := nullif(trim(coalesce(p_entreprise, '')), '') is not null;
  if not v_pro then
    if e.public_cible = 'entreprises' then raise exception 'Indiquez le nom de l''entreprise'; end if;
    if e.debut is not null and e.debut < now() then raise exception 'Cet événement est passé'; end if;
    if exists (select 1 from inscriptions_evenement where evenement_id = p_evt and adherent_id = v_adh and entreprise is null and statut <> 'annulee') then
      raise exception 'Vous êtes déjà inscrit';
    end if;
    if e.places is not null and public.places_evenement(p_evt) + greatest(1, coalesce(p_personnes, 1)) > e.places then
      raise exception 'Plus assez de places : contactez votre coach';
    end if;
    delete from inscriptions_evenement where evenement_id = p_evt and adherent_id = v_adh and entreprise is null and statut = 'annulee';
  end if;

  insert into inscriptions_evenement (evenement_id, adherent_id, entreprise, contact, email, telephone, personnes, date_souhaitee, message)
  values (p_evt, v_adh, nullif(trim(coalesce(p_entreprise, '')), ''), nullif(trim(coalesce(p_contact, '')), ''),
          nullif(trim(coalesce(p_email, '')), ''), nullif(trim(coalesce(p_telephone, '')), ''),
          greatest(1, coalesce(p_personnes, 1)), nullif(trim(coalesce(p_date, '')), ''), nullif(trim(coalesce(p_message, '')), ''))
  returning id into v_id;

  select pr.prenom || coalesce(' ' || pr.nom, '') into v_prenom from adherents a join profiles pr on pr.id = a.profile_id where a.id = v_adh;
  perform interne.email_coachs(case when v_pro then 'demande_entreprise' else 'inscription_stage' end,
    case when v_pro then 'Demande entreprise : ' || e.titre else 'Nouvelle inscription : ' || e.titre end,
    coalesce(v_prenom, 'Un adhérent')
      || case when v_pro then ' transmet une demande pour <b>' || p_entreprise || '</b>' || coalesce(' (' || p_contact || ')', '')
              || coalesce(', ' || p_email, '') || coalesce(', ' || p_telephone, '')
              else ' s''inscrit' end
      || ' à <b>' || e.titre || '</b>, ' || greatest(1, coalesce(p_personnes, 1)) || ' personne(s).'
      || coalesce('<br>Date souhaitée : ' || nullif(trim(p_date), ''), '')
      || coalesce('<br>Message : ' || nullif(trim(p_message), ''), ''),
    '/coach/evenements');
  return jsonb_build_object('id', v_id, 'entreprise', v_pro);
end $$;
grant execute on function public.s_inscrire_evenement(uuid, int, text, text, text, text, text, text) to authenticated;

/** Annulation de son inscription par l'adhérent. */
create or replace function public.annuler_inscription_evenement(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update inscriptions_evenement set statut = 'annulee'
   where id = p_id and adherent_id = interne.mon_adherent_id() and entreprise is null;
  if not found then raise exception 'Inscription introuvable'; end if;
end $$;
grant execute on function public.annuler_inscription_evenement(uuid) to authenticated;

-- Offres tirées des présentations de Patrice et Christophe (Drive).
insert into public.evenements (titre, categorie, public_cible, accroche, description, programme, lieu, prix_texte)
select 'Journée team building', 'team_building', 'entreprises',
  'Une journée sport et cohésion pour vos équipes, encadrée par Patrice et Christophe Zapata.',
  'Des activités adaptées à tous les profils pour renforcer les liens entre collaborateurs : bilan et défis individuels, ateliers boxe autour du dépassement de soi, déjeuner équilibré préparé par un chef, et le Défi Marathon en équipe, basé sur la meilleure performance mondiale du marathon. Clôture avec remise des médailles et apéritif de produits régionaux.',
  '[{"heure":"8h30","titre":"Accueil","detail":"Présentation de la journée et de l''encadrement"},
    {"heure":"9h00","titre":"Petit-déjeuner complet","detail":"Un moment convivial pour bien démarrer"},
    {"heure":"9h30","titre":"Brise-glace","detail":"Présentation rapide de chaque participant"},
    {"heure":"10h00","titre":"Bilan et défis individuels","detail":"Bilan physiologique individuel, tests ludiques"},
    {"heure":"11h00","titre":"Le goût de l''effort","detail":"Échauffement et initiation à la boxe avec des ateliers ludiques"},
    {"heure":"12h30","titre":"Déjeuner « Goût de l''effort »","detail":"Repas équilibré et diététique préparé par un chef"},
    {"heure":"15h00","titre":"Défi Marathon","detail":"Séance cardio-musculaire en équipe sur une durée basée sur un record mondial"},
    {"heure":"17h30","titre":"Médailles et apéritif","detail":"Clôture festive et dégustation de produits régionaux"}]'::jsonb,
  'Dans vos locaux ou chez Twozap', 'Sur devis'
where not exists (select 1 from public.evenements where titre = 'Journée team building');

insert into public.evenements (titre, categorie, public_cible, accroche, description, programme, lieu, prix_texte)
select 'Atelier bilan bien-être en entreprise', 'atelier', 'entreprises',
  'Un bilan physique et émotionnel personnalisé de 40 minutes pour chaque collaborateur.',
  'Des tests reconnus, accessibles à tous et non invasifs, pour évaluer le bien-être physique et émotionnel des équipes. Chaque participant repart avec une meilleure connaissance de lui-même et ses axes d''amélioration. Concepts abordés : les trois âges (chronologique, biologique, ressenti), génétique et épigénétique. Confidentialité respectée.',
  '[{"heure":"5 min","titre":"Présentation","detail":"La démarche et les objectifs du bilan"},
    {"heure":"15 min","titre":"Bilan physiologique","detail":"Impédancemétrie (composition corporelle), vitalité (souffle, posture), force, mobilité et stabilité des jambes"},
    {"heure":"15 min","titre":"Bilan cognitif","detail":"Mémoire, réactivité (jeux de lumière inspirés de la F1 et du MotoGP), questionnaire sur la charge mentale"},
    {"heure":"5 min","titre":"Échange","detail":"Questions et premier aperçu des résultats"}]'::jsonb,
  'Dans vos locaux', 'Sur devis'
where not exists (select 1 from public.evenements where titre = 'Atelier bilan bien-être en entreprise');

-- ---------------------------------------------------------------------
-- Réglages expliqués : groupe, explication, type de saisie
-- ---------------------------------------------------------------------
alter table public.reglages add column if not exists groupe text;
alter table public.reglages add column if not exists aide text;
alter table public.reglages add column if not exists unite text;
alter table public.reglages add column if not exists ordre int;

update public.reglages r set groupe = v.g, aide = v.a, unite = v.u, ordre = v.o
from (values
  ('reservation_ouverte_j', 'Réservations', 'Jusqu''à combien de jours à l''avance un adhérent peut réserver. Certains statuts (VIP…) ont quelques jours de plus.', 'jours', 1),
  ('delai_annulation_h', 'Réservations', 'Avant ce délai, l''annulation est gratuite. Après, la séance est décomptée du carnet.', 'heures', 2),
  ('absence_decomptee', 'Réservations', 'Oui : une absence (non excusée) est décomptée du carnet comme une séance faite.', null, 3),
  ('attente_limite_h', 'Réservations', 'Une place libérée moins de ce délai avant la séance n''est plus proposée à la liste d''attente.', 'heures', 4),
  ('durees_reservation', 'Réservations', 'Durées proposées à l''adhérent quand il réserve une plage horaire.', 'minutes', 5),
  ('heure_ouverture', 'Ouverture', 'Heure de la première séance possible (si un jour n''a pas d''horaires propres).', null, 10),
  ('heure_fermeture', 'Ouverture', 'Heure de fin de la dernière séance.', null, 11),
  ('ouverture_semaines', 'Ouverture', 'Nombre de semaines ouvertes automatiquement à l''avance selon les horaires de la semaine type.', 'semaines', 12),
  ('places_1_coach', 'Ouverture', 'Nombre d''adhérents en même temps avec un seul coach.', 'places', 13),
  ('places_2_coachs', 'Ouverture', 'Nombre d''adhérents en même temps avec deux coachs.', 'places', 14),
  ('rappel_veille_h', 'Messages', 'Le rappel (e-mail et notification) part ce nombre d''heures avant la séance.', 'heures', 20),
  ('email_copie_coach', 'Messages', 'Oui : le coach du créneau reçoit une copie de chaque réservation et annulation.', null, 21),
  ('alerte_carnet_seances', 'Alertes', 'Un carnet est « bientôt vide » quand il reste ce nombre de séances ou moins.', 'séances', 30),
  ('alerte_carnet_jours', 'Alertes', 'Ou quand, au rythme de l''adhérent, il sera vide dans ce nombre de jours.', 'jours', 31),
  ('alerte_inactif_jours', 'Alertes', 'Un adhérent est « inactif » sans séance depuis ce nombre de jours.', 'jours', 32),
  ('periodicite_bilan_debutant_j', 'Bilans', 'Délai entre deux bilans pour un nouvel adhérent.', 'jours', 40),
  ('periodicite_bilan_suite_j', 'Bilans', 'Délai entre deux bilans ensuite.', 'jours', 41),
  ('coachs_voient_tous', 'Coachs', 'Oui : chaque coach voit tous les adhérents. Non : seulement les siens.', null, 50)
) as v(cle, g, a, u, o)
where r.cle = v.cle;

-- ---------------------------------------------------------------------
-- Un seul scan à l'accueil : toutes les réservations de l'heure (séance + cryo…)
-- ---------------------------------------------------------------------
create or replace function public.pointer_accueil(p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_adh uuid := interne.mon_adherent_id(); b record; v_noms text[] := '{}'; v_premier timestamptz;
begin
  if v_adh is null then raise exception 'Connectez-vous à votre espace pour pointer'; end if;
  if p_code is distinct from (select valeur from salle_secrets where cle = 'code_accueil') then raise exception 'QR code non reconnu'; end if;
  for b in select bk.id, coalesce(bk.debut, s.debut) as debut, ac.nom
             from bookings bk join slots s on s.id = bk.slot_id join activities ac on ac.id = coalesce(bk.activity_id, s.activity_id)
            where bk.adherent_id = v_adh and bk.statut = 'reservee'
              and coalesce(bk.debut, s.debut) between now() - interval '30 minutes' and now() + interval '3 hours'
            order by coalesce(bk.debut, s.debut) loop
    -- La première réservation doit commencer dans l'heure ; les suivantes s'enchaînent (cryo après la séance…).
    if v_premier is null then
      if b.debut > now() + interval '60 minutes' then exit; end if;
      v_premier := b.debut;
    elsif b.debut > v_premier + interval '3 hours' then exit;
    end if;
    perform interne.honorer(b.id);
    v_noms := v_noms || b.nom;
  end loop;
  if v_premier is null then raise exception 'Aucune séance réservée dans l''heure : voyez avec votre coach'; end if;
  return jsonb_build_object('activite', array_to_string(v_noms, ' + '), 'debut', v_premier, 'nombre', cardinality(v_noms));
end $$;

-- ---------------------------------------------------------------------
-- Tableau de pilotage des coachs
-- ---------------------------------------------------------------------
create or replace function public.pilotage(p_debut date, p_fin date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d timestamptz; f timestamptz; v jsonb;
begin
  if not interne.est_staff() then raise exception 'Réservé aux coachs'; end if;
  d := p_debut::timestamp at time zone 'Europe/Paris';
  f := (p_fin + 1)::timestamp at time zone 'Europe/Paris';
  with r as (
    select bk.statut, coalesce(bk.debut, s.debut) as debut, ac.nom as activite, ac.compte_place, bk.adherent_id
      from bookings bk join slots s on s.id = bk.slot_id join activities ac on ac.id = coalesce(bk.activity_id, s.activity_id)
     where coalesce(bk.debut, s.debut) >= d and coalesce(bk.debut, s.debut) < f
  )
  select jsonb_build_object(
    'seances', (select count(*) from sessions where date >= d and date < f),
    'absences', (select count(*) from r where statut = 'absente'),
    'annulations_tardives', (select count(*) from r where statut = 'annulee_tardive'),
    'annulations', (select count(*) from r where statut = 'annulee'),
    'a_venir', (select count(*) from r where statut = 'reservee' and debut > now()),
    'adherents_venus', (select count(distinct adherent_id) from sessions where date >= d and date < f),
    'par_activite', coalesce((select jsonb_agg(jsonb_build_object('nom', nom, 'n', n) order by n desc)
                                from (select ac.nom, count(*) n from sessions se join activities ac on ac.id = se.activity_id
                                       where se.date >= d and se.date < f group by ac.nom) x), '[]'),
    'par_heure', coalesce((select jsonb_agg(jsonb_build_object('jour', j, 'heure', h, 'n', n))
                             from (select extract(isodow from date at time zone 'Europe/Paris')::int j,
                                          extract(hour from date at time zone 'Europe/Paris')::int h, count(*) n
                                     from sessions where date >= d and date < f group by 1, 2) x), '[]'),
    'ventes_cents', (select coalesce(sum(prix_paye_cents), 0) from package_purchases where achete_le >= d and achete_le < f)
                  + (select coalesce(sum(total_cents), 0) from orders where statut = 'payee' and created_at >= d and created_at < f),
    'ventes', coalesce((select jsonb_agg(jsonb_build_object('nom', pk.nom, 'n', n, 'cents', c) order by c desc)
                          from (select package_id, count(*) n, coalesce(sum(prix_paye_cents), 0) c from package_purchases
                                 where achete_le >= d and achete_le < f group by package_id) x
                          join packages pk on pk.id = x.package_id), '[]'),
    'nouveaux', (select count(*) from adherents where date_entree >= p_debut and date_entree <= p_fin),
    'adherents_actifs', (select count(*) from adherents where statut = 'actif'),
    'carnets_a_relancer', coalesce((
      select jsonb_agg(jsonb_build_object('adherent_id', a.id, 'nom', trim(coalesce(pr.prenom, '') || ' ' || coalesce(pr.nom, '')),
                                          'solde', x.solde, 'telephone', pr.telephone) order by x.solde)
        from (select adherent_id, sum(seances_restantes)::int solde from package_purchases group by adherent_id) x
        join adherents a on a.id = x.adherent_id and a.statut = 'actif'
        join profiles pr on pr.id = a.profile_id
       where x.solde <= interne.reglage_num('alerte_carnet_seances', 2)), '[]'),
    'inactifs', coalesce((
      select jsonb_agg(jsonb_build_object('adherent_id', a.id, 'nom', trim(coalesce(pr.prenom, '') || ' ' || coalesce(pr.nom, '')),
                                          'derniere', y.derniere, 'telephone', pr.telephone) order by y.derniere nulls first)
        from adherents a join profiles pr on pr.id = a.profile_id
        left join (select adherent_id, max(date) derniere from sessions group by adherent_id) y on y.adherent_id = a.id
       where a.statut = 'actif'
         and coalesce(y.derniere, a.date_entree::timestamptz) < now() - make_interval(days => interne.reglage_num('alerte_inactif_jours', 14)::int)), '[]'),
    'demandes', (select count(*) from inscriptions_evenement where statut = 'nouvelle')
  ) into v;
  return v;
end $$;
grant execute on function public.pilotage(date, date) to authenticated;
