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
      // Le jeton remplace la session ouverte seulement s'il est valable : rescanner un QR déjà utilisé
      // ne doit jamais déconnecter l'adhérent (avant : déconnexion d'abord, puis refus du jeton).
      const { error } = await supabase.auth.verifyOtp({ token_hash: t, type: 'email' });
      if (!error) return router.replace('/');
      const { data } = await supabase.auth.getSession();
      if (data.session) return router.replace('/');   // déjà connecté : on ouvre simplement l'appli
      setErreur('Ce QR code a déjà servi ou a expiré (il est valable une fois, pendant 1 h). '
        + 'Demandez-en un nouveau à votre coach, ou connectez-vous avec votre e-mail.');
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
