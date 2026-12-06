import { Avancement, Etapes, lireParcours, Progres } from '@/components/parcours';
import { Carte, Ecran, SousTitre, Texte } from '@/components/ui';
import { useChargement, verifier } from '@/lib/donnees';
import { dateLongue } from '@/lib/format';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { couleurs, espace } from '@/theme';

/**
 * « Mon parcours » : la méthode Zapata en 4 étapes (Écoute, Analyse, Adaptation, Évolution).
 * Chaque étape se coche toute seule d'après ce qui est fait dans l'appli ; l'étape suivante s'ouvre quand tout est fait.
 */
export default function ParcoursEcran() {
  const { adherentId } = useSession();
  const { donnees: d, erreur, chargement, recharger } = useChargement(async () => {
    const [p, adherent, bilans] = await Promise.all([
      lireParcours(adherentId!),
      supabase.from('adherents').select('objectif_principal, objectifs_secondaires, periodicite_bilan_j').eq('id', adherentId!).single().then(verifier),
      supabase.from('assessments').select('date').eq('adherent_id', adherentId!).order('date', { ascending: false }).limit(1).then(verifier),
    ]);
    return { p, adherent: adherent as any, dernierBilan: (bilans as any[])[0] ?? null };
  }, [adherentId]);

  const prochainBilan = d?.dernierBilan
    ? new Date(new Date(d.dernierBilan.date).getTime() + (d.adherent.periodicite_bilan_j ?? 90) * 86400000)
    : null;

  return (
    <Ecran titre="Mon parcours" sousTitre="La méthode Zapata, étape par étape" chargement={chargement && !d} erreur={erreur} recharger={recharger}>
      {d ? (
        <>
          <Carte style={{ marginBottom: espace.m }}>
            <Avancement p={d.p} />
          </Carte>

          {d.p.prochaine_action ? (
            <Carte accent={couleurs.primaire} style={{ marginBottom: espace.m }}>
              <Texte petit doux>VOTRE PROCHAINE ACTION</Texte>
              <Texte gras style={{ fontSize: 17, marginTop: 2 }}>{d.p.prochaine_action.action}</Texte>
              {d.p.prochaine_action.detail ? <Texte doux petit>{d.p.prochaine_action.detail}</Texte> : null}
            </Carte>
          ) : (
            <Carte accent={couleurs.vert} style={{ marginBottom: espace.m }}>
              <Texte gras>Bravo, tout est à jour !</Texte>
              <Texte doux petit>Continuez sur ce rythme jusqu'au prochain bilan.</Texte>
            </Carte>
          )}

          <Etapes p={d.p} pour="adherent" />
          <Texte doux petit style={{ marginBottom: espace.m }}>
            Les points se cochent tout seuls d'après vos séances, vos bilans et le travail de vos coachs.
          </Texte>

          <Progres p={d.p} />

          <SousTitre>Mes objectifs</SousTitre>
          <Carte>
            <Texte gras>{d.adherent.objectif_principal || 'À fixer avec votre coach'}</Texte>
            {(d.adherent.objectifs_secondaires ?? []).map((o: string) => <Texte key={o} doux>• {o}</Texte>)}
          </Carte>

          <SousTitre>Prochain bilan</SousTitre>
          <Carte accent={prochainBilan && prochainBilan < new Date() ? couleurs.orange : couleurs.primaire}>
            <Texte>
              {prochainBilan
                ? prochainBilan < new Date() ? 'Votre bilan est à faire : parlez-en à votre coach.' : `Vers le ${dateLongue(prochainBilan)}`
                : 'Votre bilan initial reste à faire.'}
            </Texte>
            <Texte doux petit style={{ marginTop: espace.xs }}>Mesure InBody et tests physiques, comparés au bilan précédent.</Texte>
          </Carte>
        </>
      ) : null}
    </Ecran>
  );
}
