import * as DocumentPicker from 'expo-document-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Bouton, Carte, Champ, Choix, Ecran, Texte } from '@/components/ui';
import { SUPABASE_KEY, SUPABASE_URL } from '@/config';
import { useChargement, verifier } from '@/lib/donnees';
import { LIBELLES_CATEGORIE, LIBELLES_MESURE } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { couleurs, espace } from '@/theme';

type Categorie = 'cardio' | 'force' | 'metabolisme';
/** Mesures proposées pour chaque type de test : [clé, unité]. */
const CHAMPS: Record<Categorie, [string, string][]> = {
  cardio: [['vo2_pic', 'mL/kg/min'], ['puissance_max', 'W'], ['fc_max_atteinte', 'bpm'], ['seuil1_fc', 'bpm'], ['seuil1_puissance', 'W'],
           ['seuil2_fc', 'bpm'], ['seuil2_puissance', 'W']],
  force: [['prehension_gauche', 'kg'], ['prehension_droite', 'kg'], ['pompes_reps', 'répétitions'], ['squats_reps', 'répétitions'],
          ['squat_jump_hauteur', 'cm'], ['squat_jump_puissance', 'W']],
  metabolisme: [['depense_repos', 'kcal/jour'], ['depense_repos_pct', '% de la valeur prédite'], ['quotient_respiratoire', '']],
};
const enTexte = (n: number) => String(n).replace('.', ',');

/**
 * Importer un test autre que l'InBody (VO2, force, métabolisme) : on dépose le PDF, l'appli remplit ce qu'elle reconnaît,
 * le coach vérifie, complète et enregistre. Le PDF est gardé avec le bilan. Sans PDF, on peut aussi tout saisir à la main.
 */
