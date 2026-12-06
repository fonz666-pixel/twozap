import { router } from 'expo-router';
import { Image, Text, View } from 'react-native';

import { Bouton, Carte, Ecran, Pastille, SousTitre, Texte } from '@/components/ui';
import { arrondi, couleurs, espace, polices } from '@/theme';

const MARQUE: [string, string, string][] = [
  ['Orange Twozap', couleurs.primaire, 'Boutons, liens, chiffres clés'],
  ['Orange profond', couleurs.primaireFonce, 'Bouton appuyé, dégradés'],
  ['Orange clair', couleurs.jaune, 'Stages, événements, reflets'],
  ['Cuivre', couleurs.marronClair, 'Illustrations, accents chauds'],
  ['Chocolat', couleurs.marron, 'Ombres, fonds de visuels'],
  ['Crème', couleurs.creme, 'Bulle du logo, QR code, impression'],
];
const FONDS: [string, string, string][] = [
  ['Fond', couleurs.fond, 'Fond des écrans'],
  ['Carte', couleurs.carte, 'Blocs de contenu'],
  ['Carte en relief', couleurs.carteHaute, 'Champs, héros'],
  ['Bordure', couleurs.bordure, 'Séparations'],
];
const FEUX: [string, string, string][] = [
  ['Vert', couleurs.vert, 'Fait, présent, en forme'],
  ['Orange alerte', couleurs.orange, 'À surveiller'],
  ['Rouge', couleurs.rouge, 'Absent, urgent'],
  ['Bleu', couleurs.bleu, 'Information'],
];

/** Charte graphique de Twozap : logo, couleurs, polices, règles d'usage (pour les visuels et les publications). */
export default function Charte() {
  const nuancier = (l: [string, string, string][]) => (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espace.s }}>
      {l.map(([n, c, u]) => (
        <View key={n} style={{ flexBasis: '47%', flexGrow: 1, backgroundColor: couleurs.carte, borderRadius: arrondi.m, borderWidth: 1, borderColor: couleurs.bordure, overflow: 'hidden' }}>
          <View style={{ height: 54, backgroundColor: c }} />
          <View style={{ padding: espace.s }}>
            <Texte gras>{n}</Texte>
            <Texte doux petit>{c.toUpperCase()} · {u}</Texte>
          </View>
        </View>
      ))}
    </View>
  );
  return (
    <Ecran titre="Charte graphique" sousTitre="Les repères visuels de Twozap">
      <Bouton titre="← Retour" variante="contour" onPress={() => (router.canGoBack() ? router.back() : router.navigate('/coach/reglages'))} style={{ marginBottom: espace.m }} />
      <Carte style={{ alignItems: 'center', backgroundColor: couleurs.creme }}>
        <Image source={require('../../../assets/images/logo-twozap.png')} style={{ width: 220, height: 140 }} resizeMode="contain" />
      </Carte>
      <Texte doux petit style={{ marginTop: espace.s }}>
        Le logo garde toujours ses couleurs et une marge autour de lui. Sur fond sombre, le poser dans sa bulle crème.
      </Texte>

      <SousTitre>Couleurs de la marque</SousTitre>
      {nuancier(MARQUE)}
      <SousTitre>Fonds (thème sombre)</SousTitre>
      {nuancier(FONDS)}
      <SousTitre>Feux d'état</SousTitre>
      <Texte doux petit style={{ marginBottom: espace.s }}>Réservés aux états (présence, forme, alertes) : jamais en décor.</Texte>
      {nuancier(FEUX)}

      <SousTitre>Polices</SousTitre>
      <Carte>
        <Text style={{ fontFamily: polices.titre, fontSize: 34, color: couleurs.titre, textTransform: 'uppercase' }}>Barlow Condensed</Text>
        <Texte doux petit>Titres et chiffres : serrée, sportive, en majuscules pour les titres.</Texte>
        <Text style={{ fontFamily: polices.chiffre, fontSize: 40, color: couleurs.primaire, marginTop: espace.s }}>12 · 85 % · 1 900 €</Text>
        <View style={{ height: 1, backgroundColor: couleurs.bordure, marginVertical: espace.m }} />
        <Text style={{ fontFamily: polices.gras, fontSize: 17, color: couleurs.texte }}>Inter</Text>
        <Texte>Texte courant, boutons et formulaires. Lisible en petit, sur téléphone.</Texte>
      </Carte>

      <SousTitre>Éléments</SousTitre>
      <Carte accent={couleurs.primaire}>
        <View style={{ flexDirection: 'row', gap: espace.s, flexWrap: 'wrap', marginBottom: espace.m }}>
          <Pastille texte="Présent" couleur={couleurs.vert} />
          <Pastille texte="À valider" couleur={couleurs.orange} />
          <Pastille texte="Stage" couleur={couleurs.jaune} />
          <Pastille texte="Absent" couleur={couleurs.rouge} />
        </View>
        <Bouton titre="Bouton principal" onPress={() => {}} style={{ marginBottom: espace.s }} />
        <Bouton titre="Bouton secondaire" variante="contour" onPress={() => {}} />
      </Carte>

      <SousTitre>Ton des textes</SousTitre>
      <Carte>
        <Texte>• Vouvoiement, phrases courtes, verbes d'action (« Réserver », « Je m'inscris »).</Texte>
        <Texte>• Signer « Patrice et Christophe » : la salle, ce sont eux.</Texte>
        <Texte>• Pas de jargon : « séance », « carnet », « bilan ».</Texte>
        <Texte>• Visuels des publications : photos de la salle et des adhérents (avec leur accord), lumière chaude, orange en touche.</Texte>
      </Carte>
    </Ecran>
  );
}
