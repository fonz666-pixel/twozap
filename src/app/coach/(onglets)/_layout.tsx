import { Tabs } from 'expo-router/tabs';

import { CalendarDays, Dumbbell, Megaphone, Settings, Users } from 'lucide-react-native';

import { icone, optionsOnglets } from '@/components/onglets';

/** Onglets de l'espace coach. */
export default function OngletsCoach() {
  return (
    <Tabs screenOptions={optionsOnglets}>
      <Tabs.Screen name="index" options={{ title: 'Adhérents', tabBarIcon: icone(Users) }} />
      <Tabs.Screen name="bibliotheque" options={{ title: 'Bibliothèque', tabBarIcon: icone(Dumbbell) }} />
      <Tabs.Screen name="planning" options={{ title: 'Planning', tabBarIcon: icone(CalendarDays) }} />
      <Tabs.Screen name="publications" options={{ title: 'Publications', tabBarIcon: icone(Megaphone) }} />
      <Tabs.Screen name="reglages" options={{ title: 'Réglages', tabBarIcon: icone(Settings) }} />
    </Tabs>
  );
}