export default function ImportTest() {
  const { adherent } = useLocalSearchParams<{ adherent: string }>();
  const { donnees: a } = useChargement(async () =>
    (await supabase.from('adherents').select('id, profile:profiles!adherents_profile_id_fkey(prenom, nom)').eq('id', adherent).single().then(verifier)) as any, [adherent]);

  const [pdf, setPdf] = useState<{ uri: string; nom: string } | null>(null);
  const [lecture, setLecture] = useState(false);
  const [info, setInfo] = useState<{ texte: string; ok: boolean } | null>(null);
  const [categorie, setCategorie] = useState<Categorie>('cardio');
  const [date, setDate] = useState('');
  const [valeurs, setValeurs] = useState<Record<string, string>>({});
  const [note, setNote] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [fini, setFini] = useState(false);

  async function choisir() {
    setErreur(null); setInfo(null);
    const r = await DocumentPicker.getDocumentAsync({ type: ['application/pdf'], copyToCacheDirectory: true });
    if (r.canceled || !r.assets?.length) return;
    const f = r.assets[0];
    setPdf({ uri: f.uri, nom: f.name }); setLecture(true);
    try {
      const corps = await (await fetch(f.uri)).blob();
      const { data: s } = await supabase.auth.getSession();
      const rep = await fetch(`${SUPABASE_URL}/functions/v1/test-pdf`, {
        method: 'POST', body: corps,
        headers: { 'Content-Type': 'application/pdf', apikey: SUPABASE_KEY, Authorization: `Bearer ${s.session?.access_token}` },
      });
      const j = await rep.json();
      if (!rep.ok) throw new Error(j.erreur ?? String(rep.status));
      if (j.categorie) setCategorie(j.categorie);
      if (j.date) { const [y, mo, d] = j.date.split('-'); setDate(`${d}/${mo}/${y}`); }
      setValeurs(Object.fromEntries(Object.entries(j.mesures as Record<string, number>).map(([k, v]) => [k, enTexte(v)])));
      if (j.note) setNote(j.note);
      const n = Object.keys(j.mesures).length;
      setInfo(n
        ? { ok: true, texte: `${j.appareil ?? 'Compte rendu'} reconnu : ${n} valeur${n > 1 ? 's' : ''} remplie${n > 1 ? 's' : ''}. Vérifiez et complétez (les seuils ne sont pas dans le PDF).`
            + (j.dateAmbigue ? ' Attention : vérifiez la date, le jour et le mois peuvent être inversés.' : '') }
        : { ok: false, texte: 'Le PDF est joint, mais ses valeurs n\'ont pas été reconnues : saisissez-les ci-dessous.' });
    } catch (e: any) {
      setInfo({ ok: false, texte: `Lecture impossible (${e?.message ?? e}). Le PDF reste joint : saisissez les valeurs ci-dessous.` });
    }
    setLecture(false);
  }

  async function enregistrer() {
    setErreur(null);
    const m = date.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (!m) return setErreur('Date du test au format JJ/MM/AAAA.');
    const jour = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    const mesures = CHAMPS[categorie]
      .map(([cle, unite]) => ({ cle, unite, v: Number((valeurs[cle] ?? '').replace(',', '.').trim()) }))
      .filter((x) => (valeurs[x.cle] ?? '').trim() !== '' && Number.isFinite(x.v));
    if (!mesures.length) return setErreur('Indiquez au moins une valeur.');
    setEnvoi(true);
    const { data: u } = await supabase.auth.getUser();
    let document: string | null = null;
    if (pdf) {
      document = `${adherent}/${jour}-${categorie}.pdf`;
      const up = await supabase.storage.from('bilans').upload(document, await (await fetch(pdf.uri)).blob(), { upsert: true, contentType: 'application/pdf' });
      if (up.error) { setEnvoi(false); return setErreur(`Envoi du PDF impossible : ${up.error.message}`); }
    }
    const { data: bilan, error } = await supabase.from('assessments').insert({
      adherent_id: adherent, date: `${jour}T10:00:00+01:00`, type: 'ponctuel', categorie, coach_id: u.user?.id,
      notes: note.trim() || null, document_path: document,
    }).select('id').single();
    if (error) { setEnvoi(false); return setErreur(error.message); }
    const r = await supabase.from('measurements').insert(mesures.map((x) => ({
      assessment_id: bilan.id, adherent_id: adherent, type: x.cle, valeur: x.v, unite: x.unite || null, source: pdf ? 'import_pdf' : 'saisie',
    })));
    setEnvoi(false);
    if (r.error) return setErreur(r.error.message);
    setFini(true);
  }

  const prenom = a?.profile?.prenom ?? '';
  return (
    <Ecran titre="Importer un test" sousTitre={a ? `${prenom} ${a.profile?.nom ?? ''}` : undefined}>
      <Bouton titre="← Retour" variante="contour" onPress={() => (router.canGoBack() ? router.back() : router.navigate('/coach'))} style={{ marginBottom: espace.l }} />
      {fini ? (
        <Carte accent={couleurs.vert}>
          <Texte gras>Test enregistré.</Texte>
          <Texte doux>La synthèse « Où en est {prenom} » et l'historique des bilans en tiennent compte.</Texte>
          <Bouton titre="Retour à la fiche" onPress={() => router.replace({ pathname: '/coach/adherent/[id]', params: { id: adherent } })} style={{ marginTop: espace.m }} />
        </Carte>
      ) : (
        <>
          <Carte>
            <Texte style={{ marginBottom: espace.m }}>
              Déposez le compte rendu PDF du test (VO2, métabolisme de repos, force). L'appli remplit les valeurs qu'elle reconnaît,
              vous vérifiez et complétez. Pas de PDF ? Remplissez simplement les valeurs.
            </Texte>
            <Bouton titre={lecture ? 'Lecture du PDF…' : pdf ? `PDF : ${pdf.nom} (changer)` : 'Choisir le PDF du test'} onPress={choisir} desactive={lecture} />
            {info ? <Texte style={{ marginTop: espace.m, color: info.ok ? couleurs.vert : couleurs.orange }}>{info.texte}</Texte> : null}
          </Carte>
          <Carte>
            <Choix libelle="Type de test" valeur={categorie} onChange={(v) => setCategorie(v as Categorie)}
              options={(['cardio', 'force', 'metabolisme'] as const).map((c) => [c, LIBELLES_CATEGORIE[c]] as [string, string])} />
            <Champ libelle="Date du test" placeholder="JJ/MM/AAAA" valeur={date} onChange={setDate} />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: espace.m }}>
              {CHAMPS[categorie].map(([cle, unite]) => (
                <Champ key={cle} libelle={LIBELLES_MESURE[cle] ?? cle} unite={unite || undefined} clavier="decimal-pad"
                  valeur={valeurs[cle] ?? ''} onChange={(v) => setValeurs({ ...valeurs, [cle]: v })} style={{ minWidth: 150, flex: 1 }} />
              ))}
            </View>
            <Champ libelle="Commentaire (visible dans l'historique)" valeur={note} onChange={setNote} />
            {erreur ? <Texte style={{ color: couleurs.rouge, marginBottom: espace.s }}>{erreur}</Texte> : null}
            <Bouton titre={envoi ? 'Enregistrement…' : 'Enregistrer le test'} onPress={enregistrer} desactive={envoi || lecture} />
          </Carte>
        </>
      )}
    </Ecran>
  );
}
