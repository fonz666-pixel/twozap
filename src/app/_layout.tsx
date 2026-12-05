import { BarlowCondensed_600SemiBold, BarlowCondensed_700Bold } from '@expo-google-fonts/barlow-condensed';
import { Inter_400Regular, Inter_500Medium, Inter_700Bold, useFonts } from '@expo-google-fonts/inter';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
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

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <Navigation />
      </SessionProvider>
    </SafeAreaProvider>
  );
}
