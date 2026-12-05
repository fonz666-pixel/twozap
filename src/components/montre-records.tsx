import { Footprints, HeartPulse, Moon, Trophy } from 'lucide-react-native';
import { Text, View } from 'react-native';

import { Courbe } from '@/components/courbe';
import { Carte, SousTitre, Texte } from '@/components/ui';
import { useChargement, verifier } from '@/lib/donnees';
import { dateCourte } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { couleurs, espace, polices } from '@/theme';

const MONTRE = [
  { type: 'pas', titre: 'Pas par jour', unite: 'pas', couleur: couleurs.bleu, Icone: Footprints, format: (v: number) => Math.round(v).toLocaleString('fr-FR') },
  { type: 'sommeil_h', titre: 'Sommeil', unite: 'h', couleur: '#B48CFF', Icone: Moon, format: (v: number) => `${v.toFixed(1).replace('.', ',')} h` },
  { type: 'fc_repos', titre: 'FC au repos', unite: 'bpm', couleur: couleurs.rouge, Icone: HeartPulse, format: (v: number) => `${Math.round(v)} bpm` },
];

/**
 * Données de la montre sur 30 jours (moyennes et courbes), records personnels et historique des séances.
 * Sert à l'adhérent (Ma progression) et au coach (fiche adhérent).
 */
export function MontreEtRecords({ adherentId }: { adherentId: string }) {
  const { donnees: d } = useChargement(async () => {
    const [montre, series, seances] = await Promise.all([
      supabase.from('device_data').select('type, date, valeur').eq('adherent_id', adherentId)
        .gte('date', new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10)).order('date').then(verifier),
      supabase.from('series_realisees').select('charge_kg, repetitions, cree_le, exercice:exercices(nom), entrainement:entrainements!inner(statut, debut)')
        .eq('adherent_id', adherentId).eq('entrainement.statut', 'termine').not('charge_kg', 'is', null).then(verifier),
      supabase.from('entrainements').select('id, debut, ressenti, statut, seance_type:seances_types(nom)').eq('adherent_id', adherentId)
        .eq('statut', 'termine').order('debut', { ascending: false }).limit(8).then(verifier),
    ]);
    // Record = meilleure charge par exercice (et la date où elle a été soulevée).
    const records = new Map<string, { charge: number; date: string }>();
    for (const s of series as any[]) {
      const r = records.get(s.exercice.nom);
      if (!r || Number(s.charge_kg) > r.charge) records.set(s.exercice.nom, { charge: Number(s.charge_kg), date: s.entrainement.debut });
    }
    return { montre: montre as any[], records: [...records.entries()], seances: seances as any[] };
  }, [adherentId]);
  if (!d) return null;

  return (
    <>
      {d.montre.length ? (
        <>
          <SousTitre>Ma montre · 30 jours</SousTitre>
          {MONTRE.map((m) => {
            const pts = d.montre.filter((x) => x.type === m.type).map((x) => ({ date: x.date, valeur: Number(x.valeur) }));
            if (!pts.length) return null;
            const moyenne = pts.reduce((a, p) => a + p.valeur, 0) / pts.length;
            return (
              <Carte key={m.type}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: espace.s, marginBottom: espace.s }}>
                  <m.Icone size={18} color={m.couleur} />
                  <Texte gras style={{ flex: 1 }}>{m.titre}</Texte>
                  <Text style={{ fontFamily: polices.chiffre, fontSize: 22, color: couleurs.titre }}>{m.format(moyenne)}</Text>
                  <Texte doux petit>moy.</Texte>
                </View>
                <Courbe points={pts} couleur={m.couleur} hauteur={110} />
              </Carte>
            );
          })}
          <Texte doux petit style={{ marginBottom: espace.m }}>Données lues dans Apple Santé ou Health Connect. Indicatif, ce n'est pas un avis médical.</Texte>
        </>
      ) : null}

      {d.records.length ? (
        <>
          <SousTitre>Mes records</SousTitre>
          <Carte>
            {d.records.map(([nom, r]) => (
              <View key={nom} style={{ flexDirection: 'row', alignItems: 'center', gap: espace.m, paddingVertical: 6 }}>
                <Trophy size={18} color={couleurs.jaune} />
                <Texte style={{ flex: 1 }}>{nom}</Texte>
                <Text style={{ fontFamily: polices.chiffre, fontSize: 22, color: couleurs.titre }}>{String(r.charge).replace('.', ',')} kg</Text>
                <Texte doux petit>{dateCourte(r.date)}</Texte>
              </View>
            ))}
          </Carte>
        </>
      ) : null}

      {d.seances.length ? (
        <>
          <SousTitre>Mes dernières séances</SousTitre>
          <Carte>
            {d.seances.map((s) => (
              <View key={s.id} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 }}>
                <Texte>{s.seance_type?.nom ?? 'Séance'}</Texte>
                <Texte doux>{dateCourte(s.debut)}{s.ressenti ? ` · ${s.ressenti}/5` : ''}</Texte>
              </View>
            ))}
          </Carte>
        </>
      ) : null}
    </>
  );
}
