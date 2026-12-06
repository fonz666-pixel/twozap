-- Objectifs à cocher : catalogue proposé, objectifs choisis par l'adhérent (ou son coach), suivis automatiquement.
create table if not exists public.objectifs_types (
  code text primary key,
  libelle text not null,
  categorie text not null,               -- Silhouette, Forme physique, Bien-être
  source text not null check (source in ('mesure', 'test', 'seances', 'hebdo_energie', 'hebdo_sommeil', 'manuel')),
  cle text,                              -- type de mesure ou de test
  sens text check (sens in ('baisse', 'hausse')),
  unite text,
  conseil numeric,                       -- cible conseillée : écart si relatif, valeur sinon
  conseil_relatif boolean not null default true,
  aide text,
  ordre int not null default 0
);
alter table public.objectifs_types enable row level security;
drop policy if exists objectifs_types_lire on public.objectifs_types;
create policy objectifs_types_lire on public.objectifs_types for select to authenticated using (true);
drop policy if exists objectifs_types_staff on public.objectifs_types;
create policy objectifs_types_staff on public.objectifs_types for all to authenticated using (interne.est_staff()) with check (interne.est_staff());
grant select, insert, update, delete on public.objectifs_types to authenticated;

insert into public.objectifs_types (code, libelle, categorie, source, cle, sens, unite, conseil, conseil_relatif, aide, ordre) values
  ('poids', 'Perdre du poids', 'Silhouette', 'mesure', 'poids', 'baisse', 'kg', -4, true, 'Suivi à chaque bilan InBody', 1),
  ('masse_grasse', 'Réduire ma masse grasse', 'Silhouette', 'mesure', 'masse_grasse_pct', 'baisse', '%', -3, true, 'Suivi à chaque bilan InBody', 2),
  ('taille', 'Affiner ma taille', 'Silhouette', 'mesure', 'tour_taille', 'baisse', 'cm', -4, true, 'Tour de taille mesuré au bilan', 3),
  ('muscle', 'Prendre du muscle', 'Silhouette', 'mesure', 'masse_musculaire', 'hausse', 'kg', 1.5, true, 'Masse musculaire InBody', 4),
  ('endurance', 'Améliorer mon endurance', 'Forme physique', 'test', 'vma', 'hausse', 'km/h', 1, true, 'VMA mesurée aux tests physiques', 10),
  ('gainage', 'Renforcer mon gainage', 'Forme physique', 'test', 'gainage', 'hausse', 's', 30, true, 'Test de gainage', 11),
  ('souplesse', 'Gagner en souplesse', 'Forme physique', 'test', 'souplesse', 'hausse', 'cm', 3, true, 'Test de souplesse', 12),
  ('regularite', 'Venir régulièrement', 'Forme physique', 'seances', null, 'hausse', 'séances / semaine', 2, false, 'Moyenne des 4 dernières semaines', 13),
  ('energie', 'Retrouver de l''énergie', 'Bien-être', 'hebdo_energie', null, 'hausse', '/ 5', 4, false, 'D''après vos bilans de la semaine', 20),
  ('sommeil', 'Mieux dormir', 'Bien-être', 'hebdo_sommeil', null, 'hausse', '/ 5', 4, false, 'D''après vos bilans de la semaine', 21),
  ('dos', 'Soulager mon dos', 'Bien-être', 'manuel', null, null, null, null, true, 'À cocher quand c''est le cas', 22),
  ('stress', 'Réduire mon stress', 'Bien-être', 'manuel', null, null, null, null, true, 'À cocher quand c''est le cas', 23),
  ('evenement', 'Préparer une course ou un événement', 'Forme physique', 'manuel', null, null, null, null, true, 'Précisez lequel', 14)
on conflict (code) do nothing;

