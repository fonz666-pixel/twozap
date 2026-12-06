-- Projet Mérignac : liste partagée « à décider / à faire » des coachs.
create table if not exists public.projet_taches (
  id uuid primary key default gen_random_uuid(),
  texte text not null check (length(trim(texte)) > 0),
  categorie text not null default 'a_faire' check (categorie in ('a_decider', 'a_faire')),
  fait boolean not null default false,
  cree_par uuid references public.profiles(id) default auth.uid(),
  cree_le timestamptz not null default now()
);
alter table public.projet_taches enable row level security;
drop policy if exists projet_taches_staff on public.projet_taches;
create policy projet_taches_staff on public.projet_taches for all to authenticated
  using (interne.est_staff()) with check (interne.est_staff());
grant select, insert, update, delete on public.projet_taches to authenticated;
insert into public.projet_taches (texte, categorie, cree_par) values
  ('Choisir la version d''aménagement (1, 2, 2 bis ou 3)', 'a_decider', null),
  ('Nombre de vélos face au mur écran (6 ou 8)', 'a_decider', null),
  ('Devis sol caoutchouc / parquet', 'a_faire', null),
  ('Devis banque d''accueil', 'a_faire', null);
