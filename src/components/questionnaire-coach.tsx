import { useState } from 'react';
import { View } from 'react-native';

import { Bouton, Carte, Pastille, SousTitre, Texte } from '@/components/ui';
import { dateCourte } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { couleurs, espace } from '@/theme';

type Questionnaire = { id: string; rempli_le: string; reponses: Record<string, boolean>; precisions: string | null; consentement_signe: boolean; valide_le: string | null };

/**
 * Questionnaire de contre-indications (EMS, cryothérapie) vu par le coach :
 * réponses de l'adhérent, puis validation (l'adhérent reçoit un e-mail et peut réserver).
 */
export function QuestionnaireCoach({ q, onFait }: { q: Questionnaire | null; onFait: () => void }) {
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  if (!q) {
    return (
      <>
        <SousTitre>Questionnaire de santé</SousTitre>
        <Carte accent={couleurs.orange}><Texte>Pas encore rempli. L'adhérent le remplit dans l'appli (onglet Séances) avant sa première séance EMS ou cryothérapie.</Texte></Carte>
      </>
    );
  }
  const cochees = Object.entries(q.reponses ?? {}).filter(([, v]) => v).map(([k]) => k);

  async function valider() {
    setEnvoi(true);
    const { error } = await supabase.rpc('valider_questionnaire', { p_questionnaire: q!.id });
    setEnvoi(false);
    if (error) return setErreur(error.message);
    onFait();
  }

  return (
    <>
      <SousTitre>Questionnaire de santé</SousTitre>
      <Carte accent={q.valide_le ? couleurs.vert : cochees.length ? couleurs.rouge : couleurs.orange}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: espace.s }}>
          <Texte doux petit>Rempli le {dateCourte(q.rempli_le)}</Texte>
          {q.valide_le ? <Pastille texte={`Validé le ${dateCourte(q.valide_le)}`} couleur={couleurs.vert} /> : <Pastille texte="À valider" couleur={couleurs.orange} />}
        </View>
        {cochees.length ? (
          <>
            <Texte gras style={{ color: couleurs.rouge }}>Contre-indications signalées :</Texte>
            {cochees.map((c) => <Texte key={c}>• {c}</Texte>)}
          </>
        ) : <Texte>Aucune contre-indication signalée.</Texte>}
        {q.precisions ? <Texte doux style={{ marginTop: espace.s }}>« {q.precisions} »</Texte> : null}
        <Texte doux petit style={{ marginTop: espace.s }}>{q.consentement_signe ? 'Attestation sur l’honneur acceptée.' : 'Attestation non acceptée.'}</Texte>
        {erreur ? <Texte style={{ color: couleurs.rouge }}>{erreur}</Texte> : null}
        {!q.valide_le ? (
          <Bouton titre={cochees.length ? 'Valider malgré tout (avis médical reçu)' : 'Valider le questionnaire'} onPress={valider} desactive={envoi} style={{ marginTop: espace.m }} />
        ) : null}
      </Carte>
    </>
  );
}
