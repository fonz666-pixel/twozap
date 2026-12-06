-- Fiche client complète : profil de vie et sport (lisible par l'adhérent), infos bancaires et notes (coachs seulement).
alter table public.adherents
  add column if not exists profession text,
  add column if not exists entreprise text,
  add column if not exists situation_familiale text,
  add column if not exists sports text[] not null default '{}',
  add column if not exists niveau_sportif text,
  add column if not exists disponibilites text,
  add column if not exists comment_connu text,
  add column if not exists email_contact text;

create table if not exists public.adherent_infos_privees (
  adherent_id uuid primary key references public.adherents(id) on delete cascade,
  mode_paiement text,
  titulaire_compte text,
  iban text,
  bic text,
  notes_coach text,
  maj_le timestamptz not null default now()
);
alter table public.adherent_infos_privees enable row level security;
drop policy if exists adherent_infos_privees_staff on public.adherent_infos_privees;
create policy adherent_infos_privees_staff on public.adherent_infos_privees for all to authenticated
  using (interne.est_staff()) with check (interne.est_staff());
revoke all on public.adherent_infos_privees from anon;
grant select, insert, update, delete on public.adherent_infos_privees to authenticated;
