import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { SessionProvider, useSession } from '@/lib/session';
import { couleurs } from '@/theme';

SplashScreen.preventAutoHideAsync();

function Navigation() {
  const { chargement } = useSession();
  useEffect(() => {
    if (!chargement) SplashScreen.hideAsync();
  }, [chargement]);
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: couleurs.fond } }} />;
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
