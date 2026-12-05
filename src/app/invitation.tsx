import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { Fresque, Logo } from '@/components/fresque';
import { Carte, Ecran, Texte } from '@/components/ui';
import { useChargement } from '@/lib/donnees';
import { dateLongue, heure } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { arrondi, couleurs, espace } from '@/theme';

/** Page envoyée à l'invité d'un adhérent (sans compte) : le jour, l'heure et l'adresse. */
export default function Invitation() {
  const { c } = useLocalSearchParams<{ c?: string }>();
  const { donnees: inv, chargement } = useChargement(async () => {
    const { data } = await supabase.rpc('voir_invitation', { p_code: c ?? '' });
    return data as any;
  }, [c]);

  return (
    <Ecran chargement={chargement && !inv}>
      <View style={{ borderRadius: arrondi.l, overflow: 'hidden', marginBottom: espace.l, justifyContent: 'center', alignItems: 'center' }}>
        <Fresque hauteur={170} />
        <View style={{ position: 'absolute', backgroundColor: couleurs.carte + 'EE', borderRadius: arrondi.l, padding: espace.m }}>
          <Logo taille={40} sousTitre="Invitation" />
        </View>
      </View>
      {inv && inv.statut !== 'annule' ? (
        <Carte accent={couleurs.primaire}>
          <Texte gras style={{ fontSize: 20 }}>Bonjour {inv.prenom} !</Texte>
          <Texte style={{ marginTop: espace.s }}>
            {inv.invite_par} vous invite à une séance de {inv.activite}, {dateLongue(inv.debut)} à {heure(inv.debut)}.
          </Texte>
          <Texte doux style={{ marginTop: espace.m }}>
            Présentez-vous à l'accueil 10 minutes avant : un coach vous accueille. Prévoyez une tenue de sport et une bouteille d'eau.
          </Texte>
        </Carte>
      ) : !chargement ? (
        <Carte accent={couleurs.rouge}><Texte>Cette invitation n'existe pas ou a été annulée.</Texte></Carte>
      ) : null}
    </Ecran>
  );
}
