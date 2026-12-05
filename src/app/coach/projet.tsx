import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';

import { Bouton, Carte, Ecran, SousTitre, Texte } from '@/components/ui';
import { useChargement } from '@/lib/donnees';
import { supabase } from '@/lib/supabase';
import { arrondi, couleurs, espace, polices } from '@/theme';

/**
 * Projet de la future salle de Mérignac, réservé aux coachs.
 * Les visuels sont dans le stockage privé « projet » (lisible des seuls coachs),
 * jamais dans le dépôt : l'appli demande des liens temporaires (1 h).
 */
const VUES = [
  { f: 'version-1', titre: 'Version 1', note: 'Plafond blanc avec dalles colorées, sol caoutchouc gris clair, briquettes.' },
  { f: 'version-2', titre: 'Version 2', note: 'Sol parquet, petit espace d’attente.' },
  { f: 'version-2bis', titre: 'Version 2 bis', note: 'Nouvelle banque d’accueil.' },
  { f: 'version-3', titre: 'Version 3', note: 'Zone boxe délimitée par un tapis affleurant, liseré terracotta et blanc cassé, poteaux noirs, 3 sacs de boxe, double porte d’entrée.' },
  { f: 'zones', titre: 'Plan des zones', note: 'Répartition des espaces sur le plateau.' },
];

const ZONES: [string, string, string][] = [
  ['Boxe', 'Sacs, ring au sol, coaching', couleurs.rouge],
  ['TRX', 'Portique, mobilité, sol libre', couleurs.primaire],
  ['Vélo', '6 à 8 vélos face au mur écran', couleurs.bleu],
  ['Power Plate', '3 à 4 postes, près des vestiaires', couleurs.vert],
  ['Accueil et attente', 'Banque comptoir, banquette, casiers', couleurs.jaune],
  ['Vestiaires', 'Existants, conservés', couleurs.texteDoux],
];

export default function Projet() {
  const { width } = useWindowDimensions();
  const largeur = Math.min(width, 720) - espace.l * 2;
  const [index, setIndex] = useState(0);
  const { donnees: urls, erreur, chargement, recharger } = useChargement(async () => {
    const { data, error } = await supabase.storage.from('projet').createSignedUrls(VUES.map((v) => `merignac/${v.f}.jpg`), 3600);
    if (error) throw error;
    return (data ?? []).map((d) => d.signedUrl ?? '');
  }, []);
  const vue = VUES[index];

  return (
    <Ecran titre="Projet Mérignac" sousTitre="La future salle · réservé aux coachs" chargement={chargement && !urls} erreur={erreur} recharger={recharger}>
      {urls ? (
        <>
          <View style={{ borderRadius: arrondi.l, overflow: 'hidden', backgroundColor: couleurs.carte, marginBottom: espace.s }}>
            <Image source={{ uri: urls[index] }} style={{ width: largeur, height: largeur * (vue.f === 'zones' ? 0.72 : 0.62) }} resizeMode="cover" />
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: espace.s, paddingBottom: espace.s }}>
            {VUES.map((v, i) => (
              <Pressable key={v.f} onPress={() => setIndex(i)} style={{ borderRadius: arrondi.s, overflow: 'hidden', borderWidth: 2, borderColor: i === index ? couleurs.primaire : 'transparent' }}>
                <Image source={{ uri: urls[i] }} style={{ width: 92, height: 60 }} />
              </Pressable>
            ))}
          </ScrollView>
          <Carte accent={couleurs.primaire}>
            <Text style={{ fontFamily: polices.titre, fontSize: 22, color: couleurs.titre, textTransform: 'uppercase' }}>{vue.titre}</Text>
            <Texte doux>{vue.note}</Texte>
          </Carte>
        </>
      ) : null}

      <SousTitre>Le lieu</SousTitre>
      <Carte>
        <Texte gras>Immeuble Le France, 1er étage</Texte>
        <Texte>9 rue Montgolfier, 33700 Mérignac</Texte>
        <View style={{ flexDirection: 'row', gap: espace.s, marginTop: espace.m }}>
          {([['175,51 m²', 'plateau Twozap'], ['412 m²', 'surface totale'], ['P', 'parking sur place']] as const).map(([v, l]) => (
            <View key={l} style={{ flex: 1, backgroundColor: couleurs.carteHaute, borderRadius: arrondi.m, padding: espace.m }}>
              <Text style={{ fontFamily: polices.chiffre, fontSize: 24, color: couleurs.primaire }}>{v}</Text>
              <Texte doux petit>{l}</Texte>
            </View>
          ))}
        </View>
      </Carte>

      <SousTitre>Les zones</SousTitre>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espace.s, marginBottom: espace.l }}>
        {ZONES.map(([n, d, c]) => (
          <View key={n} style={{ flexGrow: 1, flexBasis: '45%', backgroundColor: couleurs.carte, borderRadius: arrondi.m, borderWidth: 1, borderColor: couleurs.bordure, padding: espace.m }}>
            <View style={{ width: 24, height: 4, borderRadius: 2, backgroundColor: c, marginBottom: 6 }} />
            <Texte gras>{n}</Texte>
            <Texte doux petit>{d}</Texte>
          </View>
        ))}
      </View>
      <Bouton titre="Retour" variante="contour" onPress={() => router.back()} />
    </Ecran>
  );
}
