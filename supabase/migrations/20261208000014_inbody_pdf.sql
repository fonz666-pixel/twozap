-- Import InBody en PDF (fonction « inbody-pdf ») : nouvelles mesures, PDF d'origine gardé avec le bilan
-- (stockage privé « bilans/<adhérent>/<date>.pdf »), test du même jour complété au lieu d'être ignoré.
-- Appliqué sur la base le 6 déc. 2026 (migrations « inbody_pdf » et « mesures_source_pdf »).
-- Voir le détail dans la base : reglages.mesures_bilan, assessments.document_path, public.importer_inbody.
alter table measurements drop constraint if exists measurements_source_check;
alter table measurements add constraint measurements_source_check check (source = any (array['saisie','import_lb120','import_pdf','photo','montre']));
