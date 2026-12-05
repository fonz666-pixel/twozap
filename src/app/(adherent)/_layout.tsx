import { Redirect, Stack } from 'expo-router';

import { estStaff, useSession } from '@/lib/session';
import { couleurs } from '@/theme';

/**
 * Espace adhérent : réservé aux comptes « adherent ».
 * Onglets (accueil, parcours…) + écrans ouverts par-dessus (séance guidée, messages, bilan).
 */
export default function EspaceAdherent() {
  const { chargement, session, profil } = useSession();
  if (chargement) return null;
  if (!session || !profil) return <Redirect href="/connexion" />;
  if (estStaff(profil.role)) return <Redirect href="/coach" />;
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: couleurs.fond } }} />;
}
