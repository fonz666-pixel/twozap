-- =====================================================================
-- Twozap, lot 2 : saisie des bilans et import Lookin'Body 120
-- =====================================================================

-- Date et heure exactes du test InBody : sert à repérer les doublons
-- (même adhérent, même date et même heure => ligne ignorée).
alter table public.measurements add column if not exists mesure_le timestamptz;
create unique index if not exists measurements_doublon_import
  on public.measurements (adherent_id, type, mesure_le) where mesure_le is not null;

-- Listes du formulaire de bilan : modifiables par les coachs (pas en dur dans l'écran).
insert into public.reglages (cle, valeur, libelle, hypothese) values
 ('mesures_bilan', '[
   {"type":"poids","libelle":"Poids","unite":"kg"},
   {"type":"masse_grasse_pct","libelle":"Masse grasse","unite":"%"},
   {"type":"masse_grasse","libelle":"Masse grasse (kg)","unite":"kg"},
   {"type":"masse_musculaire","libelle":"Masse musculaire squelettique","unite":"kg"},
   {"type":"eau","libelle":"Eau corporelle totale","unite":"L"},
   {"type":"imc","libelle":"IMC","unite":"kg/m²"},
   {"type":"graisse_viscerale","libelle":"Aire de graisse viscérale","unite":"cm²"},
   {"type":"metabolisme_base","libelle":"Métabolisme de base","unite":"kcal"},
   {"type":"tour_taille","libelle":"Tour de taille","unite":"cm"},
   {"type":"fc_repos","libelle":"FC de repos","unite":"bpm"}]',
  'Mesures proposées dans un bilan (type, libellé, unité)', false),
 ('tests_bilan', '[
   {"test":"gainage","libelle":"Gainage","unite":"s"},
   {"test":"souplesse","libelle":"Souplesse","unite":"cm"},
   {"test":"vma","libelle":"VMA","unite":"km/h"},
   {"test":"vo2max","libelle":"VO2 max","unite":"ml/kg/min"}]',
  'Tests physiques proposés dans un bilan', false),
 ('zones_fc_pct', '[50,60,70,80,90,100]',
  'Zones de FC : bornes en % de la réserve cardiaque (méthode de Karvonen), de la zone 1 à la zone 5', true)
on conflict (cle) do nothing;

-- ---------------------------------------------------------------------
-- Enregistrement d'un bilan complet en une seule opération.
-- p = { adherent_id, date, type, notes,
--       mesures: {type: valeur}, tests: {test: valeur},
--       vo2: {vo2max, fc_repos, fc_max} }
-- Les unités viennent des réglages mesures_bilan / tests_bilan.
-- Sécurité : la fonction s'exécute avec les droits de l'appelant (RLS).
-- ---------------------------------------------------------------------
create or replace function public.enregistrer_bilan(p jsonb) returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  v_bilan uuid;
  v_adh uuid := (p->>'adherent_id')::uuid;
  v_unites jsonb := (select valeur from reglages where cle = 'mesures_bilan');
  v_unites_t jsonb := (select valeur from reglages where cle = 'tests_bilan');
  v_pct jsonb := coalesce((select valeur from reglages where cle = 'zones_fc_pct'), '[50,60,70,80,90,100]');
  k text; v text; fcr numeric; fcm numeric; i int; zones jsonb := '[]';
