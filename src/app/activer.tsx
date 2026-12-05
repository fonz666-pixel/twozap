import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { Logo } from '@/components/fresque';
import { Bouton, Carte, Ecran, Texte } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { couleurs, espace } from '@/theme';

/**
 * Arrivée après le scan du QR code montré par le coach : le jeton à usage unique
 * ouvre la session de l'adhérent sur son téléphone, sans mot de passe.
 * La session reste ensuite ouverte (pas besoin de se reconnecter à chaque visite).
 */
export default function Activer() {
  const { t } = useLocalSearchParams<{ t?: string }>();
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      if (!t) return setErreur('Lien incomplet.');
      // Si un autre compte était ouvert sur cet appareil, on le ferme d'abord.
      await supabase.auth.signOut({ scope: 'local' });
      const { error } = await supabase.auth.verifyOtp({ token_hash: t, type: 'email' });
      if (error) return setErreur('Ce QR code a expiré ou a déjà servi. Demandez-en un nouveau à votre coach.');
      router.replace('/');
    })();
  }, [t]);

  return (
    <Ecran>
      <View style={{ alignItems: 'center', marginVertical: espace.xxl }}>
        <Logo taille={44} sousTitre="Coaching sportif" />
      </View>
      {erreur ? (
        <Carte accent={couleurs.rouge}>
          <Texte>{erreur}</Texte>
          <Bouton titre="Aller à la connexion" variante="contour" onPress={() => router.replace('/connexion')} style={{ marginTop: espace.m }} />
        </Carte>
      ) : (
        <Carte>
          <ActivityIndicator color={couleurs.primaire} />
          <Texte doux style={{ textAlign: 'center', marginTop: espace.m }}>Ouverture de votre espace…</Texte>
        </Carte>
      )}
    </Ecran>
  );
}
