import { useState } from 'react';
import { Pressable } from 'react-native';

import { MontreEtRecords } from '@/components/montre-records';
import { CarteStrava } from '@/components/strava';
import { Suivi, useSuivi } from '@/components/suivi';
import { SyntheseBilans } from '@/components/synthese-bilans';
import { TableauSuivi } from '@/components/tableau-suivi';
import { Ecran, SousTitre, Texte, Vide } from '@/components/ui';
import { dateCourte } from '@/lib/format';
import { useSession } from '@/lib/session';
import { couleurs, espace } from '@/theme';

/**
 * « Ma progression » : d'abord le tableau de suivi (tuiles, tendances, courbe), puis une synthèse courte
 * et l'avis du coach ; le détail bilan par bilan s'ouvre sur demande.
 */
export default function Progression() {
  const { adherentId, profil } = useSession();
  const { donnees: d, erreur, chargement, recharger } = useSuivi(adherentId);
  const [detail, setDetail] = useState(false);
  const total = d ? d.bilans.length + d.autresBilans.length : 0;

  return (
    <Ecran
      titre="Ma progression"
      sousTitre={d && d.bilans.length ? `${total} bilan${total > 1 ? 's' : ''} depuis le ${dateCourte(d.bilans[0].date)}` : undefined}
      chargement={chargement && !d}
      erreur={erreur}
      recharger={recharger}>
      {d && total === 0 ? <Vide>Pas encore de bilan : votre coach le fera avec vous.</Vide> : null}
      {d ? <TableauSuivi donnees={d} /> : null}
      {d && adherentId && total ? (
        <SyntheseBilans adherentId={adherentId} prenom={profil?.prenom ?? ''} sexe={profil?.sexe} court
          bilans={[...d.bilans, ...d.autresBilans]} mesures={d.toutesMesures} />
      ) : null}
      {d && d.bilans.length ? (
        <>
          <Pressable onPress={() => setDetail(!detail)} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: espace.m }}>
            <SousTitre>Détail bilan par bilan</SousTitre>
            <Texte petit style={{ color: couleurs.primaire }}>{detail ? 'Masquer' : 'Voir'}</Texte>
          </Pressable>
          {detail ? <Suivi donnees={d} /> : null}
        </>
      ) : null}
      {adherentId ? <CarteStrava adherentId={adherentId} pour="adherent" /> : null}
      {adherentId ? <MontreEtRecords adherentId={adherentId} /> : null}
    </Ecran>
  );
}