create table if not exists public.adherent_objectifs (
  id uuid primary key default gen_random_uuid(),
  adherent_id uuid not null references public.adherents(id) on delete cascade,
  type_code text references public.objectifs_types(code),
  libelle text not null check (length(trim(libelle)) > 0),
  precision text,
  depart numeric,
  cible numeric,
  echeance date,
  principal boolean not null default false,
  atteint_le timestamptz,
  cree_le timestamptz not null default now(),
  cree_par uuid default auth.uid()
);
create index if not exists adherent_objectifs_adh on public.adherent_objectifs (adherent_id);
alter table public.adherent_objectifs enable row level security;
drop policy if exists adherent_objectifs_acces on public.adherent_objectifs;
create policy adherent_objectifs_acces on public.adherent_objectifs for all to authenticated
  using (interne.est_staff() or adherent_id = interne.mon_adherent_id())
  with check (interne.est_staff() or adherent_id = interne.mon_adherent_id());
grant select, insert, update, delete on public.adherent_objectifs to authenticated;

-- Valeur actuelle d'un indicateur pour un adhérent.
create or replace function interne.objectif_valeur(p_adherent uuid, p_source text, p_cle text) returns numeric
language sql stable security definer set search_path = public as $$
  select case p_source
    when 'mesure' then (select m.valeur from measurements m left join assessments s on s.id = m.assessment_id
                         where m.adherent_id = p_adherent and m.type = p_cle order by coalesce(s.date, m.mesure_le) desc nulls last limit 1)
    when 'test' then (select f.resultat from fitness_tests f join assessments s on s.id = f.assessment_id
                       where f.adherent_id = p_adherent and f.test = p_cle order by s.date desc limit 1)
    when 'seances' then (select round(count(*) / 4.0, 1) from sessions where adherent_id = p_adherent and date > now() - interval '28 days')
    when 'hebdo_energie' then (select round(avg(energie), 1) from bilans_hebdo where adherent_id = p_adherent and semaine > current_date - 28)
    when 'hebdo_sommeil' then (select round(avg(sommeil), 1) from bilans_hebdo where adherent_id = p_adherent and semaine > current_date - 28)
  end
$$;

-- Ajouter un objectif : la valeur de départ est prise maintenant ; la cible conseillée sert si aucune n'est donnée.
create or replace function public.objectif_ajouter(p_adherent uuid, p_code text, p_libelle text default null, p_cible numeric default null,
  p_echeance date default null, p_precision text default null) returns uuid
language plpgsql security definer set search_path = public, interne as $$
declare t record; v_lib text; v_dep numeric; v_cible numeric; v_id uuid;
begin
  if not (interne.est_staff() or p_adherent = interne.mon_adherent_id()) then raise exception 'Accès refusé'; end if;
  if p_code is not null then
    select * into t from objectifs_types where code = p_code;
    if not found then raise exception 'Objectif inconnu'; end if;
    if exists (select 1 from adherent_objectifs where adherent_id = p_adherent and type_code = p_code and atteint_le is null) then
      raise exception 'Cet objectif est déjà en cours'; end if;
    v_lib := t.libelle;
    v_dep := interne.objectif_valeur(p_adherent, t.source, t.cle);
    v_cible := coalesce(p_cible, case when t.conseil is null then null when t.conseil_relatif then v_dep + t.conseil else t.conseil end);
  elsif coalesce(trim(p_libelle), '') = '' then raise exception 'Indiquez votre objectif';
  end if;
  insert into adherent_objectifs (adherent_id, type_code, libelle, precision, depart, cible, echeance, principal)
  values (p_adherent, p_code, coalesce(nullif(trim(p_libelle), ''), v_lib), nullif(trim(p_precision), ''), v_dep, v_cible, p_echeance,
          not exists (select 1 from adherent_objectifs where adherent_id = p_adherent and atteint_le is null))
  returning id into v_id;
  -- L'objectif principal de la fiche suit le premier objectif choisi s'il n'y en avait pas.
  update adherents set objectif_principal = (select libelle from adherent_objectifs where id = v_id)
   where id = p_adherent and coalesce(trim(objectif_principal), '') = '';
  return v_id;
end $$;
revoke all on function public.objectif_ajouter(uuid, text, text, numeric, date, text) from public, anon;
grant execute on function public.objectif_ajouter(uuid, text, text, numeric, date, text) to authenticated;

