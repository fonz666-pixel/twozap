import type { ReactNode } from 'react';
import {
  Image,
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { arrondi, couleurs, espace, largeurMax, polices, texte } from '@/theme';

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
        {titre ? (
          // Titre, avec le coureur du logo Twozap à droite.
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Titre style={{ flex: 1 }}>{titre}</Titre>
            <Image source={require('../../assets/images/coureur-twozap.png')} style={{ width: 72, height: 42 }} resizeMode="contain" accessibilityLabel="Twozap" />
          </View>
        ) : null}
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

/** Sous-titre souligné d'un coup de bombe orange. */
export function SousTitre({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return (
    <View style={{ alignSelf: 'flex-start', marginTop: espace.l, marginBottom: espace.s }}>
      <Text style={[styles.sousTitre, style]}>{children}</Text>
      <View style={styles.trait} />
    </View>
  );
}

export function Texte({
  children,
  doux,
  gras,
  petit,
  style,
  numberOfLines,
}: {
  children: ReactNode;
  doux?: boolean;
  gras?: boolean;
  petit?: boolean;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
}) {
  return (
    <Text
      numberOfLines={numberOfLines}
      style={[
        styles.texte,
        doux && { color: couleurs.texteDoux },
        gras && { fontFamily: polices.gras, fontWeight: '700' },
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
    <View style={[styles.carte, style]}>
      {accent ? <View style={{ position: 'absolute', left: 0, top: espace.l, width: 3, height: 26, borderTopRightRadius: 3, borderBottomRightRadius: 3, backgroundColor: accent }} /> : null}
      {children}
    </View>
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
        plein ? { backgroundColor: couleurs.primaire } : { borderWidth: 1.5, borderColor: couleurs.bordure, backgroundColor: couleurs.carteHaute },
        (pressed || desactive) && { opacity: 0.6 },
        style,
      ]}>
      <Text style={[styles.boutonTexte, { color: plein ? couleurs.surPrimaire : couleurs.texte }]}>{titre}</Text>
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
  titre: { fontSize: texte.titre, fontFamily: polices.titre, color: couleurs.titre, marginBottom: espace.l, letterSpacing: 0.2, textTransform: 'uppercase' },
  sousTitre: { fontSize: 22, fontFamily: polices.titre, color: couleurs.titre, letterSpacing: 0.3, textTransform: 'uppercase' },
  trait: { height: 3, width: 28, borderRadius: 2, backgroundColor: couleurs.primaire, marginTop: 3, transform: [{ skewX: '-20deg' }] },
  texte: { fontSize: texte.normal, fontFamily: polices.texte, color: couleurs.texte, lineHeight: 21 },
  carte: {
    backgroundColor: couleurs.carte,
    borderRadius: arrondi.m,
    padding: espace.l,
    marginBottom: espace.m,
    borderWidth: 1,
    borderColor: couleurs.bordure,
  },
  bouton: { borderRadius: 999, paddingVertical: 14, paddingHorizontal: espace.l, alignItems: 'center' },
  boutonTexte: { fontSize: texte.normal, fontFamily: polices.gras, fontWeight: '700' },
  pastille: { borderWidth: 1, borderRadius: 999, paddingHorizontal: espace.s, paddingVertical: 2, alignSelf: 'flex-start' },
  pastilleTexte: { fontSize: texte.petit, fontFamily: polices.gras, fontWeight: '700' },
  ligne: { flexDirection: 'row', alignItems: 'center', paddingVertical: espace.xs, gap: espace.s },
  champ: {
    borderWidth: 1,
    borderColor: couleurs.bordure,
    borderRadius: arrondi.s,
    padding: espace.m,
    fontSize: texte.normal,
    backgroundColor: couleurs.carteHaute,
    color: couleurs.texte,
    fontFamily: polices.texte,
  },
  chiffre: { fontSize: texte.enorme, fontFamily: polices.chiffre, color: couleurs.titre, lineHeight: texte.enorme * 1.05 },
});

/** Champ de saisie avec libellé. */
export function Champ({
  libelle,
  valeur,
  onChange,
  clavier,
  placeholder,
  unite,
  style,
}: {
  libelle: string;
  valeur: string;
  onChange: (v: string) => void;
  clavier?: 'default' | 'numeric' | 'email-address' | 'phone-pad' | 'decimal-pad';
  placeholder?: string;
  unite?: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[{ marginBottom: espace.m }, style]}>
      <Texte petit doux style={{ marginBottom: 4 }}>{libelle}{unite ? ` (${unite})` : ''}</Texte>
      <TextInput
        value={valeur}
        onChangeText={onChange}
        keyboardType={clavier ?? 'default'}
        placeholder={placeholder}
        placeholderTextColor={couleurs.texteDoux}
        autoCapitalize={clavier === 'email-address' ? 'none' : 'sentences'}
        style={styles.champ}
      />
    </View>
  );
}

/** Choix exclusif sous forme de boutons. */
export function Choix<T extends string>({
  libelle,
  options,
  valeur,
  onChange,
}: {
  libelle: string;
  options: [T, string][];
  valeur: T;
  onChange: (v: T) => void;
}) {
  return (
    <View style={{ marginBottom: espace.m }}>
      <Texte petit doux style={{ marginBottom: 4 }}>{libelle}</Texte>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espace.s }}>
        {options.map(([v, l]) => (
          <Pressable
            key={v}
            onPress={() => onChange(v)}
            style={{
              paddingHorizontal: espace.m,
              paddingVertical: espace.s,
              borderRadius: arrondi.s,
              borderWidth: 1.5,
              borderColor: v === valeur ? couleurs.primaire : couleurs.bordure,
              backgroundColor: v === valeur ? couleurs.primaireClair : couleurs.carte,
            }}>
            <Text style={{ color: couleurs.texte, fontFamily: v === valeur ? polices.gras : polices.texte }}>{l}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/** Convertit une saisie française (« 72,5 ») en nombre, ou null. */
export const lireNombre = (s: string): number | null => {
  const v = Number(s.replace(',', '.').replace(/\s/g, ''));
  return s.trim() === '' || Number.isNaN(v) ? null : v;
};
