import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { Logo } from '@/components/fresque';
import { Bouton, Carte, Ecran, Texte } from '@/components/ui';
import { heure } from '@/lib/format';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { couleurs, espace } from '@/theme';

/**
 * Arrivée après le scan du QR code affiché à l'accueil de la salle :
 * la séance réservée dans l'heure est pointée (présence enregistrée, carnet décompté).
 */
export default function Pointer() {
  const { c } = useLocalSearchParams<{ c?: string }>();
  const { chargement, session } = useSession();
  const [etat, setEtat] = useState<{ ok: boolean; texte: string } | null>(null);

  useEffect(() => {
    if (chargement || !session || etat) return;
    supabase.rpc('pointer_accueil', { p_code: c ?? '' }).then(({ data, error }) =>
      setEtat(error ? { ok: false, texte: error.message } : { ok: true, texte: `Bonne séance ! ${data.activite} à ${heure(data.debut)} : ${data.nombre > 1 ? `vos ${data.nombre} réservations sont pointées` : 'votre présence est enregistrée'}.` }));
  }, [chargement, session, c, etat]);

  return (
    <Ecran>
      <View style={{ alignItems: 'center', marginVertical: espace.xxl }}>
        <Logo taille={44} sousTitre="Bienvenue" />
      </View>
      {!chargement && !session ? (
        <Carte accent={couleurs.orange}>
          <Texte>Ouvrez d'abord votre espace Twozap sur ce téléphone (QR code d'accès donné par votre coach), puis scannez à nouveau.</Texte>
        </Carte>
      ) : etat ? (
        <Carte accent={etat.ok ? couleurs.vert : couleurs.rouge}>
          <Texte gras={etat.ok}>{etat.texte}</Texte>
        </Carte>
      ) : (
        <Carte><ActivityIndicator color={couleurs.primaire} /></Carte>
      )}
      <Bouton titre="Mon espace" variante="contour" onPress={() => router.replace('/')} style={{ marginTop: espace.m }} />
    </Ecran>
  );
}
