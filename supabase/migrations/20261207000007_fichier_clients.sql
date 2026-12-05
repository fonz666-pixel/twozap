-- Fichier clients historique (tableau Excel 2025) : liste à compléter avant de créer les fiches.
-- Réservé aux coachs : le montant 2025 n'est jamais visible d'un adhérent.
-- Les données ne sont ni dans le code ni dans le seed : chargées directement dans la base.
create table public.fichier_clients (
  id            uuid primary key default gen_random_uuid(),
  libelle       text not null,                 -- nom tel qu'écrit dans le fichier
  initiales     text,
  nom           text,
  montant_2025  numeric,                       -- abonnement 2025 (€)
  note          text,
  adherent_id   uuid references public.adherents(id) on delete set null,  -- fiche créée ensuite
  cree_le       timestamptz not null default now()
);
alter table public.fichier_clients enable row level security;
revoke all on public.fichier_clients from anon;
create policy staff on public.fichier_clients for all to authenticated
  using (interne.est_staff()) with check (interne.est_staff());
