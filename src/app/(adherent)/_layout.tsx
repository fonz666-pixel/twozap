import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/tabs';

import { icone, optionsOnglets } from '@/components/onglets';
import { estStaff, useSession } from '@/lib/session';

/** Espace adhérent : réservé aux comptes « adherent ». */
export default function EspaceAdherent() {
  const { chargement, session, profil } = useSession();
  if (chargement) return null;
  if (!session || !profil) return <Redirect href="/connexion" />;
  if (estStaff(profil.role)) return <Redirect href="/coach" />;

  return (
    <Tabs screenOptions={optionsOnglets}>
      <Tabs.Screen name="accueil" options={{ title: 'Accueil', tabBarIcon: icone('🏠') }} />
      <Tabs.Screen name="parcours" options={{ title: 'Parcours', tabBarIcon: icone('🧭') }} />
      <Tabs.Screen name="progression" options={{ title: 'Progression', tabBarIcon: icone('📈') }} />
      <Tabs.Screen name="seances" options={{ title: 'Séances', tabBarIcon: icone('📅') }} />
      <Tabs.Screen name="boutique" options={{ title: 'Boutique', tabBarIcon: icone('🛍️') }} />
    </Tabs>
  );
}
