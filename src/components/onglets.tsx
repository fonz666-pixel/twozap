import type { LucideIcon } from 'lucide-react-native';
import { View } from 'react-native';

import { couleurs, polices } from '@/theme';

/** Options communes des barres d'onglets (adhérent et coach). */
export const optionsOnglets = {
  headerShown: false,
  // Barre presque noire, onglet actif en orange.
  tabBarActiveTintColor: couleurs.primaire,
  tabBarInactiveTintColor: couleurs.texteDoux,
  tabBarStyle: { backgroundColor: couleurs.barre, borderTopWidth: 1, borderTopColor: couleurs.bordure, height: 68, paddingBottom: 10, paddingTop: 6 },
  tabBarLabelStyle: { fontSize: 11, fontFamily: polices.moyen },
};

/** Icône d'onglet vectorielle (Lucide), soulignée d'un point orange quand l'onglet est actif. */
export const icone = (Icone: LucideIcon) =>
  function IconeOnglet({ focused, color }: { focused: boolean; color: unknown }) {
    return (
      <View style={{ alignItems: 'center' }}>
        <Icone size={22} color={String(color)} strokeWidth={focused ? 2.4 : 1.8} />
      </View>
    );
  };
