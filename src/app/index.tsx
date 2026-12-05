import { Redirect } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';

import { estStaff, useSession } from '@/lib/session';
import { couleurs } from '@/theme';

/** Aiguillage : connexion, espace coach ou espace adhérent selon le rôle. */
export default function Aiguillage() {
  const { chargement, session, profil } = useSession();

  if (chargement) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', backgroundColor: couleurs.fond }}>
        <ActivityIndicator color={couleurs.primaire} />
      </View>
    );
  }
  if (!session || !profil) return <Redirect href="/connexion" />;
  return <Redirect href={estStaff(profil.role) ? '/coach' : '/accueil'} />;
}
