import { useState } from 'react';
import { View } from 'react-native';

import { QrCode } from '@/components/qr';
import { Bouton, Carte, Texte } from '@/components/ui';
import { adresseSite } from '@/config';
import { supabase } from '@/lib/supabase';
import { couleurs, espace } from '@/theme';

/**
 * Bloc de la fiche coach : QR code d'accès à l'appli pour l'adhérent.
 * Le coach le montre à la salle, l'adhérent le scanne avec l'appareil photo de son téléphone.
 * Usage unique, valable 1 heure (réglage Supabase des liens de connexion).
 */
export function AccesQr({ adherentId, prenom }: { adherentId: string; prenom: string }) {
  const [lien, setLien] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  async function generer() {
    setEnvoi(true); setErreur(null);
    const { data, error } = await supabase.functions.invoke('lien-acces', { body: { adherent_id: adherentId } });
    setEnvoi(false);
    if (error || !data?.token_hash) return setErreur(data?.erreur ?? error?.message ?? 'Erreur');
    setLien(`${adresseSite()}/activer?t=${encodeURIComponent(data.token_hash)}`);
  }

  return (
    <Carte accent={couleurs.primaire}>
      <Texte gras>Accès de {prenom} à l'appli</Texte>
      {lien ? (
        <View style={{ alignItems: 'center', marginVertical: espace.m }}>
          <QrCode valeur={lien} />
          <Texte doux petit style={{ textAlign: 'center', marginTop: espace.s }}>
            {prenom} scanne ce code avec l'appareil photo de son téléphone : son espace s'ouvre, sans mot de passe.
            Valable 1 heure, une seule fois.
          </Texte>
          <Bouton titre="Masquer" variante="contour" onPress={() => setLien(null)} style={{ marginTop: espace.m }} />
        </View>
      ) : (
        <>
          <Texte doux petit style={{ marginBottom: espace.m }}>
            À montrer à la salle (premier accès, changement de téléphone).
          </Texte>
          <Bouton titre={envoi ? 'Préparation…' : 'Afficher le QR code d’accès'} onPress={generer} desactive={envoi} />
        </>
      )}
      {erreur ? <Texte style={{ color: couleurs.rouge, marginTop: espace.s }}>{erreur}</Texte> : null}
    </Carte>
  );
}
