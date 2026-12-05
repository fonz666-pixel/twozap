-- =====================================================================
-- Parcours de réservation complet : e-mails automatiques, rappel la veille,
-- questionnaire de santé (validation par le coach), carnet crédité par le coach.
-- Les e-mails sont mis en file (table emails) par la base, puis envoyés par la
-- fonction « courriel » (Brevo). Sans clé Brevo, ils restent « en attente » et
-- sont visibles par les coachs dans Réglages > E-mails envoyés.
-- =====================================================================

insert into public.reglages (cle, valeur, libelle) values
  ('site_url', '"https://twozap-demo.netlify.app"', 'Adresse de l''appli (liens dans les e-mails)'),
  ('email_expediteur', '{"nom": "Twozap", "email": ""}', 'Expéditeur des e-mails (adresse validée chez Brevo)'),
  ('email_copie_coach', 'true', 'Prévenir le coach du créneau à chaque réservation ou annulation'),
  ('rappel_veille_h', '24', 'Rappel de séance envoyé ce nombre d''heures avant')
on conflict (cle) do nothing;

create table public.emails (
  id           uuid primary key default gen_random_uuid(),
  type         text not null,                 -- reservation, annulation, rappel, carnet, questionnaire_valide, questionnaire_a_valider...
  adherent_id  uuid references public.adherents(id) on delete set null,
  destinataire text,                          -- vide : pas d'adresse connue
  nom          text,
  sujet        text not null,
  corps        text not null,                 -- HTML
  statut       text not null default 'en_attente' check (statut in ('en_attente','envoye','erreur','ignore')),
  erreur       text,
  essais       int not null default 0,
  cree_le      timestamptz not null default now(),
  envoye_le    timestamptz
);
create index on public.emails (statut, cree_le);
alter table public.emails enable row level security;
revoke all on public.emails from anon;
create policy staff on public.emails for select to authenticated using (interne.est_staff());

alter table public.bookings add column if not exists rappel_envoye_le timestamptz;

-- ---------------------------------------------------------------------
-- Mise en forme
-- ---------------------------------------------------------------------
/** « lundi 7 décembre à 10 h 00 » (heure de Paris). */
create or replace function interne.date_fr(p timestamptz) returns text
language sql immutable as $$
  select (array['dimanche','lundi','mardi','mercredi','jeudi','vendredi','samedi'])[extract(dow from p at time zone 'Europe/Paris')::int + 1]
      || ' ' || extract(day from p at time zone 'Europe/Paris')::int
      || ' ' || (array['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'])[extract(month from p at time zone 'Europe/Paris')::int]
      || ' à ' || to_char(p at time zone 'Europe/Paris', 'HH24 "h" MI')
$$;

