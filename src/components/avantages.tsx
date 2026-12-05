import { View } from 'react-native';

import { Carte, Texte } from '@/components/ui';
import { couleurs, espace } from '@/theme';

export type Avantage = { id: string; libelle: string; type: 'seance_offerte' | 'invite'; quantite: number; periode: string; utilises: number };

const PERIODE: Record<string, string> = { mois: 'ce mois-ci', trimestre: 'ce trimestre', an: 'cette année' };

/** Jauges « mes avantages » : une pastille par avantage, pleine quand il est disponible. */
export function Avantages({ liste, statut, coach }: { liste: Avantage[]; statut?: { libelle: string; couleur?: string | null }; coach?: boolean }) {
  if (!liste.length) return null;
  return (
    <Carte accent={statut?.couleur ?? couleurs.jaune}>
      <Texte gras>{statut ? `${statut.libelle} · ${coach ? 'avantages' : 'mes avantages'}` : 'Mes avantages'}</Texte>
      {liste.map((a) => {
        const reste = Math.max(a.quantite - a.utilises, 0);
        return (
          <View key={a.id} style={{ marginTop: espace.s }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Texte>{a.libelle}</Texte>
              <Texte doux petit>{reste} sur {a.quantite} {PERIODE[a.periode] ?? ''}</Texte>
            </View>
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 4 }}>
              {Array.from({ length: a.quantite }).map((_, i) => (
                <View key={i} style={{
                  flex: 1, height: 10, borderRadius: 5,
                  backgroundColor: i < reste ? couleurs.primaire : couleurs.betonClair,
                }} />
              ))}
            </View>
          </View>
        );
      })}
    </Carte>
  );
}
