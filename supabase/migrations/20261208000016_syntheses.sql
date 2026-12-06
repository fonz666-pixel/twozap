-- Synthèse des bilans : catégorie de chaque bilan (composition, force, cardio, métabolisme)
-- et analyse du coach par adhérent (lue par l'adhérent si « visible »).
alter table assessments add column if not exists categorie text not null default 'composition'
  check (categorie in ('composition', 'force', 'cardio', 'metabolisme'));

create table if not exists analyses_coach (
  adherent_id uuid primary key references adherents(id) on delete cascade,
  avis text,                    -- lecture du coach, en quelques phrases
  priorites text,               -- une priorité par ligne
  prochain_bilan date,
  visible_adherent boolean not null default true,
  coach_id uuid references profiles(id) default auth.uid(),
  maj_le timestamptz not null default now()
);
alter table analyses_coach enable row level security;
create policy analyses_staff on analyses_coach for all to authenticated using (interne.est_staff()) with check (interne.est_staff());
create policy analyses_adherent on analyses_coach for select to authenticated
  using (visible_adherent and adherent_id = interne.mon_adherent_id());
