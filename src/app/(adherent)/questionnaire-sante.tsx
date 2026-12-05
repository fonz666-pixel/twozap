import { router } from 'expo-router';
import { Check } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Bouton, Carte, Champ, Ecran, Texte } from '@/components/ui';
import { lireReglages, useChargement } from '@/lib/donnees';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { arrondi, couleurs, espace } from '@/theme';

/**
 * Questionnaire de contre-indications (EMS, cryothérapie), rempli par l'adhérent.
 * La liste vient des réglages ; le coach est prévenu par e-mail et valide sur la fiche.
 */
export default function QuestionnaireSante() {
  const { adherentId } = useSession();
  const { donnees: liste } = useChargement(async () => ((await lireReglages()).contre_indications ?? []) as string[], []);
  const [reponses, setReponses] = useState<Record<string, boolean>>({});
  const [precisions, setPrecisions] = useState('');
  const [atteste, setAtteste] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [fait, setFait] = useState(false);

  async function envoyer() {
    if (!atteste) return setErreur('Merci de cocher l’attestation.');
    setEnvoi(true);
    const tout = Object.fromEntries((liste ?? []).map((l) => [l, !!reponses[l]]));
    const { error } = await supabase.from('health_screening').insert({ adherent_id: adherentId, reponses: tout, precisions: precisions.trim() || null, consentement_signe: true });
    setEnvoi(false);
    if (error) return setErreur(error.message);
    setFait(true);
  }

  const Case = ({ ok, texte, onPress }: { ok: boolean; texte: string; onPress: () => void }) => (
    <Pressable onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: espace.m, paddingVertical: espace.s }}>
      <View style={{ width: 26, height: 26, borderRadius: 8, borderWidth: 2, borderColor: ok ? couleurs.primaire : couleurs.bordure,
        backgroundColor: ok ? couleurs.primaire : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
        {ok ? <Check size={16} color={couleurs.surPrimaire} /> : null}
      </View>
      <Texte style={{ flex: 1 }}>{texte}</Texte>
    </Pressable>
  );

  if (fait) {
    return (
      <Ecran titre="Questionnaire envoyé">
        <Carte accent={couleurs.vert}>
          <Texte>Merci ! Votre coach va le relire et le valider. Vous recevrez un e-mail : vous pourrez alors réserver les séances EMS et cryothérapie.</Texte>
        </Carte>
        <Bouton titre="Retour à mes séances" onPress={() => router.replace('/seances')} />
      </Ecran>
    );
  }

  return (
    <Ecran titre="Questionnaire de santé" sousTitre="Avant une séance EMS ou cryothérapie">
      <Carte>
        <Texte gras style={{ marginBottom: espace.s }}>Êtes-vous concerné(e) par l’un de ces points ?</Texte>
        <Texte doux petit style={{ marginBottom: espace.s }}>Cochez seulement ce qui vous concerne.</Texte>
        {(liste ?? []).map((l) => (
          <Case key={l} ok={!!reponses[l]} texte={l} onPress={() => setReponses({ ...reponses, [l]: !reponses[l] })} />
        ))}
      </Carte>
      <Carte>
        <Champ libelle="Précisions (facultatif)" valeur={precisions} onChange={setPrecisions} placeholder="Traitement, date d’opération…" />
        <View style={{ borderRadius: arrondi.m, backgroundColor: couleurs.carteHaute, padding: espace.s }}>
          <Case ok={atteste} texte="J’atteste sur l’honneur l’exactitude de ces réponses et je préviendrai mon coach de tout changement." onPress={() => setAtteste(!atteste)} />
        </View>
      </Carte>
      {erreur ? <Carte accent={couleurs.rouge}><Texte>{erreur}</Texte></Carte> : null}
      <Bouton titre={envoi ? 'Envoi…' : 'Envoyer à mon coach'} onPress={envoyer} desactive={envoi} />
      <Bouton titre="Annuler" variante="contour" onPress={() => router.back()} style={{ marginTop: espace.s }} />
    </Ecran>
  );
}
