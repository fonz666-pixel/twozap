import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Bouton, Carte, Texte } from '@/components/ui';
import { useChargement, verifier } from '@/lib/donnees';
import { euros } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { arrondi, couleurs, espace, polices } from '@/theme';

/**
 * Recharge du carnet par le coach (réglé à la salle : carte, espèces, chèque).
 * L'adhérent reçoit un e-mail « carnet rechargé » et peut réserver tout de suite.
 */
export function CarnetCoach({ adherentId, prenom, onFait }: { adherentId: string; prenom: string; onFait: () => void }) {
  const [ouvert, setOuvert] = useState(false);
  const [choix, setChoix] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);
  const { donnees: offres } = useChargement(async () =>
    (await supabase.from('packages').select('id, nom, nb_seances, prix_cents, type').eq('actif', true).gt('nb_seances', 0).order('ordre').then(verifier)) as any[], []);

  async function valider() {
    const o = offres?.find((x) => x.id === choix);
    if (!o) return;
    setEnvoi(true);
    const { error } = await supabase.rpc('crediter_carnet', { p_adherent: adherentId, p_package: o.id });
    setEnvoi(false);
    if (error) return setMessage({ ok: false, texte: error.message });
    setMessage({ ok: true, texte: `${o.nom} ajouté : ${o.nb_seances} séance${o.nb_seances > 1 ? 's' : ''} pour ${prenom}. Un e-mail de confirmation lui est envoyé.` });
    setOuvert(false); setChoix(null);
    onFait();
  }

  return (
    <>
      {message ? <Carte accent={message.ok ? couleurs.vert : couleurs.rouge}><Texte>{message.texte}</Texte></Carte> : null}
      {!ouvert ? (
        <Bouton titre="+ Recharger le carnet" variante="contour" onPress={() => { setOuvert(true); setMessage(null); }} style={{ marginBottom: espace.m }} />
      ) : (
        <Carte accent={couleurs.primaire}>
          <Texte gras style={{ marginBottom: espace.s }}>Recharger le carnet de {prenom}</Texte>
          <Texte doux petit style={{ marginBottom: espace.m }}>Réglé à la salle. Les séances sont créditées tout de suite.</Texte>
          {(offres ?? []).map((o) => (
            <Pressable key={o.id} onPress={() => setChoix(o.id)}
              style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: espace.m, marginBottom: espace.s, borderRadius: arrondi.m,
                borderWidth: 1, borderColor: choix === o.id ? couleurs.primaire : couleurs.bordure, backgroundColor: choix === o.id ? couleurs.primaireClair : couleurs.carteHaute }}>
              <View style={{ flex: 1 }}>
                <Texte gras>{o.nom}</Texte>
                <Texte doux petit>{o.nb_seances} séance{o.nb_seances > 1 ? 's' : ''}</Texte>
              </View>
              <Text style={{ fontFamily: polices.chiffre, fontSize: 20, color: couleurs.titre }}>{euros(o.prix_cents)}</Text>
            </Pressable>
          ))}
          <View style={{ flexDirection: 'row', gap: espace.s, marginTop: espace.s }}>
            <Bouton titre="Créditer" onPress={valider} desactive={!choix || envoi} style={{ flex: 1 }} />
            <Bouton titre="Annuler" variante="contour" onPress={() => setOuvert(false)} style={{ flex: 1 }} />
          </View>
        </Carte>
      )}
    </>
  );
}