begin
  if not interne.peut_gerer_adherent(v_adh) then
    raise exception 'Seul un coach peut enregistrer un bilan';
  end if;

  insert into assessments (adherent_id, date, type, coach_id, notes)
  values (v_adh, coalesce((p->>'date')::timestamptz, now()), coalesce(p->>'type', 'ponctuel'), auth.uid(), p->>'notes')
  returning id into v_bilan;

  for k, v in select * from jsonb_each_text(coalesce(p->'mesures', '{}')) loop
    continue when v is null or v = '';
    insert into measurements (assessment_id, adherent_id, type, valeur, unite, source)
    values (v_bilan, v_adh, k, v::numeric,
            (select e->>'unite' from jsonb_array_elements(v_unites) e where e->>'type' = k), 'saisie');
  end loop;

  for k, v in select * from jsonb_each_text(coalesce(p->'tests', '{}')) loop
    continue when v is null or v = '';
    insert into fitness_tests (assessment_id, adherent_id, test, resultat, unite)
    values (v_bilan, v_adh, k, v::numeric,
            (select e->>'unite' from jsonb_array_elements(v_unites_t) e where e->>'test' = k));
  end loop;

  -- Test VO2 max : zones de FC par la méthode de Karvonen
  -- borne = FC repos + % x (FC max - FC repos), pourcentages réglables.
  fcr := nullif(p->'vo2'->>'fc_repos', '')::numeric;
  fcm := nullif(p->'vo2'->>'fc_max', '')::numeric;
  if fcr is not null and fcm is not null and fcm > fcr then
    for i in 0 .. 4 loop
      zones := zones || jsonb_build_object(
        'zone', i + 1,
        'min', round(fcr + (v_pct->>i)::numeric / 100 * (fcm - fcr)),
        'max', round(fcr + (v_pct->>(i + 1))::numeric / 100 * (fcm - fcr)) - case when i < 4 then 1 else 0 end,
        'nom', (array['Récupération','Endurance','Tempo','Seuil','VO2 max'])[i + 1]);
    end loop;
    insert into hr_zones (adherent_id, date, vo2max, fc_repos, fc_max, zones)
    values (v_adh, coalesce((p->>'date')::date, current_date),
            nullif(p->'vo2'->>'vo2max', '')::numeric, fcr::int, fcm::int, zones);
    if nullif(p->'vo2'->>'vo2max', '') is not null then
      insert into fitness_tests (assessment_id, adherent_id, test, resultat, unite)
      values (v_bilan, v_adh, 'vo2max', (p->'vo2'->>'vo2max')::numeric, 'ml/kg/min')
      on conflict (assessment_id, test) do update set resultat = excluded.resultat;
    end if;
  end if;

  return v_bilan;
end $$;

-- ---------------------------------------------------------------------
-- Import des résultats Lookin'Body 120 (lignes déjà rapprochées des adhérents).
-- p_lignes = [{ adherent_id, date_test, mesures: {type: valeur} }]
-- Règles du brief :
--  - doublon (même adhérent, même date et heure de test) => ignoré ;
--  - un bilan existe déjà ce jour-là => il est complété ;
--  - sinon un bilan « ponctuel » est créé ; source = import_lb120.
-- ---------------------------------------------------------------------
create or replace function public.importer_inbody(p_lignes jsonb) returns jsonb
language plpgsql security invoker set search_path = public as $$
declare
  l jsonb; v_adh uuid; v_date timestamptz; v_bilan uuid; k text; v text;
  v_unites jsonb := (select valeur from reglages where cle = 'mesures_bilan');
  n_crees int := 0; n_completes int := 0; n_doublons int := 0;
begin
  if not interne.est_staff() then
    raise exception 'Seul un coach peut importer des résultats InBody';
  end if;

  for l in select * from jsonb_array_elements(p_lignes) loop
    v_adh := (l->>'adherent_id')::uuid;
    v_date := (l->>'date_test')::timestamptz;

    if exists (select 1 from measurements m where m.adherent_id = v_adh and m.mesure_le = v_date) then
      n_doublons := n_doublons + 1;
      continue;
    end if;

    select id into v_bilan from assessments
     where adherent_id = v_adh and (date at time zone 'Europe/Paris')::date = (v_date at time zone 'Europe/Paris')::date
     order by date limit 1;
    if v_bilan is null then
      insert into assessments (adherent_id, date, type, coach_id, notes)
      values (v_adh, v_date,
              case when exists (select 1 from assessments where adherent_id = v_adh) then 'ponctuel' else 'initial' end,
              auth.uid(), 'Import Lookin''Body 120')
      returning id into v_bilan;
      n_crees := n_crees + 1;
    else
      n_completes := n_completes + 1;
    end if;

    for k, v in select * from jsonb_each_text(coalesce(l->'mesures', '{}')) loop
      continue when v is null or v = '';
      insert into measurements (assessment_id, adherent_id, type, valeur, unite, source, mesure_le)
      values (v_bilan, v_adh, k, v::numeric,
              (select e->>'unite' from jsonb_array_elements(v_unites) e where e->>'type' = k), 'import_lb120', v_date)
      on conflict (assessment_id, type) do update
        set valeur = excluded.valeur, source = excluded.source, mesure_le = excluded.mesure_le;
    end loop;
    v_bilan := null;
  end loop;

  return jsonb_build_object('crees', n_crees, 'completes', n_completes, 'doublons', n_doublons);
end $$;

grant execute on function public.enregistrer_bilan(jsonb), public.importer_inbody(jsonb) to authenticated;
revoke execute on function public.enregistrer_bilan(jsonb), public.importer_inbody(jsonb) from anon;
