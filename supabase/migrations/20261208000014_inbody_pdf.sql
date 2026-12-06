-- Import InBody en PDF (fonction « inbody-pdf ») : nouvelles mesures, PDF d'origine gardé avec le bilan
-- (stockage privé « bilans/<adhérent>/<date>.pdf »), test du même jour complété au lieu d'être ignoré.
-- Appliqué sur la base le 6 déc. 2026 (migrations « inbody_pdf » et « mesures_source_pdf »).
-- Voir le détail dans la base : reglages.mesures_bilan, assessments.document_path, public.importer_inbody.
alter table measurements drop constraint if exists measurements_source_check;
alter table measurements add constraint measurements_source_check check (source = any (array['saisie','import_lb120','import_pdf','photo','montre']));

update reglages set valeur = valeur || '[
  {"type":"proteines","unite":"kg","libelle":"Protéines"},
  {"type":"mineraux","unite":"kg","libelle":"Minéraux"},
  {"type":"score_inbody","unite":"pts","libelle":"Score InBody"},
  {"type":"poids_cible","unite":"kg","libelle":"Poids cible"},
  {"type":"controle_poids","unite":"kg","libelle":"Contrôle du poids"},
  {"type":"controle_graisse","unite":"kg","libelle":"Contrôle de la graisse"},
  {"type":"controle_muscle","unite":"kg","libelle":"Contrôle du muscle"},
  {"type":"rapport_taille_hanches","unite":"","libelle":"Rapport taille-hanches"},
  {"type":"niveau_graisse_viscerale","unite":"niveau","libelle":"Niveau de graisse viscérale"},
  {"type":"degre_obesite","unite":"%","libelle":"Degré d''obésité"},
  {"type":"maigre_bras_droit","unite":"kg","libelle":"Masse maigre bras droit"},
  {"type":"maigre_bras_gauche","unite":"kg","libelle":"Masse maigre bras gauche"},
  {"type":"maigre_tronc","unite":"kg","libelle":"Masse maigre tronc"},
  {"type":"maigre_jambe_droite","unite":"kg","libelle":"Masse maigre jambe droite"},
  {"type":"maigre_jambe_gauche","unite":"kg","libelle":"Masse maigre jambe gauche"},
  {"type":"gras_bras_droit","unite":"kg","libelle":"Masse grasse bras droit"},
  {"type":"gras_bras_gauche","unite":"kg","libelle":"Masse grasse bras gauche"},
  {"type":"gras_tronc","unite":"kg","libelle":"Masse grasse tronc"},
  {"type":"gras_jambe_droite","unite":"kg","libelle":"Masse grasse jambe droite"},
  {"type":"gras_jambe_gauche","unite":"kg","libelle":"Masse grasse jambe gauche"}
]'::jsonb
 where cle = 'mesures_bilan' and not valeur @> '[{"type":"score_inbody"}]';

alter table assessments add column if not exists document_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('bilans', 'bilans', false, 20971520, array['application/pdf'])
on conflict (id) do nothing;
create policy bilans_staff on storage.objects for all to authenticated
  using (bucket_id = 'bilans' and interne.est_staff()) with check (bucket_id = 'bilans' and interne.est_staff());
create policy bilans_adherent on storage.objects for select to authenticated
  using (bucket_id = 'bilans' and (storage.foldername(name))[1] = interne.mon_adherent_id()::text);

-- public.importer_inbody : voir la version en base (même adhérent + même jour => bilan complété ;
-- clés de ligne facultatives : document, note, source).
