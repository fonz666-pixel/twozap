import { Redirect, Stack } from 'expo-router';

import { estStaff, useSession } from '@/lib/session';
import { couleurs } from '@/theme';

/** Espace coach : réservé aux comptes « coach » et « admin ». Onglets + fiches adhérent par-dessus. */
export default function EspaceCoach() {
  const { chargement, session, profil } = useSession();
  if (chargement) return null;
  if (!session || !profil) return <Redirect href="/connexion" />;
  if (!estStaff(profil.role)) return <Redirect href="/accueil" />;

  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: couleurs.fond } }} />;
}
