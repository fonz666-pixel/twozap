import * as DocumentPicker from 'expo-document-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Bouton, Carte, Ecran, Pastille, SousTitre, Texte } from '@/components/ui';
import { useChargement, verifier } from '@/lib/donnees';
import { dateLongue, heure, LIBELLES_MESURE, nombre } from '@/lib/format';
import { SUPABASE_KEY, SUPABASE_URL } from '@/config';
import { supabase } from '@/lib/supabase';
import { analyser, CSV_EXEMPLE, lignesDepuisPdf, type AdherentConnu, type LigneImport, type RapportPdf } from '@/metier/inbody';
import { couleurs, espace } from '@/theme';

/**
 * Import des résultats InBody : fichier CSV exporté par Lookin'Body 120 (plusieurs adhérents),
 * ou comptes rendus PDF (un par test, plusieurs à la fois). Le PDF d'origine est gardé avec le bilan.
 * Ouvert depuis la fiche d'un adhérent (?adherent=…), les résultats non reconnus lui sont rattachés.
 * Étapes : choisir le ou les fichiers, vérifier l'aperçu (adhérent reconnu ou à choisir), importer.
 */
export default function ImportInbody() {
  const { adherent: adherentParDefaut } = useLocalSearchParams<{ adherent?: string }>();
  const { donnees: base, erreur: erreurChargement, chargement } = useChargement(async () => {
    const [carte, adherents] = await Promise.all([
      supabase.from('inbody_column_map').select('colonne_fichier, champ').then(verifier),
      supabase.from('adherents').select('id, inbody_id, profile:profiles!adherents_profile_id_fkey(prenom, nom, date_naissance)').then(verifier),
    ]);
    const connus: AdherentConnu[] = (adherents as any[]).map((a) => ({
      id: a.id, inbody_id: a.inbody_id, prenom: a.profile.prenom, nom: a.profile.nom, date_naissance: a.profile.date_naissance,
    }));
    return { carte: carte as any[], adherents: connus.sort((x, y) => x.prenom.localeCompare(y.prenom)) };
  }, []);

  const [nomFichier, setNomFichier] = useState<string | null>(null);
  const [lignes, setLignes] = useState<LigneImport[] | null>(null);
  const [ignorees, setIgnorees] = useState<string[]>([]);
  const [ouverte, setOuverte] = useState<number | null>(null);   // ligne dont on choisit l'adhérent à la main
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [lecture, setLecture] = useState(false);
  const [resultat, setResultat] = useState<{ crees: number; completes: number; doublons: number } | null>(null);

  function charger(texte: string, nom: string) {
    if (!base) return;
    const a = analyser(texte, base.carte, base.adherents);
    if (adherentParDefaut && a.lignes.length === 1 && !a.lignes[0].adherentId) Object.assign(a.lignes[0], { adherentId: adherentParDefaut, rapprochement: 'manuel' });
    if (!a.lignes.length) return setErreur('Le fichier ne contient aucune ligne de résultats.');
    setErreur(null); setResultat(null); setNomFichier(nom); setLignes(a.lignes); setIgnorees(a.colonnesIgnorees);
  }

  async function lirePdf(f: { uri: string; name: string }, depart: number): Promise<LigneImport[]> {
    const corps = await (await fetch(f.uri)).blob();
    const { data: session } = await supabase.auth.getSession();
    const r = await fetch(`${SUPABASE_URL}/functions/v1/inbody-pdf`, {
      method: 'POST', body: corps,
      headers: { 'Content-Type': 'application/pdf', apikey: SUPABASE_KEY, Authorization: `Bearer ${session.session?.access_token}` },
    });
    const j = await r.json();
    if (!r.ok) throw new Error(`${f.name} : ${j.erreur ?? r.status}`);
    return lignesDepuisPdf(j as RapportPdf, { uri: f.uri, nom: f.name }, base!.adherents, depart, adherentParDefaut);
  }

  async function choisirFichier() {
    setErreur(null);
    const r = await DocumentPicker.getDocumentAsync({
      type: ['application/pdf', 'text/csv', 'text/comma-separated-values', 'text/plain', 'application/vnd.ms-excel', '*/*'],
      copyToCacheDirectory: true, multiple: true,
    });
    if (r.canceled || !r.assets?.length) return;
    const pdfs = r.assets.filter((f) => /\.pdf$/i.test(f.name) || f.mimeType === 'application/pdf');
    if (pdfs.length) {
      setLecture(true);
      const toutes: LigneImport[] = []; const erreurs: string[] = [];
      for (const f of pdfs) {
        try { toutes.push(...(await lirePdf(f, toutes.length + 1))); } catch (e: any) { erreurs.push(e?.message ?? String(e)); }
      }
      setLecture(false);
      if (erreurs.length) setErreur(erreurs.join('\n'));
      // Un test présent en PDF complet rend inutile sa reprise dans l'historique d'un autre rapport.
      const complets = new Set(toutes.filter((l) => l.pdf).map((l) => `${l.adherentId}|${l.dateTest?.slice(0, 16)}`));
      const utiles = toutes.filter((l) => l.pdf || !complets.has(`${l.adherentId}|${l.dateTest?.slice(0, 16)}`));
      toutes.splice(0, toutes.length, ...utiles.map((l, i) => ({ ...l, numero: i + 1 })));
      if (toutes.length) {
        setResultat(null); setIgnorees([]);
        setNomFichier(pdfs.length > 1 ? `${pdfs.length} comptes rendus PDF` : pdfs[0].name);
        setLignes(toutes);
      }
      return;
    }
    const f = r.assets[0];
    if (/\.xlsx?$/i.test(f.name)) {
      return setErreur("Fichier Excel : dans Lookin'Body 120, choisissez l'export au format CSV (ou « Enregistrer sous… CSV » dans Excel).");
    }
    try {
      const texte = await (await fetch(f.uri)).text();
      charger(texte, f.name);
    } catch (e: any) {
      setErreur(`Lecture impossible : ${e?.message ?? e}`);
    }
  }

  const choisirAdherent = (numero: number, adherentId: string) => {
    setLignes((lignes ?? []).map((l) => (l.numero === numero ? { ...l, adherentId, rapprochement: 'manuel' } : l)));
    setOuverte(null);
  };
  const ignorer = (numero: number) => setLignes((lignes ?? []).map((l) => (l.numero === numero ? { ...l, adherentId: null, rapprochement: 'aucun' } : l)));

  const aImporter = (lignes ?? []).filter((l) => l.adherentId && !l.probleme);

  async function importer() {
    setEnvoi(true); setErreur(null);
    const envoyees = [];
    for (const l of aImporter) {
      let document: string | undefined;
      if (l.pdf && l.dateTest) {
        // PDF d'origine gardé avec le bilan : bilans/<adhérent>/<date du test>.pdf
        document = `${l.adherentId}/${l.dateTest.slice(0, 16).replace(/[:T]/g, '-')}.pdf`;
        const corps = await (await fetch(l.pdf.uri)).blob();
        const up = await supabase.storage.from('bilans').upload(document, corps, { upsert: true, contentType: 'application/pdf' });
        if (up.error) { setEnvoi(false); return setErreur(`Envoi du PDF impossible : ${up.error.message}`); }
      }
      envoyees.push({ adherent_id: l.adherentId, date_test: l.dateTest, mesures: l.mesures, document, note: l.note,
        source: l.pdf !== undefined ? 'import_pdf' : undefined });
    }
    const r = await supabase.rpc('importer_inbody', { p_lignes: envoyees });
    setEnvoi(false);
    if (r.error) return setErreur(r.error.message);
    setResultat(r.data as any);
  }

  const nomAdherent = (id: string | null) => {
    const a = base?.adherents.find((x) => x.id === id);
    return a ? `${a.prenom} ${a.nom}` : null;
  };

  return (
    <Ecran titre="Import InBody" sousTitre="Compte rendu PDF ou fichier CSV de Lookin'Body 120" chargement={chargement && !base} erreur={erreurChargement}>
      <Bouton titre="← Retour" variante="contour" onPress={() => (router.canGoBack() ? router.back() : router.navigate('/coach'))} style={{ marginBottom: espace.l }} />
      {base ? (
        <>
          <Carte>
            <Texte style={{ marginBottom: espace.m }}>
              Deux façons : le compte rendu PDF imprimé par Lookin'Body (un ou plusieurs à la fois), ou l'export CSV de plusieurs adhérents.
              Chaque résultat est rattaché à l'adhérent par son identifiant InBody (sinon par son nom, ou à choisir). Un test déjà
              importé n'est pas dupliqué : il est complété. Le PDF est gardé avec le bilan.
            </Texte>
            <Bouton titre={lecture ? 'Lecture des PDF…' : 'Choisir des fichiers (PDF ou CSV)'} onPress={choisirFichier} desactive={lecture} />
            <Bouton titre="Essayer avec le fichier d'exemple" variante="contour" onPress={() => charger(CSV_EXEMPLE, 'exemple (données fictives)')} style={{ marginTop: espace.s }} />
          </Carte>

          {erreur ? <Carte accent={couleurs.rouge}><Texte style={{ color: couleurs.rouge }}>{erreur}</Texte></Carte> : null}

          {resultat ? (
            <Carte accent={couleurs.vert}>
              <Texte gras>Import terminé</Texte>
              <Texte>{resultat.crees} bilan(s) créé(s) · {resultat.completes} bilan(s) complété(s) · {resultat.doublons} doublon(s) ignoré(s)</Texte>
              <Bouton titre="Retour à la liste" variante="contour" onPress={() => router.navigate('/coach')} style={{ marginTop: espace.m }} />
            </Carte>
          ) : null}

          {lignes && !resultat ? (
            <>
              <SousTitre>Aperçu : {nomFichier}</SousTitre>
              {ignorees.length ? (
                <Texte doux petit style={{ marginBottom: espace.s }}>
                  Colonnes non reconnues (ignorées) : {ignorees.join(', ')}. La correspondance des colonnes se règle dans la table inbody_column_map.
                </Texte>
              ) : null}
              {lignes.map((l) => {
                const nom = nomAdherent(l.adherentId);
                return (
                  <Carte key={l.numero} accent={l.probleme ? couleurs.rouge : nom ? couleurs.vert : couleurs.orange}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: espace.s }}>
                      <Texte gras style={{ flex: 1 }}>{l.nom ?? '(sans nom)'}{l.inbodyId ? ` · ${l.inbodyId}` : ''}</Texte>
                      {l.dateTest ? <Texte doux petit>{dateLongue(l.dateTest)} {heure(l.dateTest)}</Texte> : null}
                    </View>
                    <Texte doux petit>
                      {Object.entries(l.mesures).slice(0, 5).map(([k, v]) => `${LIBELLES_MESURE[k] ?? k} ${nombre(v)}`).join(' · ')}
                    </Texte>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espace.s, marginTop: espace.s }}>
                      {l.probleme ? (
                        <Pastille texte={l.probleme} couleur={couleurs.rouge} />
                      ) : nom ? (
                        <Pastille
                          texte={`→ ${nom} (${l.rapprochement === 'identifiant' ? 'identifiant' : l.rapprochement === 'nom' ? 'nom' : 'choisi'})`}
                          couleur={couleurs.vert}
                        />
                      ) : (
                        <Pastille texte="Adhérent non reconnu : ligne ignorée" couleur={couleurs.orange} />
                      )}
                      {!l.probleme ? (
                        <Pressable onPress={() => setOuverte(ouverte === l.numero ? null : l.numero)}>
                          <Texte petit gras style={{ color: couleurs.primaireFonce }}>{nom ? 'Changer' : 'Choisir l’adhérent'}</Texte>
                        </Pressable>
                      ) : null}
                      {nom ? (
                        <Pressable onPress={() => ignorer(l.numero)}>
                          <Texte petit doux>Ignorer</Texte>
                        </Pressable>
                      ) : null}
                    </View>
                    {ouverte === l.numero ? (
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: espace.s }}>
                        {base.adherents.map((a) => (
                          <Pressable key={a.id} onPress={() => choisirAdherent(l.numero, a.id)}
                            style={{ paddingHorizontal: espace.m, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: couleurs.bordure, backgroundColor: couleurs.fond }}>
                            <Texte petit>{a.prenom} {a.nom}</Texte>
                          </Pressable>
                        ))}
                      </View>
                    ) : null}
                  </Carte>
                );
              })}
              <Bouton
                titre={envoi ? 'Import…' : `Importer ${aImporter.length} résultat(s)`}
                onPress={importer}
                desactive={envoi || !aImporter.length}
                style={{ marginTop: espace.m }}
              />
            </>
          ) : null}
        </>
      ) : null}
    </Ecran>
  );
}
