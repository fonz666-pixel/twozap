import { Text } from 'react-native';

import { couleurs } from '@/theme';

/** Options communes des barres d'onglets (adhérent et coach). */
export const optionsOnglets = {
  headerShown: false,
  // Barre chocolat (le « zap » de la fresque), onglet actif en orange.
  tabBarActiveTintColor: couleurs.primaire,
  tabBarInactiveTintColor: couleurs.betonClair,
  tabBarStyle: { backgroundColor: couleurs.marron, borderTopWidth: 0, height: 64, paddingBottom: 8, paddingTop: 4 },
  tabBarLabelStyle: { fontSize: 11, fontWeight: '600' as const },
};

/** Icône d'onglet provisoire (symbole) : à remplacer par les pictos de la charte. */
export const icone = (symbole: string) =>
  function Icone({ focused }: { focused: boolean }) {
    return <Text style={{ fontSize: 20, opacity: focused ? 1 : 0.55 }}>{symbole}</Text>;
  };
