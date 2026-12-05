import * as DocumentPicker from 'expo-document-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Bouton, Carte, Ecran, Pastille, SousTitre, Texte } from '@/components/ui';
import { useChargement, verifier } from '@/lib/donnees';
import { dateLongue, heure, LIBELLES_MESURE, nombre } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { analyser, CSV_EXEMPLE, type AdherentConnu, type LigneImport } from '@/metier/inbody';
import { couleurs, espace } from '@/theme';

/**
 * Import des résultats InBody (fichier CSV exporté par Lookin'Body 120).
 * Étapes : choisir le fichier, vérifier l'aperçu (adhérent reconnu ou à choisir), importer.
 */
export default function ImportInbody() {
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
  const [resultat, setResultat] = useState<{ crees: number; completes: number; doublons: number } | null>(null);

  function charger(texte: string, nom: string) {
    if (!base) return;
    const a = analyser(texte, base.carte, base.adherents);
    if (!a.lignes.length) return setErreur('Le fichier ne contient aucune ligne de résultats.');
    setErreur(null); setResultat(null); setNomFichier(nom); setLignes(a.lignes); setIgnorees(a.colonnesIgnorees);
  }

  async function choisirFichier() {
    setErreur(null);
    const r = await DocumentPicker.getDocumentAsync({
      type: ['text/csv', 'text/comma-separated-values', 'text/plain', 'application/vnd.ms-excel', '*/*'],
      copyToCacheDirectory: true,
    });
    if (r.canceled || !r.assets?.length) return;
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
    const r = await supabase.rpc('importer_inbody', {
      p_lignes: aImporter.map((l) => ({ adherent_id: l.adherentId, date_test: l.dateTest, mesures: l.mesures })),
    });
    setEnvoi(false);
    if (r.error) return setErreur(r.error.message);
    setResultat(r.data as any);
  }

  const nomAdherent = (id: string | null) => {
    const a = base?.adherents.find((x) => x.id === id);
    return a ? `${a.prenom} ${a.nom}` : null;
  };

  return (
    <Ecran titre="Import InBody" sousTitre="Fichier CSV exporté par Lookin'Body 120" chargement={chargement && !base} erreur={erreurChargement}>
      <Bouton titre="← Retour" variante="contour" onPress={() => (router.canGoBack() ? router.back() : router.navigate('/coach'))} style={{ marginBottom: espace.l }} />
      {base ? (
        <>
          <Carte>
            <Texte style={{ marginBottom: espace.m }}>
              Chaque ligne est rattachée à un adhérent par son identifiant InBody, sinon par son nom. Les résultats déjà importés
              (même adhérent, même date et heure) sont ignorés.
            </Texte>
            <Bouton titre="Choisir un fichier CSV" onPress={choisirFichier} />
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
