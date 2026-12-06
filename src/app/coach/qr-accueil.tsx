import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { QrCode } from '@/components/qr';
import { Bouton, Carte, Ecran, Texte } from '@/components/ui';
import { adresseSite } from '@/config';
import { useChargement } from '@/lib/donnees';
import { supabase } from '@/lib/supabase';
import { couleurs, espace } from '@/theme';

/**
 * QR code à afficher (ou imprimer) à l'accueil de la salle.
 * L'adhérent le scanne en arrivant : sa séance de l'heure est pointée « présent ».
 * Changer le code rend inutilisables les anciennes copies (photo partagée, affiche).
 */
export default function QrAccueil() {
  const [envoi, setEnvoi] = useState(false);
  const { donnees: code, erreur, chargement, recharger } = useChargement(async () => {
    const { data, error } = await supabase.rpc('code_accueil', { p_nouveau: false });
    if (error) throw error;
    return data as string;
  }, []);

  async function changer() {
    setEnvoi(true);
    await supabase.rpc('code_accueil', { p_nouveau: true });
    setEnvoi(false);
    recharger();
  }

  return (
    <Ecran titre="QR de l'accueil" sousTitre="À scanner en arrivant" chargement={chargement && !code} erreur={erreur} recharger={recharger}>
      {code ? (
        <Carte style={{ alignItems: 'center' }}>
          <QrCode valeur={`${adresseSite()}/pointer?c=${code}`} taille={260} />
          <Texte doux petit style={{ marginTop: espace.m, textAlign: 'center' }}>
            L'adhérent scanne ce code avec son téléphone : sa séance (de 30 min avant à 1 h après le début) est pointée.
          </Texte>
        </Carte>
      ) : null}
      <View style={{ gap: espace.s }}>
        <Bouton titre="Mode borne (tablette de l'accueil)" onPress={() => router.push('/coach/borne')} />
        <Texte petit style={{ color: couleurs.texteDoux }}>
          Plein écran, toujours allumé : QR code, heure et séances du jour (sans nom d'adhérent). Pour sortir : appui long sur le cadenas en bas à droite, puis mot de passe du coach.
        </Texte>
        <Bouton titre="Changer le code" variante="contour" onPress={changer} desactive={envoi} />
        <Texte petit style={{ color: couleurs.texteDoux }}>
          À faire si une photo du QR code circule : l'ancien ne marchera plus, il faudra réimprimer celui-ci.
        </Texte>
        <Bouton titre="Retour" variante="contour" onPress={() => router.back()} />
      </View>
    </Ecran>
  );
}
