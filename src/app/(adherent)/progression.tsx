import { View } from 'react-native';

import { Carte, Ecran, SousTitre, Texte, Vide } from '@/components/ui';
import { useChargement, verifier } from '@/lib/donnees';
import { dateCourte, LIBELLES_MESURE, LIBELLES_TEST, nombre } from '@/lib/format';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { couleurs, espace } from '@/theme';

// Mesures affichées en priorité, dans cet ordre.
const MESURES = ['poids', 'masse_grasse_pct', 'masse_musculaire', 'tour_taille', 'graisse_viscerale'];
// Pour ces mesures, une baisse est une bonne nouvelle.
const BAISSE_POSITIVE = new Set(['poids', 'masse_grasse_pct', 'masse_grasse', 'tour_taille', 'graisse_viscerale']);

/**
 * « Ma progression » (version lot 1) : premier et dernier bilan côte à côte.
 * Les courbes et la comparaison bilan par bilan arrivent au lot 2.
 */
export default function Progression() {
  const { adherentId } = useSession();
  const { donnees: d, erreur, chargement, recharger } = useChargement(async () => {
    const [bilans, mesures, tests] = await Promise.all([
      supabase.from('assessments').select('id, date, type').eq('adherent_id', adherentId!).order('date').then(verifier),
      supabase.from('measurements').select('assessment_id, type, valeur, unite').eq('adherent_id', adherentId!).then(verifier),
      supabase.from('fitness_tests').select('assessment_id, test, resultat, unite').eq('adherent_id', adherentId!).then(verifier),
    ]);
    return { bilans: bilans as any[], mesures: mesures as any[], tests: tests as any[] };
  }, [adherentId]);

  if (d && d.bilans.length === 0) {
    return <Ecran titre="Ma progression"><Vide>Pas encore de bilan.</Vide></Ecran>;
  }
  const premier = d?.bilans[0];
  const dernier = d?.bilans[d.bilans.length - 1];
  const val = (bilanId: string, type: string) => d?.mesures.find((m) => m.assessment_id === bilanId && m.type === type);

  return (
    <Ecran
      titre="Ma progression"
      sousTitre={d ? `${d.bilans.length} bilans depuis le ${dateCourte(premier.date)}` : undefined}
      chargement={chargement && !d}
      erreur={erreur}
      recharger={recharger}>
      {d ? (
        <>
          <SousTitre>Composition corporelle</SousTitre>
          {MESURES.map((type) => {
            const a = val(premier.id, type);
            const b = val(dernier.id, type);
            if (!a || !b) return null;
            const ecart = Number(b.valeur) - Number(a.valeur);
            const bien = BAISSE_POSITIVE.has(type) ? ecart < 0 : ecart > 0;
            return (
              <Carte key={type}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <View>
                    <Texte gras>{LIBELLES_MESURE[type] ?? type}</Texte>
                    <Texte doux petit>
                      {nombre(Number(a.valeur))} → {nombre(Number(b.valeur))} {b.unite}
                    </Texte>
                  </View>
                  <Texte gras style={{ fontSize: 18, color: Math.abs(ecart) < 0.05 ? couleurs.texteDoux : bien ? couleurs.vert : couleurs.orange }}>
                    {ecart > 0 ? '+' : ''}
                    {nombre(ecart)} {b.unite}
                  </Texte>
                </View>
              </Carte>
            );
          })}

          <SousTitre>Tests physiques</SousTitre>
          {[...new Set(d.tests.map((t) => t.test))].map((test) => {
            const liste = d.tests.filter((t) => t.test === test);
            const ordre = (t: any) => d.bilans.findIndex((b) => b.id === t.assessment_id);
            liste.sort((x, y) => ordre(x) - ordre(y));
            const a = liste[0];
            const b = liste[liste.length - 1];
            return (
              <Carte key={test}>
                <Texte gras>{LIBELLES_TEST[test] ?? test}</Texte>
                <Texte doux>
                  {liste.length > 1
                    ? `${nombre(Number(a.resultat))} → ${nombre(Number(b.resultat))} ${b.unite}`
                    : `${nombre(Number(a.resultat))} ${a.unite}`}
                </Texte>
              </Carte>
            );
          })}
          <Texte doux petit style={{ marginTop: espace.m }}>Courbes et comparaison bilan par bilan : lot 2.</Texte>
        </>
      ) : null}
    </Ecran>
  );
}
