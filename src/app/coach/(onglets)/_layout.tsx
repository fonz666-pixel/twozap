import { Tabs } from 'expo-router/tabs';

import { icone, optionsOnglets } from '@/components/onglets';

/** Onglets de l'espace coach. */
export default function OngletsCoach() {
  return (
    <Tabs screenOptions={optionsOnglets}>
      <Tabs.Screen name="index" options={{ title: 'Adhérents', tabBarIcon: icone('👥') }} />
      <Tabs.Screen name="planning" options={{ title: 'Planning', tabBarIcon: icone('📅') }} />
      <Tabs.Screen name="publications" options={{ title: 'Publications', tabBarIcon: icone('📣') }} />
      <Tabs.Screen name="reglages" options={{ title: 'Réglages', tabBarIcon: icone('⚙️') }} />
    </Tabs>
  );
}
