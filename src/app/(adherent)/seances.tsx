import { Carte, Chiffre, Ecran, Ligne, SousTitre, Texte, Vide } from '@/components/ui';
import { useChargement, verifier } from '@/lib/donnees';
import { dateCourte, dateLongue, heure } from '@/lib/format';
import { chargerResumeAdherent } from '@/lib/requetes';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { couleurs, espace } from '@/theme';

/** « Mes séances » (lot 1) : solde, réservations, historique. La réservation arrive au lot 3. */
export default function Seances() {
  const { adherentId } = useSession();
  const { donnees: d, erreur, chargement, recharger } = useChargement(async () => {
    const [resume, historique] = await Promise.all([
      chargerResumeAdherent(adherentId!),
      supabase
        .from('sessions')
        .select('id, date, duree_min, intensite, ressenti, activity:activities(nom)')
        .eq('adherent_id', adherentId!)
        .order('date', { ascending: false })
        .limit(15)
        .then(verifier),
    ]);
    return { ...resume, historique: historique as any[] };
  }, [adherentId]);

  return (
    <Ecran titre="Mes séances" chargement={chargement && !d} erreur={erreur} recharger={recharger}>
      {d ? (
        <>
          <Carte accent={d.carnetBientotVide ? couleurs.rouge : couleurs.primaire}>
            <Chiffre valeur={d.solde} legende="séances restantes sur mes carnets" couleur={d.carnetBientotVide ? couleurs.rouge : undefined} />
            {d.achats.filter((a) => a.seances_restantes > 0).map((a, i) => (
              <Ligne key={i} libelle={a.package?.nom ?? 'Carnet'} valeur={`${a.seances_restantes} / ${a.seances_total}`} />
            ))}
          </Carte>

          <SousTitre>Mes réservations</SousTitre>
          {d.reservations.length === 0 ? (
            <Vide>Aucune réservation.</Vide>
          ) : (
            d.reservations.map((r) => (
              <Carte key={r.id}>
                <Texte gras>{r.slot.activity?.nom}</Texte>
                <Texte doux>{dateLongue(r.slot.debut)} à {heure(r.slot.debut)}</Texte>
              </Carte>
            ))
          )}
          <Texte doux petit style={{ marginBottom: espace.m }}>Réservation sur les créneaux des coachs : lot 3.</Texte>

          <SousTitre>Historique</SousTitre>
          {d.historique.map((s) => (
            <Carte key={s.id} style={{ paddingVertical: espace.m }}>
              <Ligne libelle={`${dateCourte(s.date)} · ${s.activity?.nom ?? ''}`} valeur={`${s.duree_min} min`} />
              {s.ressenti ? <Texte doux petit>« {s.ressenti} » · intensité {s.intensite}/10</Texte> : null}
            </Carte>
          ))}
        </>
      ) : null}
    </Ecran>
  );
}