/** Gabarit HTML commun (couleurs Twozap) avec bouton vers l'appli. */
create or replace function interne.email_html(p_titre text, p_texte text, p_bouton text default 'Ouvrir l''appli', p_chemin text default '/') returns text
language sql stable security definer set search_path = public as $$
  select '<div style="background:#110B08;padding:24px;font-family:Arial,sans-serif">'
      || '<div style="max-width:520px;margin:auto;background:#1C1511;border-radius:18px;padding:28px;color:#F3EAE1">'
      || '<div style="font-size:28px;font-weight:900;font-style:italic"><span style="color:#F29A2E">two</span><span style="color:#FCF8F2">zap</span></div>'
      || '<h1 style="font-size:22px;color:#FFFFFF;margin:18px 0 8px">' || p_titre || '</h1>'
      || '<div style="font-size:15px;line-height:1.5;color:#F3EAE1">' || p_texte || '</div>'
      || '<a href="' || coalesce((select valeur #>> '{}' from reglages where cle = 'site_url'), '') || p_chemin
      || '" style="display:inline-block;margin-top:22px;background:#F29A2E;color:#1A0D05;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:999px">'
      || p_bouton || '</a>'
      || '<p style="font-size:12px;color:#A8988B;margin-top:26px">Twozap · Coaching sportif de Patrice et Christophe Zapata</p>'
      || '</div></div>'
$$;

/** Met un e-mail en file pour un adhérent ou un profil (coach). */
create or replace function interne.email_profil(p_profil uuid, p_adherent uuid, p_type text, p_sujet text, p_corps text) returns void
language plpgsql security definer set search_path = public as $$
declare u record;
begin
  select au.email, coalesce(pr.prenom, '') as prenom into u from profiles pr left join auth.users au on au.id = pr.id where pr.id = p_profil;
  insert into emails (type, adherent_id, destinataire, nom, sujet, corps, statut)
  values (p_type, p_adherent, u.email, u.prenom, p_sujet, p_corps,
          case when u.email is null or u.email like '%@sans-email.example.com' or u.email like '%.demo@example.com' then 'ignore' else 'en_attente' end);
end $$;

-- ---------------------------------------------------------------------
-- Réservations : confirmation, annulation (adhérent + coach du créneau)
-- ---------------------------------------------------------------------
create or replace function interne.email_reservation() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record; v_quand text; v_type text; v_sujet text; v_texte text;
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

  if new.statut = 'reservee' then
    v_type := 'reservation';
    v_sujet := 'Réservation confirmée : ' || r.activite || ', ' || v_quand;
    v_texte := 'Bonjour ' || coalesce(r.prenom, '') || ',<br><br>Votre séance <b>' || r.activite || '</b> est réservée pour le <b>' || v_quand || '</b>'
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

  -- Copie au coach du créneau.
  if r.coach_id is not null and coalesce((select (valeur #>> '{}')::boolean from reglages where cle = 'email_copie_coach'), true) then
    perform interne.email_profil(r.coach_id, new.adherent_id, v_type || '_coach',
      (case when new.statut = 'reservee' then 'Nouvelle réservation' else 'Annulation' end) || ' : ' || coalesce(r.prenom, '') || ', ' || r.activite || ', ' || v_quand,
      interne.email_html(case when new.statut = 'reservee' then 'Nouvelle réservation' else 'Annulation' end,
        coalesce(r.prenom, '') || ' · <b>' || r.activite || '</b> · ' || v_quand
        || case when new.statut = 'annulee_tardive' then '<br>Annulation tardive : séance décomptée.' else '' end,
        'Voir le planning', '/coach/planning'));
  end if;
  return new;
end $$;

create trigger email_reservation after insert or update of statut on public.bookings
  for each row execute function interne.email_reservation();

-- ---------------------------------------------------------------------
-- Carnet crédité
-- ---------------------------------------------------------------------
create or replace function interne.email_carnet() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record; v_sujet text;
begin
  select a.profile_id, p.prenom, pk.nom as offre into r
    from adherents a join profiles p on p.id = a.profile_id join packages pk on pk.id = new.package_id where a.id = new.adherent_id;
  v_sujet := 'Votre carnet est rechargé : ' || new.seances_total || ' séance' || case when new.seances_total > 1 then 's' else '' end;
  perform interne.email_profil(r.profile_id, new.adherent_id, 'carnet', v_sujet,
    interne.email_html(v_sujet, 'Bonjour ' || coalesce(r.prenom, '') || ',<br><br><b>' || r.offre || '</b> : ' || new.seances_total
      || ' séance(s) ajoutée(s) à votre carnet. Vous pouvez réserver vos prochaines séances dans l''appli.', 'Réserver une séance', '/seances'));
  return new;
end $$;
create trigger email_carnet after insert on public.package_purchases for each row execute function interne.email_carnet();

-- ---------------------------------------------------------------------
-- Questionnaire de santé : prévenir le coach, puis l'adhérent une fois validé
-- ---------------------------------------------------------------------
create or replace function interne.email_questionnaire() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  select a.profile_id, a.coach_id, p.prenom, p.nom into r from adherents a join profiles p on p.id = a.profile_id where a.id = new.adherent_id;
  if tg_op = 'INSERT' and r.coach_id is not null then
    perform interne.email_profil(r.coach_id, new.adherent_id, 'questionnaire_a_valider',
      'Questionnaire de santé à valider : ' || coalesce(r.prenom, '') || ' ' || coalesce(r.nom, ''),
      interne.email_html('Questionnaire à valider', coalesce(r.prenom, '') || ' a rempli son questionnaire de contre-indications (EMS, cryothérapie).'
        || case when exists (select 1 from jsonb_each_text(new.reponses) where value = 'true') then '<br><b>Au moins une contre-indication est cochée.</b>' else '<br>Aucune contre-indication cochée.' end,
        'Ouvrir sa fiche', '/coach/adherent/' || new.adherent_id));
  elsif tg_op = 'UPDATE' and new.valide_le is not null and old.valide_le is null then
    perform interne.email_profil(r.profile_id, new.adherent_id, 'questionnaire_valide', 'Votre questionnaire de santé est validé',
      interne.email_html('Questionnaire validé', 'Bonjour ' || coalesce(r.prenom, '') || ',<br><br>Votre coach a validé votre questionnaire : vous pouvez réserver les séances EMS et cryothérapie.',
        'Réserver une séance', '/seances'));
  end if;
  return new;
end $$;
create trigger email_questionnaire after insert or update of valide_le on public.health_screening
  for each row execute function interne.email_questionnaire();

/** Validation du questionnaire par le coach. */
create or replace function public.valider_questionnaire(p_questionnaire uuid) returns void
language plpgsql security definer set search_path = public as $$
declare q record;
begin
  select * into q from health_screening where id = p_questionnaire;
  if q.id is null or not interne.peut_gerer_adherent(q.adherent_id) then raise exception 'Questionnaire introuvable'; end if;
  update health_screening set valide_le = now(), valide_par = auth.uid() where id = p_questionnaire and valide_le is null;
end $$;
revoke all on function public.valider_questionnaire(uuid) from anon, public;
grant execute on function public.valider_questionnaire(uuid) to authenticated;

/** Carnet ajouté par le coach (réglé à la salle : espèces, carte, chèque...). */
create or replace function public.crediter_carnet(p_adherent uuid, p_package uuid, p_prix_cents int default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare pk record; v uuid;
begin
  if not interne.peut_gerer_adherent(p_adherent) then raise exception 'Non autorisé'; end if;
  select * into pk from packages where id = p_package and actif;
  if pk.id is null or pk.nb_seances <= 0 then raise exception 'Offre invalide'; end if;
  insert into package_purchases (adherent_id, package_id, seances_total, seances_restantes, prix_paye_cents)
  values (p_adherent, p_package, pk.nb_seances, pk.nb_seances, coalesce(p_prix_cents, pk.prix_cents)) returning id into v;
  return v;
end $$;
revoke all on function public.crediter_carnet(uuid, uuid, int) from anon, public;
grant execute on function public.crediter_carnet(uuid, uuid, int) to authenticated;

-- ---------------------------------------------------------------------
-- Rappel la veille (appelé chaque quart d'heure par pg_cron)
-- ---------------------------------------------------------------------
create or replace function interne.rappels_seances() returns int
language plpgsql security definer set search_path = public as $$
declare b record; n int := 0; v_sujet text;
begin
  for b in
    select bk.id, bk.adherent_id, s.debut, ac.nom as activite, a.profile_id, p.prenom
      from bookings bk join slots s on s.id = bk.slot_id join activities ac on ac.id = s.activity_id
      join adherents a on a.id = bk.adherent_id join profiles p on p.id = a.profile_id
     where bk.statut = 'reservee' and bk.rappel_envoye_le is null
       and s.debut > now() and s.debut <= now() + make_interval(hours => interne.reglage_num('rappel_veille_h', 24)::int)
  loop
    v_sujet := 'Rappel : ' || b.activite || ', ' || interne.date_fr(b.debut);
    perform interne.email_profil(b.profile_id, b.adherent_id, 'rappel', v_sujet,
      interne.email_html(v_sujet, 'Bonjour ' || coalesce(b.prenom, '') || ',<br><br>À bientôt pour votre séance <b>' || b.activite || '</b>, le <b>'
        || interne.date_fr(b.debut) || '</b>.<br>Un empêchement ? Annulez depuis l''appli pour libérer la place.', 'Voir mes séances', '/seances'));
    update bookings set rappel_envoye_le = now() where id = b.id;
    n := n + 1;
  end loop;
  return n;
end $$;
