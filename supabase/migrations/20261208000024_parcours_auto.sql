-- Parcours automatique (méthode Zapata : Écoute, Analyse, Adaptation, Évolution).
-- Chaque étape = des points cochés d'après les données de l'appli. L'étape avance seule quand ses points
-- sont faits ; elle ne recule jamais (le coach peut toujours la changer à la main).
create or replace function public.parcours(p_adherent uuid) returns jsonb
language plpgsql security definer set search_path = public, interne as $$
declare
  a record; v_obj boolean; v_hs timestamptz; v_seance1 timestamptz; v_bilan1 timestamptz; v_bilan_dernier timestamptz;
  v_nb_bilans int; v_tests timestamptz; v_analyse timestamptz; v_prog date; v_s28 int; v_bh int; v_cible int;
  v_points jsonb; v_etapes jsonb := '[]'; e record; v_calc int := 1; v_courante int; v_ordre_manuel int; v_evol jsonb;
  v_action jsonb; p jsonb; v_toutes_faites boolean;
begin
  if not (interne.est_staff() or p_adherent = interne.mon_adherent_id()) then raise exception 'Accès refusé'; end if;
  select ad.*, coalesce(me.ordre, 1) as ordre_manuel into a from adherents ad left join methode_etapes me on me.id = ad.etape_id where ad.id = p_adherent;
  if not found then raise exception 'Adhérent introuvable'; end if;

  v_obj := coalesce(trim(a.objectif_principal), '') <> '';
  select min(rempli_le) into v_hs from health_screening where adherent_id = p_adherent;
  select min(date) into v_seance1 from sessions where adherent_id = p_adherent;
  select min(s.date), max(s.date), count(*) into v_bilan1, v_bilan_dernier, v_nb_bilans
    from assessments s where s.adherent_id = p_adherent and exists (select 1 from measurements m where m.assessment_id = s.id);
  select min(s.date) into v_tests from assessments s where s.adherent_id = p_adherent and exists (select 1 from fitness_tests f where f.assessment_id = s.id);
  select maj_le into v_analyse from analyses_coach where adherent_id = p_adherent and coalesce(trim(avis), '') <> '';
  select min(debut) into v_prog from programs where adherent_id = p_adherent and actif;
  select count(*) into v_s28 from sessions where adherent_id = p_adherent and date > now() - interval '28 days';
  select count(*) into v_bh from bilans_hebdo where adherent_id = p_adherent and semaine > current_date - 28;
  v_cible := greatest(1, ceil(coalesce(a.frequence_cible, 2) * 4 * 0.75))::int;

  for e in select * from methode_etapes order by ordre loop
    v_points := case e.ordre
      when 1 then jsonb_build_array(
        jsonb_build_object('libelle', 'Questionnaire santé rempli', 'fait', v_hs is not null, 'date', v_hs,
          'action', 'Remplissez le questionnaire santé (onglet Profil)', 'action_coach', 'Faire remplir le questionnaire santé'),
        jsonb_build_object('libelle', 'Objectif principal fixé', 'fait', v_obj, 'detail', a.objectif_principal,
          'action', 'Fixez votre objectif avec votre coach', 'action_coach', 'Fixer l''objectif principal'),
        jsonb_build_object('libelle', 'Première séance à la salle', 'fait', v_seance1 is not null, 'date', v_seance1,
          'action', 'Réservez votre première séance', 'action_coach', 'Faire venir pour une première séance'))
      when 2 then jsonb_build_array(
        jsonb_build_object('libelle', 'Bilan InBody initial', 'fait', v_bilan1 is not null, 'date', v_bilan1,
          'action', 'Faites votre bilan InBody avec votre coach', 'action_coach', 'Faire le bilan InBody initial'),
        jsonb_build_object('libelle', 'Tests physiques', 'fait', v_tests is not null, 'date', v_tests,
          'action', 'Passez les tests physiques avec votre coach', 'action_coach', 'Faire passer les tests physiques'),
        jsonb_build_object('libelle', 'Analyse écrite par le coach', 'fait', v_analyse is not null, 'date', v_analyse,
          'action', 'Votre coach prépare son analyse', 'action_coach', 'Écrire l''analyse et les priorités'))
      when 3 then jsonb_build_array(
        jsonb_build_object('libelle', 'Programme sur mesure', 'fait', v_prog is not null, 'date', v_prog,
          'action', 'Votre coach prépare votre programme', 'action_coach', 'Attribuer un programme'),
        jsonb_build_object('libelle', 'Régularité', 'fait', v_s28 >= v_cible,
          'detail', format('%s séance%s sur 4 semaines (objectif %s)', v_s28, case when v_s28 > 1 then 's' else '' end, v_cible),
          'action', format('Réservez vos séances : %s par semaine', trim(to_char(a.frequence_cible, 'FM9D9'))), 'action_coach', 'Relancer : séances en retard'),
        jsonb_build_object('libelle', 'Bilans de la semaine', 'fait', v_bh >= 2,
          'detail', format('%s sur les 4 dernières semaines (au moins 2)', v_bh),
          'action', 'Remplissez votre bilan de la semaine', 'action_coach', 'Relancer les bilans de la semaine'))
      else jsonb_build_array(
        jsonb_build_object('libelle', 'Bilan de suivi', 'fait', v_nb_bilans >= 2, 'date', case when v_nb_bilans >= 2 then v_bilan_dernier end,
          'action', 'Faites votre bilan de suivi', 'action_coach', 'Faire le bilan de suivi'),
        jsonb_build_object('libelle', 'Objectifs revus avec le coach', 'fait', v_analyse is not null and v_nb_bilans >= 2 and v_analyse >= v_bilan_dernier,
          'date', case when v_analyse >= v_bilan_dernier then v_analyse end,
          'action', 'Faites le point avec votre coach', 'action_coach', 'Revoir les objectifs après le dernier bilan'))
    end;
    v_toutes_faites := not exists (select 1 from jsonb_array_elements(v_points) x where not (x->>'fait')::boolean);
    if v_toutes_faites and e.ordre = v_calc and e.ordre < 4 then v_calc := e.ordre + 1; end if;
    v_etapes := v_etapes || jsonb_build_object('ordre', e.ordre, 'nom', e.nom, 'description', e.description, 'couleur', e.couleur,
      'points', v_points, 'complete', v_toutes_faites);
  end loop;

  -- Étape courante : jamais en arrière ; avance seule quand l'étape précédente est complète.
  v_courante := greatest(v_calc, a.ordre_manuel);
  if v_calc > a.ordre_manuel then
    update adherents set etape_id = (select id from methode_etapes where ordre = v_calc) where id = p_adherent;
  end if;

  -- Prochaine action : premier point non fait (étapes passées d'abord : à rattraper), jusqu'à l'étape courante.
  select x into v_action from (
    select pt as x, (et->>'ordre')::int o, i from jsonb_array_elements(v_etapes) et, jsonb_array_elements(et->'points') with ordinality q(pt, i)
     where (et->>'ordre')::int <= v_courante and not (pt->>'fait')::boolean order by o, i limit 1) z;

  -- Évolution : premier et dernier bilan mesuré.
  select coalesce(jsonb_agg(jsonb_build_object('type', t, 'avant', av, 'apres', ap, 'unite', u)), '[]') into v_evol from (
    select m.type t, m.unite u,
      (array_agg(m.valeur order by coalesce(s.date, m.mesure_le)))[1] av,
      (array_agg(m.valeur order by coalesce(s.date, m.mesure_le) desc))[1] ap, count(*) n
      from measurements m left join assessments s on s.id = m.assessment_id where m.adherent_id = p_adherent and m.type in ('poids', 'masse_grasse_pct', 'masse_musculaire', 'tour_taille')
     group by m.type, m.unite having count(*) >= 2) z;

  return jsonb_build_object('etape_courante', v_courante, 'etapes', v_etapes, 'prochaine_action', v_action, 'evolution', v_evol,
    'avancement', (select count(*) from jsonb_array_elements(v_etapes) et, jsonb_array_elements(et->'points') pt where (pt->>'fait')::boolean),
    'total', (select count(*) from jsonb_array_elements(v_etapes) et, jsonb_array_elements(et->'points') pt));
end $$;
revoke all on function public.parcours(uuid) from public, anon;
grant execute on function public.parcours(uuid) to authenticated;

-- Pour la liste des coachs : étape et ce qui bloque, pour chaque adhérent actif.
create or replace function public.parcours_resume() returns table (adherent_id uuid, etape int, bloque text)
language plpgsql security definer set search_path = public, interne as $$
declare r record; p jsonb;
begin
  if not interne.est_staff() then raise exception 'Réservé aux coachs'; end if;
  for r in select id from adherents where statut = 'actif' loop
    p := public.parcours(r.id);
    adherent_id := r.id; etape := (p->>'etape_courante')::int; bloque := p->'prochaine_action'->>'action_coach';
    return next;
  end loop;
end $$;
revoke all on function public.parcours_resume() from public, anon;
grant execute on function public.parcours_resume() to authenticated;
