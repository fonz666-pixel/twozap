import { useState } from 'react';

import { Avantages, type Avantage } from '@/components/avantages';
import { Carte, Choix, Texte } from '@/components/ui';
import { useChargement, verifier } from '@/lib/donnees';
import { supabase } from '@/lib/supabase';

/**
 * Statut de membre d'un adhérent (fondateur, premium, membre…), modifiable par les coachs,
 * avec les avantages du statut et ce qui en a déjà été utilisé sur la période.
 * Les statuts et leurs avantages sont en base (tables statuts_membre et avantages).
 */
export function StatutMembre({ adherentId, statut }: { adherentId: string; statut: string }) {
  const [valeur, setValeur] = useState(statut);
  const [erreur, setErreur] = useState<string | null>(null);
  const { donnees: d, recharger } = useChargement(async () => {
    const [statuts, avantages] = await Promise.all([
      supabase.from('statuts_membre').select('code, libelle, couleur, description').order('ordre').then(verifier),
      supabase.rpc('mes_avantages', { p_adherent: adherentId }).then(verifier),
    ]);
    return { statuts: statuts as any[], avantages: (avantages ?? []) as Avantage[] };
  }, [adherentId]);

  async function changer(code: string) {
    const avant = valeur;
    setValeur(code);
    const { error } = await supabase.from('adherents').update({ statut_membre: code }).eq('id', adherentId);
    if (error) { setValeur(avant); setErreur(error.message); return; }
    setErreur(null);
    recharger();
  }

  if (!d) return null;
  const actuel = d.statuts.find((s) => s.code === valeur);
  return (
    <>
      <Carte accent={actuel?.couleur ?? undefined}>
        <Choix libelle="Statut de membre" valeur={valeur} onChange={changer}
          options={d.statuts.map((s) => [s.code, s.libelle] as [string, string])} />
        {actuel?.description ? <Texte doux petit>{actuel.description}</Texte> : null}
        {erreur ? <Texte petit>{erreur}</Texte> : null}
      </Carte>
      <Avantages coach liste={d.avantages} statut={actuel ? { libelle: actuel.libelle, couleur: actuel.couleur } : undefined} />
    </>
  );
}
