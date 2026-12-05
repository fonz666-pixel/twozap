-- Projet de la future salle (Mérignac) : visuels réservés aux coachs (stockage privé « projet »).
insert into storage.buckets (id, name, public) values ('projet', 'projet', false) on conflict (id) do nothing;
create policy projet_lecture on storage.objects for select to authenticated using (bucket_id = 'projet' and interne.est_staff());
create policy projet_gestion on storage.objects for insert to authenticated with check (bucket_id = 'projet' and interne.est_staff());
create policy projet_maj on storage.objects for update to authenticated using (bucket_id = 'projet' and interne.est_staff());
create policy projet_suppression on storage.objects for delete to authenticated using (bucket_id = 'projet' and interne.est_staff());