-- Objectifs d'un adhérent avec la valeur actuelle et la progression ; ceux qui atteignent leur cible sont cochés seuls.
create or replace function public.objectifs(p_adherent uuid) returns jsonb
language plpgsql security definer set search_path = public, interne as $$
declare r record; v_act numeric; v_pct numeric; v_liste jsonb := '[]'; v_ok boolean;
begin
  if not (interne.est_staff() or p_adherent = interne.mon_adherent_id()) then raise exception 'Accès refusé'; end if;
  for r in select o.*, t.source, t.sens, t.unite, t.categorie, t.cle, t.aide from adherent_objectifs o left join objectifs_types t on t.code = o.type_code
            where o.adherent_id = p_adherent order by (o.atteint_le is not null), o.principal desc, o.cree_le loop
    v_act := case when r.source is not null and r.source <> 'manuel' then interne.objectif_valeur(p_adherent, r.source, r.cle) end;
    v_pct := null; v_ok := false;
    if v_act is not null and r.cible is not null then
      v_ok := case when r.sens = 'baisse' then v_act <= r.cible else v_act >= r.cible end;
      if r.depart is not null and r.cible <> r.depart then
        v_pct := greatest(0, least(100, round(100 * (v_act - r.depart) / (r.cible - r.depart))));
      elsif v_ok then v_pct := 100; end if;
    end if;
    if v_ok and r.atteint_le is null then
      update adherent_objectifs set atteint_le = now() where id = r.id; r.atteint_le := now();
    end if;
    v_liste := v_liste || jsonb_build_object('id', r.id, 'code', r.type_code, 'libelle', r.libelle, 'precision', r.precision,
      'categorie', coalesce(r.categorie, 'Personnel'), 'source', coalesce(r.source, 'manuel'), 'sens', r.sens, 'unite', r.unite, 'aide', r.aide,
      'depart', r.depart, 'cible', r.cible, 'actuel', v_act, 'pct', case when r.atteint_le is not null then 100 else v_pct end,
      'echeance', r.echeance, 'principal', r.principal, 'atteint_le', r.atteint_le);
  end loop;
  return v_liste;
end $$;
revoke all on function public.objectifs(uuid) from public, anon;
grant execute on function public.objectifs(uuid) to authenticated;

-- Parcours : « Objectifs choisis » (Écoute) et « Un premier objectif atteint » (Évolution).
do $$ declare d text; begin
  d := pg_get_functiondef('public.parcours(uuid)'::regprocedure);
  d := replace(d, 'v_obj := coalesce(trim(a.objectif_principal), '''') <> '''';',
    'v_obj := coalesce(trim(a.objectif_principal), '''') <> '''' or exists (select 1 from adherent_objectifs where adherent_id = p_adherent);
  perform public.objectifs(p_adherent);
  select min(atteint_le) into v_atteint from adherent_objectifs where adherent_id = p_adherent;');
  d := replace(d, 'v_action jsonb; p jsonb;', 'v_action jsonb; p jsonb; v_atteint timestamptz;');
  d := replace(d, '''libelle'', ''Objectif principal fixé'', ''fait'', v_obj, ''detail'', a.objectif_principal,
          ''action'', ''Fixez votre objectif avec votre coach'', ''action_coach'', ''Fixer l''''objectif principal'')',
    '''libelle'', ''Objectifs choisis'', ''fait'', v_obj, ''detail'', a.objectif_principal,
          ''action'', ''Choisissez vos objectifs (plus bas sur cette page)'', ''action_coach'', ''Choisir les objectifs avec l''''adhérent'')');
  d := replace(d, '''action'', ''Faites le point avec votre coach'', ''action_coach'', ''Revoir les objectifs après le dernier bilan''))',
    '''action'', ''Faites le point avec votre coach'', ''action_coach'', ''Revoir les objectifs après le dernier bilan''),
        jsonb_build_object(''libelle'', ''Un premier objectif atteint'', ''fait'', v_atteint is not null, ''date'', v_atteint,
          ''action'', ''Continuez : votre premier objectif approche'', ''action_coach'', ''Encourager vers le premier objectif''))');
  if strpos(d, 'Un premier objectif atteint') = 0 or strpos(d, 'Objectifs choisis') = 0 or strpos(d, 'v_atteint timestamptz') = 0 then
    raise exception 'parcours : motif absent'; end if;
  execute d;
end $$;
