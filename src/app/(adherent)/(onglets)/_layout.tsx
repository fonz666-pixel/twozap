import { Tabs } from 'expo-router/tabs';

import { House, Route, TrendingUp, CalendarDays, ShoppingBag } from 'lucide-react-native';

import { icone, optionsOnglets } from '@/components/onglets';

/** Onglets de l'espace adhérent. */
export default function OngletsAdherent() {
  return (
    <Tabs screenOptions={optionsOnglets}>
      <Tabs.Screen name="accueil" options={{ title: 'Accueil', tabBarIcon: icone(House) }} />
      <Tabs.Screen name="parcours" options={{ title: 'Parcours', tabBarIcon: icone(Route) }} />
      <Tabs.Screen name="progression" options={{ title: 'Progression', tabBarIcon: icone(TrendingUp) }} />
      <Tabs.Screen name="seances" options={{ title: 'Séances', tabBarIcon: icone(CalendarDays) }} />
      <Tabs.Screen name="boutique" options={{ title: 'Boutique', tabBarIcon: icone(ShoppingBag) }} />
    </Tabs>
  );
}
