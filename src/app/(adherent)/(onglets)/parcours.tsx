import { View } from 'react-native';

import { Carte, Ecran, SousTitre, Texte } from '@/components/ui';
import { useChargement, verifier } from '@/lib/donnees';
import { dateLongue } from '@/lib/format';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { couleurs, espace } from '@/theme';

/** « Mon parcours » : étape de la méthode, objectifs, prochaine échéance de bilan. */
export default function Parcours() {
  const { adherentId } = useSession();
  const { donnees: d, erreur, chargement, recharger } = useChargement(async () => {
    const [etapes, adherent, bilans] = await Promise.all([
      supabase.from('methode_etapes').select('*').order('ordre').then(verifier),
      supabase.from('adherents').select('*').eq('id', adherentId!).single().then(verifier),
      supabase.from('assessments').select('date, type').eq('adherent_id', adherentId!).order('date', { ascending: false }).limit(1).then(verifier),
    ]);
    return { etapes: etapes as any[], adherent: adherent as any, dernierBilan: (bilans as any[])[0] ?? null };
  }, [adherentId]);

  // Prochain bilan = dernier bilan + périodicité propre à l'adhérent (réglable par le coach).
  const prochainBilan = d?.dernierBilan
    ? new Date(new Date(d.dernierBilan.date).getTime() + d.adherent.periodicite_bilan_j * 86400000)
    : null;
  const ordreCourant = d?.etapes.find((e) => e.id === d.adherent.etape_id)?.ordre ?? 0;

  return (
    <Ecran titre="Mon parcours" sousTitre="La méthode Twozap" chargement={chargement && !d} erreur={erreur} recharger={recharger}>
      {d ? (
        <>
          {d.etapes.map((e) => {
            const etat = e.ordre < ordreCourant ? 'fait' : e.ordre === ordreCourant ? 'encours' : 'avenir';
            return (
              <Carte key={e.id} accent={etat === 'avenir' ? couleurs.bordure : e.couleur ?? couleurs.primaire}
                style={etat === 'encours' ? { backgroundColor: couleurs.primaireClair } : undefined}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Texte gras style={{ fontSize: 17, opacity: etat === 'avenir' ? 0.5 : 1 }}>
                    {e.ordre}. {e.nom.toUpperCase()}
                  </Texte>
                  <Texte petit doux>{etat === 'fait' ? '✓ fait' : etat === 'encours' ? 'en cours' : ''}</Texte>
                </View>
                {e.description ? <Texte doux style={{ opacity: etat === 'avenir' ? 0.6 : 1 }}>{e.description}</Texte> : null}
              </Carte>
            );
          })}

          <SousTitre>Mes objectifs</SousTitre>
          <Carte>
            <Texte gras>{d.adherent.objectif_principal}</Texte>
            {d.adherent.objectifs_secondaires.map((o: string) => (
              <Texte key={o} doux>• {o}</Texte>
            ))}
          </Carte>

          <SousTitre>Prochain bilan</SousTitre>
          <Carte accent={prochainBilan && prochainBilan < new Date() ? couleurs.orange : couleurs.primaire}>
            <Texte>
              {prochainBilan
                ? prochainBilan < new Date()
                  ? 'Votre bilan est à faire : parlez-en à votre coach.'
                  : `Vers le ${dateLongue(prochainBilan)}`
                : 'Votre bilan initial reste à faire.'}
            </Texte>
            <Texte doux petit style={{ marginTop: espace.xs }}>
              Mesure InBody et tests physiques, comparés au bilan précédent.
            </Texte>
          </Carte>
        </>
      ) : null}
    </Ecran>
  );
}
