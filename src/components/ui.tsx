import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { arrondi, couleurs, espace, largeurMax, texte } from '@/theme';

/** Écran défilant, centré sur ordinateur, avec « tirer pour recharger ». */
export function Ecran({
  children,
  titre,
  sousTitre,
  recharger,
  chargement,
  erreur,
}: {
  children?: ReactNode;
  titre?: string;
  sousTitre?: string;
  recharger?: () => void;
  chargement?: boolean;
  erreur?: string | null;
}) {
  return (
    <SafeAreaView style={styles.fond} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.contenu}
        refreshControl={recharger ? <RefreshControl refreshing={false} onRefresh={recharger} /> : undefined}>
        {titre ? <Titre>{titre}</Titre> : null}
        {sousTitre ? <Texte doux style={{ marginTop: -espace.s, marginBottom: espace.l }}>{sousTitre}</Texte> : null}
        {erreur ? <Carte><Texte style={{ color: couleurs.rouge }}>Erreur : {erreur}</Texte></Carte> : null}
        {chargement ? <ActivityIndicator color={couleurs.primaire} style={{ marginTop: espace.xxl }} /> : children}
      </ScrollView>
    </SafeAreaView>
  );
}

export function Titre({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[styles.titre, style]}>{children}</Text>;
}

export function SousTitre({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[styles.sousTitre, style]}>{children}</Text>;
}

export function Texte({
  children,
  doux,
  gras,
  petit,
  style,
}: {
  children: ReactNode;
  doux?: boolean;
  gras?: boolean;
  petit?: boolean;
  style?: StyleProp<TextStyle>;
}) {
  return (
    <Text
      style={[
        styles.texte,
        doux && { color: couleurs.texteDoux },
        gras && { fontWeight: '700' },
        petit && { fontSize: texte.petit },
        style,
      ]}>
      {children}
    </Text>
  );
}

export function Carte({
  children,
  style,
  accent,
  onPress,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  accent?: string;
  onPress?: () => void;
}) {
  const contenu = (
    <View style={[styles.carte, accent ? { borderLeftWidth: 5, borderLeftColor: accent } : null, style]}>{children}</View>
  );
  if (!onPress) return contenu;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => pressed && { opacity: 0.75 }}>
      {contenu}
    </Pressable>
  );
}

export function Bouton({
  titre,
  onPress,
  variante = 'plein',
  desactive,
  style,
}: {
  titre: string;
  onPress: () => void;
  variante?: 'plein' | 'contour';
  desactive?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const plein = variante === 'plein';
  return (
    <Pressable
      disabled={desactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.bouton,
        plein ? { backgroundColor: couleurs.primaire } : { borderWidth: 1.5, borderColor: couleurs.marron },
        (pressed || desactive) && { opacity: 0.6 },
        style,
      ]}>
      <Text style={[styles.boutonTexte, { color: plein ? couleurs.surPrimaire : couleurs.marron }]}>{titre}</Text>
    </Pressable>
  );
}

export function Pastille({ texte: t, couleur }: { texte: string; couleur: string }) {
  return (
    <View style={[styles.pastille, { backgroundColor: couleur + '22', borderColor: couleur }]}>
      <Text style={[styles.pastilleTexte, { color: couleur }]}>{t}</Text>
    </View>
  );
}

/** Ligne libellé / valeur. */
export function Ligne({ libelle, valeur, style }: { libelle: string; valeur: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.ligne, style]}>
      <Texte doux style={{ flex: 1 }}>{libelle}</Texte>
      {typeof valeur === 'string' || typeof valeur === 'number' ? <Texte gras>{valeur}</Texte> : valeur}
    </View>
  );
}

/** Gros chiffre avec légende (solde du carnet, score…). */
export function Chiffre({ valeur, legende, couleur }: { valeur: string | number; legende: string; couleur?: string }) {
  return (
    <View style={{ alignItems: 'flex-start' }}>
      <Text style={[styles.chiffre, couleur ? { color: couleur } : null]}>{valeur}</Text>
      <Texte doux petit>{legende}</Texte>
    </View>
  );
}

export function Vide({ children }: { children: ReactNode }) {
  return <Texte doux style={{ textAlign: 'center', marginVertical: espace.xl }}>{children}</Texte>;
}

const styles = StyleSheet.create({
  fond: { flex: 1, backgroundColor: couleurs.fond },
  contenu: { padding: espace.l, paddingBottom: espace.xxl * 2, width: '100%', maxWidth: largeurMax, alignSelf: 'center' },
  titre: { fontSize: texte.titre, fontWeight: '800', color: couleurs.marron, marginBottom: espace.l },
  sousTitre: { fontSize: texte.grand, fontWeight: '700', color: couleurs.marron, marginTop: espace.l, marginBottom: espace.s },
  texte: { fontSize: texte.normal, color: couleurs.texte, lineHeight: 21 },
  carte: {
    backgroundColor: couleurs.carte,
    borderRadius: arrondi.m,
    padding: espace.l,
    marginBottom: espace.m,
    borderWidth: 1,
    borderColor: couleurs.bordure,
  },
  bouton: { borderRadius: arrondi.m, paddingVertical: espace.m, paddingHorizontal: espace.l, alignItems: 'center' },
  boutonTexte: { fontSize: texte.normal, fontWeight: '700' },
  pastille: { borderWidth: 1, borderRadius: 999, paddingHorizontal: espace.s, paddingVertical: 2, alignSelf: 'flex-start' },
  pastilleTexte: { fontSize: texte.petit, fontWeight: '700' },
  ligne: { flexDirection: 'row', alignItems: 'center', paddingVertical: espace.xs, gap: espace.s },
  chiffre: { fontSize: texte.enorme, fontWeight: '800', color: couleurs.marron },
});
