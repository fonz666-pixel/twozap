import { MontreEtRecords } from '@/components/montre-records';
import { Ecran } from '@/components/ui';
import { Suivi, useSuivi } from '@/components/suivi';
import { dateCourte } from '@/lib/format';
import { useSession } from '@/lib/session';

/** « Ma progression » : courbes et comparaison bilan par bilan. */
export default function Progression() {
  const { adherentId } = useSession();
  const { donnees: d, erreur, chargement, recharger } = useSuivi(adherentId);

  return (
    <Ecran
      titre="Ma progression"
      sousTitre={d && d.bilans.length ? `${d.bilans.length} bilans depuis le ${dateCourte(d.bilans[0].date)}` : undefined}
      chargement={chargement && !d}
      erreur={erreur}
      recharger={recharger}>
      {d ? <Suivi donnees={d} /> : null}
      {adherentId ? <MontreEtRecords adherentId={adherentId} /> : null}
    </Ecran>
  );
}
