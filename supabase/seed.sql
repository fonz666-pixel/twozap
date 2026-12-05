-- =====================================================================
-- Twozap : données de démonstration (100 % fictives)
-- Relançable : efface TOUTES les données (POC, données fictives) puis les recrée.
-- Les dates sont calculées par rapport à aujourd'hui, la démo reste à jour.
-- Comptes : <prenom>.demo@example.com, mot de passe : Twozap-demo-2026
-- =====================================================================

-- Nettoyage (ordre inverse des dépendances)
delete from auth.users where email like '%.demo@example.com';
truncate public.reglages, public.methode_etapes, public.activities, public.packages, public.products,
         public.promotions, public.contents, public.inbody_column_map, public.program_templates,
         public.avantages, public.invites, public.avantages_utilises,  -- statuts_membre gardé (référencé par adherents)
         public.slots cascade;

select setseed(0.42);

-- ---------------------------------------------------------------------
-- Réglages (modifiables dans l'espace coach)
-- ---------------------------------------------------------------------
insert into public.reglages (cle, valeur, libelle, hypothese) values
 ('coachs_voient_tous',           'true',  'Chaque coach voit tous les adhérents (sinon : seulement les siens)', true),
 ('alerte_carnet_seances',        '2',     'Alerte quand il reste ce nombre de séances ou moins', true),
 ('alerte_carnet_jours',          '10',    'Alerte quand le carnet sera vide dans moins de ce nombre de jours', true),
 ('alerte_inactif_jours',         '14',    'Adhérent signalé inactif après ce nombre de jours sans séance', true),
 ('periodicite_bilan_debutant_j', '30',    'Jours entre deux bilans pour un débutant', true),
 ('periodicite_bilan_suite_j',    '90',    'Jours entre deux bilans ensuite', true),
 ('score_forme_poids',            '{"sommeil":30,"fatigue":30,"douleurs":25,"motivation":15}', 'Poids du score de forme (en %)', true),
 ('score_forme_seuils',           '{"vert":70,"orange":45}', 'Score de forme : vert à partir de, orange à partir de (sinon rouge)', true),
 ('contre_indications',           '["Stimulateur cardiaque (pacemaker) ou défibrillateur","Grossesse en cours","Épilepsie","Maladie cardiaque ou hypertension non traitée","Opération chirurgicale récente (moins de 6 mois)","Phlébite ou thrombose","Cancer en cours de traitement","Syndrome de Raynaud ou intolérance au froid (cryothérapie)"]',
                                           'Questions du questionnaire de contre-indications (EMS, cryothérapie)', true);

insert into public.methode_etapes (ordre, nom, description, couleur) values
 (1, 'Écoute',     'On fait connaissance : objectifs, antécédents, rythme de vie.', '#F2A33A'),
 (2, 'Analyse',    'Bilan InBody, tests physiques, test VO2 max si besoin.',       '#E07B24'),
 (3, 'Adaptation', 'Programme sur mesure, ajusté à la forme du jour.',            '#B5541B'),
 (4, 'Évolution',  'Bilans réguliers et réajustement des objectifs.',             '#6B3A1E');

insert into public.activities (nom, categorie, duree_min, necessite_screening, actif, ordre) values
 ('EMS Miha Bodytec',              'EMS',          25, true,  true,  1),
 ('EMS Xbody',                     'EMS',          25, true,  true,  2),
 ('Power Plate',                   'Renforcement', 30, false, true,  3),
 ('Circuit training',              'Cardio',       45, false, true,  4),
 ('Cardio boxe',                   'Cardio',       45, false, true,  5),
 ('Pilates',                       'Bien-être',    45, false, true,  6),
 ('Strong Men',                    'Renforcement', 60, false, true,  7),
 ('Relaxation (fauteuil massant)', 'Récupération', 20, false, true,  8),
 ('Cryothérapie corps entier',     'Récupération',  5, true,  true,  9),
 ('Ceinture Slim Sonic',           'Bien-être',    30, false, false, 10);  -- à confirmer (post de 2019)

-- Tarifs du site (2016-2019), à faire valider par les coachs
insert into public.packages (nom, type, nb_seances, prix_cents, avantages, reserve_nouveaux, ordre) values
 ('3 premières séances', 'carnet',        3,  10000, 'Tenue EMS prêtée', true, 1),
 ('Carnet 5 séances',    'carnet',        5,  25000, 'Tenue EMS à 35 €', false, 2),
 ('Carnet 10 séances',   'carnet',       10,  49000, 'Tenue EMS à 35 €', false, 3),
 ('Carnet 20 séances',   'carnet',       20,  92000, 'Tenue EMS offerte', false, 4),
 ('Carnet 30 séances',   'carnet',       30, 132000, 'Tenue EMS offerte', false, 5),
 ('Carnet 40 séances',   'carnet',       40, 168000, 'Tenue EMS offerte', false, 6),
 ('Test VO2 max',        'test',          0,  11000, 'Vélo + masque, zones de fréquence cardiaque personnelles', false, 7),
 ('Carte cadeau 50 €',   'carte_cadeau',  0,   5000, null, false, 8),
 ('Carte cadeau 100 €',  'carte_cadeau',  0,  10000, null, false, 9);

insert into public.products (nom, description, prix_cents, stock) values
 ('Tenue EMS',                 'Tenue personnelle pour les séances d''électrostimulation.', 3500, 12),
 ('Gourde isotherme',          'Garde l''eau fraîche pendant toute la séance.',             1800, 25),
 ('Lot de bandes élastiques',  'Trois résistances, pour travailler à la maison.',            2500, 15),
 ('Rouleau de massage',        'Pour la récupération entre deux séances.',                   2900, 10);

insert into public.promotions (titre, texte, debut, fin, cible, code, remise_pct) values
 ('Offre de Noël',           '-10 % sur les carnets de 20 séances et plus, jusqu''au 31 décembre.', current_date - 5, current_date + 26, 'tous', 'NOEL10', 10),
 ('Votre carnet se termine', 'Renouvelez maintenant : la tenue EMS vous est offerte.',             current_date - 30, current_date + 60, 'carnet_bientot_vide', 'RENOUVELLE', null),
 ('Bilan VO2 max',           'Connaissez vos zones de fréquence cardiaque : test à 99 € ce mois-ci.', current_date - 2, current_date + 28, 'performance', 'VO2DEC', 10);

insert into public.contents (type, titre, theme, resume, mis_en_avant, publie_le) values
 ('video',   'Bien placer son dos pendant le gainage',     'technique',    'Les trois erreurs les plus fréquentes et comment les corriger.', true,  now() - interval '2 days'),
 ('video',   'Échauffement de 8 minutes avant la séance',  'technique',    'À faire chez vous ou en arrivant à la salle.',                  false, now() - interval '9 days'),
 ('video',   'Récupérer après une séance d''EMS',          'recuperation', 'Hydratation, sommeil, étirements doux.',                         false, now() - interval '16 days'),
 ('video',   'Le rouleau de massage, mode d''emploi',      'recuperation', 'Mollets, cuisses, dos : les bons gestes.',                       false, now() - interval '23 days'),
 ('article', 'Bien s''hydrater à l''entraînement',         'nutrition',    'Conseils généraux, sans régime ni promesse chiffrée.',           false, now() - interval '30 days'),
 ('article', 'Twozap fête ses 10 ans à Bordeaux',          'actus',        'Retour sur dix ans de coaching au 360 avenue du Maréchal de Lattre de Tassigny.', false, now() - interval '40 days');

-- Correspondance des colonnes Lookin'Body 120 (français et anglais)
insert into public.inbody_column_map (colonne_fichier, champ, unite) values
 ('ID', 'inbody_id', null), ('Nom', 'nom', null), ('Name', 'nom', null),
 ('Date du test', 'date_test', null), ('Test Date / Time', 'date_test', null),
 ('Poids', 'poids', 'kg'), ('Weight', 'poids', 'kg'),
 ('Masse musculaire squelettique', 'masse_musculaire', 'kg'), ('SMM (Skeletal Muscle Mass)', 'masse_musculaire', 'kg'),
 ('Masse grasse', 'masse_grasse', 'kg'), ('BFM (Body Fat Mass)', 'masse_grasse', 'kg'),
 ('Pourcentage de masse grasse', 'masse_grasse_pct', '%'), ('PBF (Percent Body Fat)', 'masse_grasse_pct', '%'),
 ('Eau corporelle totale', 'eau', 'L'), ('TBW (Total Body Water)', 'eau', 'L'),
 ('IMC', 'imc', 'kg/m²'), ('BMI', 'imc', 'kg/m²'),
 ('Aire de graisse viscérale', 'graisse_viscerale', 'cm²'), ('VFA (Visceral Fat Area)', 'graisse_viscerale', 'cm²'),
 ('Métabolisme de base', 'metabolisme_base', 'kcal'), ('BMR (Basal Metabolic Rate)', 'metabolisme_base', 'kcal');

insert into public.program_templates (nom, public_cible, description, duree_semaines, etapes) values
 ('Bien-être 12 semaines', 'bien_etre', 'Remise en forme progressive, EMS et renforcement.', 12,
  '[{"etape":"Écoute","semaines":1,"objectifs":["Fixer un objectif réaliste"]},{"etape":"Analyse","semaines":1,"objectifs":["Bilan InBody initial"]},{"etape":"Adaptation","semaines":6,"objectifs":["2 séances par semaine"]},{"etape":"Évolution","semaines":4,"objectifs":["Bilan et réajustement"]}]'),
 ('Performance 16 semaines', 'performance', 'Préparation physique d''un compétiteur.', 16,
  '[{"etape":"Écoute","semaines":1,"objectifs":["Calendrier de compétition"]},{"etape":"Analyse","semaines":1,"objectifs":["InBody, VO2 max, tests"]},{"etape":"Adaptation","semaines":10,"objectifs":["3 séances par semaine"]},{"etape":"Évolution","semaines":4,"objectifs":["Affûtage"]}]');

-- ---------------------------------------------------------------------
-- Comptes (coachs et adhérents)
-- ---------------------------------------------------------------------
create or replace function pg_temp.compte(p_email text, p_prenom text, p_nom text) returns uuid
language plpgsql as $$
declare v uuid := gen_random_uuid();
begin
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                          confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', v, 'authenticated', 'authenticated', p_email,
          extensions.crypt('Twozap-demo-2026', extensions.gen_salt('bf')), now(),
          '{"provider":"email","providers":["email"]}', jsonb_build_object('prenom', p_prenom, 'nom', p_nom),
          now(), now(), '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, created_at, updated_at, last_sign_in_at)
  values (gen_random_uuid(), v, v::text,
          jsonb_build_object('sub', v::text, 'email', p_email, 'email_verified', true),
          'email', now(), now(), now());
  return v;
end $$;

do $$
declare
  v_patrice uuid; v_christophe uuid;
  r record; v_user uuid; v_adh uuid; v_ass uuid; v_achat uuid;
  v_carnet3 uuid := (select id from public.packages where nb_seances = 3);
  v_debut timestamptz; v_jours int; v_nb_bilans int; i int; k int; t numeric;
  v_date timestamptz; v_reste int; v_size_pkg uuid; v_poids numeric; v_mg numeric; v_mm numeric;
  v_acts uuid[]; v_act uuid; v_ech int;
begin
  v_patrice    := pg_temp.compte('patrice.demo@example.com', 'Patrice', 'Zapata');
  v_christophe := pg_temp.compte('christophe.demo@example.com', 'Christophe', 'Zapata');
  update public.profiles set role = 'coach', telephone = '06 00 00 00 01' where id = v_patrice;
  update public.profiles set role = 'coach', telephone = '06 00 00 00 02' where id = v_christophe;

  -- Paramètres des 8 adhérents fictifs :
  -- nb = séances déjà faites, carnet = taille des carnets achetés après les 3 premières séances,
  -- poids/mg/mm = départ, d_* = évolution totale sur la période.
  for r in select * from (values
    ('sophie',  'Sophie',  'Marchand', 'F', 42, 'bien_etre',   'Amincissement',                    2.0, 34, 20, v_christophe, 78.0, 34.0, 25.0, -5.5, -4.5,  0.6, 165, false, 'TZ-1001'),
    ('julie',   'Julie',   'Bernard',  'F', 29, 'bien_etre',   'Tonification',                     2.0, 24, 10, v_christophe, 61.0, 27.0, 24.0, -1.0, -3.0,  1.0, 168, false, 'TZ-1002'),
    ('camille', 'Camille', 'Roux',     'F', 34, 'bien_etre',   'Remise en forme après grossesse',  1.5, 19, 10, v_christophe, 70.0, 33.0, 23.0, -3.5, -3.5,  0.8, 163, false, 'TZ-1003'),
    ('michel',  'Michel',  'Garnier',  'H', 67, 'bien_etre',   'Mobilité et équilibre (senior)',   1.0, 25, 20, v_christophe, 84.0, 27.0, 31.0, -2.0, -2.0,  0.7, 176, false, 'TZ-1004'),
    ('thomas',  'Thomas',  'Lefèvre',  'H', 26, 'performance', 'Rugby amateur : puissance et vitesse', 3.0, 55, 30, v_patrice, 92.0, 16.0, 44.0,  1.5, -2.0, 2.2, 183, true,  'TZ-1005'),
    ('nicolas', 'Nicolas', 'Faure',    'H', 38, 'performance', 'Course à pied : semi-marathon en 1 h 35', 2.0, 41, 20, v_patrice, 74.0, 18.0, 34.0, -2.5, -3.0, 0.5, 178, true, 'TZ-1006'),
    ('yanis',   'Yanis',   'Benali',   'H', 24, 'performance', 'Boxe : catégorie des moins de 75 kg', 3.0, 58, 40, v_patrice, 77.5, 14.0, 37.0, -2.0, -2.5, 0.8, 177, true, 'TZ-1007'),
    ('antoine', 'Antoine', 'Moreau',   'H', 45, 'bien_etre',   'Remise en forme',                  2.0, 32, 10, v_patrice,    88.0, 26.0, 33.0, -3.0, -2.5,  0.5, 180, false, 'TZ-1008')
  ) as p(cle, prenom, nom, sexe, age, pub, objectif, freq, nb, carnet, coach, poids0, mg0, mm0, dpoids, dmg, dmm, taille, vo2, inbody)
  loop
    v_user := pg_temp.compte(r.cle || '.demo@example.com', r.prenom, r.nom);
    update public.profiles set
      telephone = '06 00 00 1' || lpad((random()::numeric*99)::int::text, 2, '0') || ' ' || lpad((random()::numeric*99)::int::text, 2, '0'),
      date_naissance = (current_date - (r.age * 365 + (random()::numeric*300)::int)),
      sexe = r.sexe, coach_id = r.coach, consentement_le = now() - interval '120 days'
    where id = v_user;

    -- Date d'entrée : de quoi faire nb séances au rythme freq, plus une marge
    v_jours := ceil(r.nb / r.freq * 7)::int + 5;
    v_debut := date_trunc('day', now()) - make_interval(days => v_jours) + interval '9 hours';

    insert into public.adherents (profile_id, coach_id, public_cible, objectif_principal, objectifs_secondaires,
                                  date_entree, etape_id, frequence_cible, periodicite_bilan_j, inbody_id)
    values (v_user, r.coach, r.pub, r.objectif,
            case when r.pub = 'performance' then array['Prévenir les blessures','Améliorer la récupération']
                 else array['Retrouver de l''énergie','Mieux dormir'] end,
            v_debut::date,
            (select id from public.methode_etapes where ordre = case when v_jours > 120 then 4 when v_jours > 60 then 3 else 2 end),
            r.freq, case when v_jours > 120 then 90 else 30 end, r.inbody)
    returning id into v_adh;

    -- Contre-indications : rempli et validé à l'entrée
    insert into public.health_screening (adherent_id, rempli_le, reponses, consentement_signe, valide_par, valide_le)
    values (v_adh, v_debut, '{}', true, r.coach, v_debut + interval '1 hour');

    -- Programme
    insert into public.programs (adherent_id, template_id, debut, objectifs)
    values (v_adh, (select id from public.program_templates where public_cible = r.pub), v_debut::date, array[r.objectif]);

    -- Bilans : initial puis tous les 30 jours
    v_nb_bilans := least(5, v_jours / 30 + 1);
    for i in 0 .. v_nb_bilans - 1 loop
      t := i::numeric / greatest(v_nb_bilans - 1, 1);           -- avancement de 0 à 1
      v_date := v_debut + make_interval(days => i * 30);
      insert into public.assessments (adherent_id, date, type, coach_id, notes)
      values (v_adh, v_date, case when i = 0 then 'initial' else 'mensuel' end, r.coach,
              case when i = 0 then 'Bilan d''entrée.' else 'Progression conforme au programme.' end)
      returning id into v_ass;

      v_poids := round((r.poids0 + r.dpoids * t + (random()::numeric - 0.5) * 0.6)::numeric, 1);
      v_mg    := round((r.mg0 + r.dmg * t + (random()::numeric - 0.5) * 0.6)::numeric, 1);   -- % de masse grasse
      v_mm    := round((r.mm0 + r.dmm * t + (random()::numeric - 0.5) * 0.3)::numeric, 1);
      insert into public.measurements (assessment_id, adherent_id, type, valeur, unite, source)
      select v_ass, v_adh, m.type, m.valeur, m.unite, case when i % 2 = 0 then 'import_lb120' else 'saisie' end
      from (values
        ('poids',             v_poids, 'kg'),
        ('masse_grasse_pct',  v_mg, '%'),
        ('masse_grasse',      round(v_poids * v_mg / 100, 1), 'kg'),
        ('masse_musculaire',  v_mm, 'kg'),
        ('eau',               round(v_poids * (1 - v_mg / 100) * 0.73, 1), 'L'),
        ('imc',               round(v_poids / power(r.taille / 100.0, 2), 1), 'kg/m²'),
        ('graisse_viscerale', round(v_mg * 3.2 + (random()::numeric - 0.5) * 4, 0), 'cm²'),
        ('metabolisme_base',  round(370 + 21.6 * v_poids * (1 - v_mg / 100), 0), 'kcal'),
        ('tour_taille',       round(r.taille * 0.45 + v_mg * 0.6 + (random()::numeric - 0.5), 1), 'cm')
      ) as m(type, valeur, unite);

      insert into public.fitness_tests (assessment_id, adherent_id, test, resultat, unite)
      select v_ass, v_adh, f.test, f.res, f.unite from (values
        ('gainage',   round(case when r.pub = 'performance' then 120 else 45 end * (1 + 0.5 * t) + random()::numeric * 5), 's'),
        ('souplesse', round((case when r.age > 60 then -4 else 2 end + 6 * t + random()::numeric)::numeric, 1), 'cm')
      ) as f(test, res, unite);
      if r.pub = 'performance' then
        insert into public.fitness_tests (assessment_id, adherent_id, test, resultat, unite)
        values (v_ass, v_adh, 'vma', round((15.0 + 1.2 * t + random()::numeric * 0.3)::numeric, 1), 'km/h');
      end if;
      if r.vo2 and i = 0 then
        insert into public.fitness_tests (assessment_id, adherent_id, test, resultat, unite)
        values (v_ass, v_adh, 'vo2max', 52 + (random()::numeric * 6)::int, 'ml/kg/min');
        insert into public.hr_zones (adherent_id, date, vo2max, fc_repos, fc_max, zones)
        values (v_adh, v_date::date, 55, 52, 194,
          '[{"zone":1,"min":105,"max":124,"nom":"Récupération"},{"zone":2,"min":125,"max":144,"nom":"Endurance"},{"zone":3,"min":145,"max":162,"nom":"Tempo"},{"zone":4,"min":163,"max":178,"nom":"Seuil"},{"zone":5,"min":179,"max":194,"nom":"VO2 max"}]');
      end if;
    end loop;

    -- Activités pratiquées selon le public
    v_acts := array(select id from public.activities where actif and nom = any(
      case when r.pub = 'performance'
           then array['Strong Men','Circuit training','Cardio boxe','Power Plate','Cryothérapie corps entier']
           when r.age > 60 then array['Pilates','Power Plate','Relaxation (fauteuil massant)']
           else array['EMS Miha Bodytec','EMS Xbody','Power Plate','Pilates','Circuit training'] end));

    -- Séances : la première carte de 3 séances, puis des carnets de taille « carnet ».
    -- Chaque séance débite 1 séance du carnet actif le plus ancien.
    v_size_pkg := (select id from public.packages where type = 'carnet' and nb_seances = r.carnet);
    insert into public.package_purchases (adherent_id, package_id, achete_le, seances_total, seances_restantes, prix_paye_cents)
    values (v_adh, v_carnet3, v_debut - interval '1 day', 3, 3, 10000) returning id into v_achat;
    v_reste := 3;
    for k in 0 .. r.nb - 1 loop
      if v_reste = 0 then
        v_date := v_debut + make_interval(days => floor(k * 7 / r.freq)::int) - interval '1 hour';
        insert into public.package_purchases (adherent_id, package_id, achete_le, seances_total, seances_restantes, prix_paye_cents)
        values (v_adh, v_size_pkg, v_date, r.carnet, r.carnet, (select prix_cents from public.packages where id = v_size_pkg))
        returning id into v_achat;
        v_reste := r.carnet;
      end if;
      v_date := v_debut + make_interval(days => floor(k * 7 / r.freq)::int, hours => (random()::numeric * 9)::int);
      v_act  := v_acts[1 + floor(random()::numeric * array_length(v_acts, 1))::int];
      insert into public.sessions (adherent_id, activity_id, coach_id, date, duree_min, intensite, ressenti, note_coach, purchase_id)
      values (v_adh, v_act, r.coach, v_date, (select duree_min from public.activities where id = v_act),
              4 + (random()::numeric * 5)::int,
              (array['Bonne séance','Difficile mais efficace','Un peu fatigué','Très bonne énergie','Jambes lourdes'])[1 + (random()::numeric * 4)::int],
              case when random()::numeric < 0.3 then 'Charges augmentées.' end, v_achat);
      v_reste := v_reste - 1;
      update public.package_purchases set seances_restantes = v_reste where id = v_achat;

      -- Questionnaire de forme avant les séances des 6 dernières semaines
      if v_date > now() - interval '42 days' then
        insert into public.readiness_checks (adherent_id, date, sommeil, fatigue, douleurs, motivation)
        values (v_adh, v_date - interval '2 hours',
                2 + (random()::numeric * 3)::int, 1 + (random()::numeric * 3)::int, 1 + (random()::numeric * 2)::int, 3 + (random()::numeric * 2)::int);
      end if;
    end loop;

    -- Données de montre simulées : 8 semaines
    for i in 0 .. 55 loop
      insert into public.device_data (adherent_id, source, type, date, valeur) values
        (v_adh, 'simulation', 'fc_repos',  current_date - i, round((case when r.pub = 'performance' then 50 else 64 end) + i * 0.04 + (random()::numeric - 0.5) * 6)),
        (v_adh, 'simulation', 'vfc',       current_date - i, round((case when r.pub = 'performance' then 72 else 42 end) - i * 0.05 + (random()::numeric - 0.5) * 14)),
        (v_adh, 'simulation', 'sommeil_h', current_date - i, round((6.2 + random()::numeric * 2)::numeric, 1)),
        (v_adh, 'simulation', 'pas',       current_date - i, round(5000 + random()::numeric * 8000));
    end loop;

    -- Un message du coach
    insert into public.messages (adherent_id, auteur_id, texte, created_at)
    values (v_adh, r.coach, 'Bonjour ' || r.prenom || ', ton dernier bilan est en ligne : on en parle à la prochaine séance.', now() - interval '3 days');
  end loop;

  -- Yanis : forme du jour basse ce matin (pour montrer l'alerte rouge)
  insert into public.readiness_checks (adherent_id, date, sommeil, fatigue, douleurs, motivation, commentaire)
  select a.id, now() - interval '1 hour', 1, 5, 4, 2, 'Douleur à l''épaule droite depuis le sparring de samedi.'
  from public.adherents a join public.profiles p on p.id = a.profile_id where p.prenom = 'Yanis';

  -- Créneaux des 14 prochains jours (lundi à samedi, 9 h à 19 h)
  insert into public.slots (coach_id, activity_id, debut, fin, capacite)
  select case when extract(hour from h) :: int % 2 = 0 then v_patrice else v_christophe end,
         (select id from public.activities where actif order by ordre offset (extract(doy from h)::int + extract(hour from h)::int) % 9 limit 1),
         h, h + interval '45 minutes', 2
  from generate_series(date_trunc('day', now()) + interval '1 day 9 hours',
                       date_trunc('day', now()) + interval '14 days 18 hours', interval '1 hour') h
  where extract(isodow from h) < 7 and extract(hour from h) between 9 and 18;

  -- Quelques réservations à venir
  insert into public.bookings (slot_id, adherent_id)
  select distinct on (a.id) s.id, a.id
  from public.adherents a
  join lateral (select id from public.slots order by debut offset (abs(hashtext(a.id::text)) % 20) limit 1) s on true;
end $$;


-- ---------------------------------------------------------------------
-- Lot 3 : règles de réservation, statuts de membre et avantages
-- ---------------------------------------------------------------------
insert into public.reglages (cle, valeur, libelle, hypothese) values
 ('delai_annulation_h',    '24', 'Annulation gratuite jusqu''à ce nombre d''heures avant la séance (après : séance due)', true),
 ('reservation_ouverte_j', '14', 'Réservations ouvertes ce nombre de jours avant la séance', true),
 ('absence_decomptee',     '1',  'Absence sans annulation décomptée du carnet (1 = oui, 0 = non)', true);

insert into public.statuts_membre (code, libelle, description, couleur, ordre, avance_reservation_j, remise_boutique_pct) values
 ('fondateur', 'Membre fondateur', 'A soutenu la création de la salle', '#F6B84B', 1, 14, 15),
 ('premium',   'Premium',          'Formule premium',                    '#D8741F', 2, 7,  10),
 ('membre',    'Membre',           null,                                 '#8E8983', 3, 0,  0)
on conflict (code) do update set libelle = excluded.libelle, description = excluded.description, couleur = excluded.couleur,
  ordre = excluded.ordre, avance_reservation_j = excluded.avance_reservation_j, remise_boutique_pct = excluded.remise_boutique_pct;

-- [HYPOTHÈSE] avantages d'exemple, à fixer par les coachs.
insert into public.avantages (statut_code, type, activity_id, quantite, periode, libelle)
select 'fondateur', 'seance_offerte', id, 2, 'mois', 'Cryothérapie offerte' from public.activities where nom like 'Cryoth%'
union all select 'fondateur', 'invite', null, 1, 'mois', 'Invité de votre choix'
union all select 'premium', 'seance_offerte', id, 1, 'mois', 'Cryothérapie offerte' from public.activities where nom like 'Cryoth%'
union all select 'premium', 'invite', null, 1, 'trimestre', 'Invité de votre choix';

-- Sophie : fondatrice ; Yanis : premium (pour la démonstration).
update public.adherents set statut_membre = 'fondateur'
 where profile_id = (select id from public.profiles where prenom = 'Sophie' and role = 'adherent' limit 1);
update public.adherents set statut_membre = 'premium'
 where profile_id = (select id from public.profiles where prenom = 'Yanis' and role = 'adherent' limit 1);


-- ---------------------------------------------------------------------
-- Cahier des charges POC : bibliothèque, programmes, historique, montre (données fictives)
-- ---------------------------------------------------------------------
do $$
declare
  v_full uuid; v_haut uuid; v_gainage uuid; a record; v_prog uuid; s int; e uuid; k int;
begin
  delete from public.programme_seances; delete from public.series_realisees; delete from public.entrainements;
  delete from public.seance_exercices; delete from public.seances_types; delete from public.exercices;
  delete from public.habitudes; delete from public.bilans_hebdo;
  delete from public.device_data where source = 'simulation';

  insert into public.exercices (nom, consigne, groupe_musculaire, materiel) values
   ('Squat goblet', 'Dos droit, talons au sol, descendre sous la parallèle.', 'Jambes', 'Kettlebell'),
   ('Fentes marchées', 'Genou arrière qui frôle le sol, buste droit.', 'Jambes', 'Haltères'),
   ('Soulevé de terre roumain', 'Hanches vers l''arrière, dos neutre, barre près des jambes.', 'Ischios', 'Barre'),
   ('Hip thrust', 'Pousser par les talons, serrer les fessiers en haut.', 'Fessiers', 'Barre'),
   ('Développé couché haltères', 'Omoplates serrées, descendre lentement.', 'Pectoraux', 'Haltères'),
   ('Tirage horizontal', 'Tirer les coudes vers les hanches.', 'Dos', 'Poulie'),
   ('Développé militaire', 'Gainage serré, ne pas cambrer.', 'Épaules', 'Haltères'),
   ('Pompes', 'Corps aligné, poitrine au sol.', 'Pectoraux', 'Poids du corps'),
   ('Rowing TRX', 'Corps gainé, tirer la poitrine vers les poignées.', 'Dos', 'TRX'),
   ('Gainage ventral', 'Bassin aligné, respirer.', 'Abdominaux', 'Poids du corps'),
   ('Gainage latéral', 'Hanche haute, épaule au-dessus du coude.', 'Abdominaux', 'Poids du corps'),
   ('Mountain climbers', 'Genoux vers la poitrine, rythme régulier.', 'Cardio', 'Poids du corps'),
   ('Rameur', 'Jambes, dos, bras ; puis l''inverse au retour.', 'Cardio', 'Rameur'),
   ('Burpees', 'Poitrine au sol, saut bras tendus.', 'Cardio', 'Poids du corps');

  insert into public.seances_types (nom, description, duree_min) values
   ('Zapata Full body', 'Séance complète, tout le corps.', 50) returning id into v_full;
  insert into public.seances_types (nom, description, duree_min) values
   ('Zapata Haut du corps', 'Poussée et tirage.', 45) returning id into v_haut;
  insert into public.seances_types (nom, description, duree_min) values
   ('Zapata Gainage et cardio', 'Ceinture abdominale et souffle.', 35) returning id into v_gainage;

  insert into public.seance_exercices (seance_type_id, ordre, exercice_id, series, repetitions, charge_kg, repos_s)
  select v_full, o, (select id from public.exercices where nom = n), se, r, c::numeric, rp from (values
    (1, 'Squat goblet', 4, '10', 16, 90), (2, 'Soulevé de terre roumain', 3, '10', 30, 90),
    (3, 'Développé couché haltères', 3, '10', 12, 75), (4, 'Tirage horizontal', 3, '12', 35, 75),
    (5, 'Gainage ventral', 3, '40 s', null, 45)) x(o, n, se, r, c, rp);
  insert into public.seance_exercices (seance_type_id, ordre, exercice_id, series, repetitions, charge_kg, repos_s)
  select v_haut, o, (select id from public.exercices where nom = n), se, r, c::numeric, rp from (values
    (1, 'Développé couché haltères', 4, '8-10', 14, 90), (2, 'Rowing TRX', 4, '12', null, 60),
    (3, 'Développé militaire', 3, '10', 8, 75), (4, 'Pompes', 3, 'max', null, 60)) x(o, n, se, r, c, rp);
  insert into public.seance_exercices (seance_type_id, ordre, exercice_id, series, repetitions, charge_kg, repos_s)
  select v_gainage, o, (select id from public.exercices where nom = n), se, r, c::numeric, rp from (values
    (1, 'Rameur', 3, '500 m', null, 60), (2, 'Mountain climbers', 3, '30 s', null, 30),
    (3, 'Gainage latéral', 3, '30 s', null, 30), (4, 'Burpees', 3, '10', null, 45)) x(o, n, se, r, c, rp);

  for a in select id from public.adherents loop
    -- Programme de 4 semaines commencé ce lundi : lundi full body, mercredi haut du corps, samedi gainage.
    insert into public.programs (adherent_id, nom, debut, fin, actif)
    values (a.id, 'Programme Zapata · 4 semaines', date_trunc('week', current_date)::date,
            date_trunc('week', current_date)::date + 27, true) returning id into v_prog;
    for s in 1..4 loop
      insert into public.programme_seances (program_id, semaine, jour, seance_type_id) values
        (v_prog, s, 1, v_full), (v_prog, s, 3, v_haut), (v_prog, s, 6, v_gainage);
    end loop;
    -- Données de montre simulées sur 30 jours.
    insert into public.device_data (adherent_id, source, type, date, valeur)
    select a.id, 'simulation', t, d::date,
           case t when 'pas' then round(5000 + random() * 7000) when 'sommeil_h' then round((6 + random() * 2.3)::numeric, 1)
                  else round(55 + random() * 10) end
      from generate_series(current_date - 29, current_date, interval '1 day') d, unnest(array['pas','sommeil_h','fc_repos']) t
    on conflict do nothing;
  end loop;

  -- Historique de Sophie : deux full body passés (le squat progresse) pour montrer courbes et records.
  for a in select ad.id from public.adherents ad join public.profiles p on p.id = ad.profile_id where p.prenom = 'Sophie' loop
    for k in 1..2 loop
      insert into public.entrainements (adherent_id, seance_type_id, debut, fin, ressenti, statut)
      values (a.id, v_full, now() - (21 - k * 7) * interval '1 day' - interval '2 hours', now() - (21 - k * 7) * interval '1 day' - interval '1 hour', 3 + k - 1, 'termine')
      returning id into e;
      insert into public.series_realisees (entrainement_id, adherent_id, exercice_id, numero, charge_kg, repetitions)
      select e, a.id, (select id from public.exercices where nom = 'Squat goblet'), n, 12 + k * 2, 10 from generate_series(1, 4) n;
      insert into public.series_realisees (entrainement_id, adherent_id, exercice_id, numero, charge_kg, repetitions)
      select e, a.id, (select id from public.exercices where nom = 'Développé couché haltères'), n, 8 + k, 10 from generate_series(1, 3) n;
    end loop;
    insert into public.messages (adherent_id, auteur_id, texte, created_at)
    select a.id, p.id, 'Bravo pour cette semaine Sophie ! Samedi, on garde le gainage, et pense à boire 1,5 L par jour.', now() - interval '3 hours'
      from public.profiles p where p.prenom = 'Christophe' and p.role in ('coach','admin') limit 1;
  end loop;
end $$;

-- Anciens programmes du lot 1 (sans séances) : désactivés ; activité récente pour la démo du tableau « à traiter ».
update public.programs set actif = false where nom is null;
do $$
declare a record; i int := 0; ps record;
begin
  for a in select ad.id, p.prenom from public.adherents ad join public.profiles p on p.id = ad.profile_id where p.prenom not in ('Antoine', 'Sophie') order by p.prenom loop
    i := i + 1;
    for ps in select s.id, s.jour, s.seance_type_id, pr.debut from public.programme_seances s join public.programs pr on pr.id = s.program_id
               where pr.adherent_id = a.id and pr.actif and pr.nom is not null and s.semaine = 1 and s.jour < extract(isodow from current_date)
                 and (s.jour = 1 and i % 3 <> 0 or s.jour = 3 and i % 2 = 0) loop
      insert into public.entrainements (adherent_id, seance_type_id, programme_seance_id, debut, fin, ressenti, statut)
      values (a.id, ps.seance_type_id, ps.id, ps.debut + (ps.jour - 1) + time '18:00', ps.debut + (ps.jour - 1) + time '18:50', 3 + i % 3, 'termine');
      insert into public.sessions (adherent_id, date, duree_min, ressenti) values (a.id, ps.debut + (ps.jour - 1) + time '18:00', 50, (3 + i % 3) || '/5');
    end loop;
    if i % 2 = 1 then
      insert into public.bilans_hebdo (adherent_id, semaine, poids, energie, sommeil, difficultes)
      values (a.id, date_trunc('week', current_date)::date - 7, null, 3 + i % 3, 3, null) on conflict do nothing;
    end if;
  end loop;
end $$;
