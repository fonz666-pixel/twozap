import { BarlowCondensed_600SemiBold, BarlowCondensed_700Bold } from '@expo-google-fonts/barlow-condensed';
import { Inter_400Regular, Inter_500Medium, Inter_700Bold, useFonts } from '@expo-google-fonts/inter';
import { Stack, type ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { PastilleVisite } from '@/components/pastille-visite';
import { SessionProvider, useSession } from '@/lib/session';
import { couleurs } from '@/theme';

SplashScreen.preventAutoHideAsync();

function Navigation() {
  const { chargement } = useSession();
  const [polices] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_700Bold, BarlowCondensed_600SemiBold, BarlowCondensed_700Bold });
  useEffect(() => {
    if (!chargement && polices) SplashScreen.hideAsync();
  }, [chargement, polices]);
  if (!polices) return null;
  return (
    <>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: couleurs.fond } }} />
      <PastilleVisite />
    </>
  );
}

/**
 * Plutôt qu'une page blanche : si un écran plante (souvent un onglet resté ouvert pendant une mise à jour du site),
 * on recharge une fois la page automatiquement, sinon on propose un bouton.
 */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const deja = sessionStorage.getItem('twozap-recharge');
    if (!deja || Date.now() - Number(deja) > 60000) {
      sessionStorage.setItem('twozap-recharge', String(Date.now()));
      window.location.reload();
    }
  }, []);
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: couleurs.fond, gap: 16 }}>
      <Text style={{ color: couleurs.titre, fontSize: 20, fontWeight: '700', textAlign: 'center' }}>Oups, l'écran n'a pas pu s'afficher</Text>
      <Text style={{ color: couleurs.texteDoux, textAlign: 'center' }}>{error.message}</Text>
      <Pressable onPress={() => (Platform.OS === 'web' ? window.location.reload() : retry())}
        style={{ backgroundColor: couleurs.primaire, paddingHorizontal: 24, paddingVertical: 12, borderRadius: 999 }}>
        <Text style={{ color: couleurs.surPrimaire, fontWeight: '700' }}>Recharger</Text>
      </Pressable>
    </View>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <Navigation />
      </SessionProvider>
    </SafeAreaProvider>
  );
}
