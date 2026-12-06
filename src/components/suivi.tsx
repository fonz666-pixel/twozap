import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Courbe } from '@/components/courbe';
import { Carte, SousTitre, Texte, Vide } from '@/components/ui';
import { lireReglages, useChargement, verifier } from '@/lib/donnees';
import { dateLongue, nombre } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { comparer, serie, type Ecart } from '@/metier/bilans';
import { couleurs, espace } from '@/theme';

type Def = { type?: string; test?: string; libelle: string; unite: string };

/** Charge tout le suivi corporel d'un adhérent (bilans, mesures, tests, libellés réglables). */
export function useSuivi(adherentId: string | null | undefined) {
  return useChargement(async () => {
    const [reglages, bilans, mesures, tests] = await Promise.all([
      lireReglages(),
      supabase.from('assessments').select('id, date, type, notes, categorie').eq('adherent_id', adherentId!).order('date').then(verifier),
      supabase.from('measurements').select('assessment_id, type, valeur, unite, source').eq('adherent_id', adherentId!).then(verifier),
      supabase.from('fitness_tests').select('assessment_id, test, resultat, unite').eq('adherent_id', adherentId!).then(verifier),
    ]);
    // Courbes et comparaisons : composition corporelle seulement ; les tests (force, cardio…) vont dans la synthèse.
    const compo = (bilans as any[]).filter((b) => (b.categorie ?? 'composition') === 'composition');
    const ids = new Set(compo.map((b) => b.id));
    return {
      autresBilans: (bilans as any[]).filter((b) => !ids.has(b.id)),
      toutesMesures: mesures as any[],
      defsMesures: (reglages.mesures_bilan ?? []) as Def[],
      defsTests: (reglages.tests_bilan ?? []) as Def[],
      bilans: compo,
      mesures: (mesures as any[]).filter((m) => ids.has(m.assessment_id)),
      // Les tests sont ramenés au format des mesures pour réutiliser la comparaison et les courbes.
      tests: (tests as any[]).map((t) => ({ assessment_id: t.assessment_id, type: t.test, valeur: t.resultat, unite: t.unite })),
    };
  }, [adherentId]);
}

const fmtEcart = (e: Ecart | null, unite: string | null) =>
  e ? `${e.valeur > 0 ? '+' : ''}${nombre(e.valeur)} ${unite ?? ''}${e.pct !== null ? ` (${e.pct > 0 ? '+' : ''}${nombre(e.pct)} %)` : ''}` : '—';

function Puce({ actif, libelle, onPress }: { actif: boolean; libelle: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={{
        paddingHorizontal: espace.m,
        paddingVertical: 6,
        borderRadius: 999,
        backgroundColor: actif ? couleurs.primaire : couleurs.carte,
        borderWidth: 1,
        borderColor: couleurs.bordure,
      }}>
      <Texte petit gras style={{ color: actif ? couleurs.fond : couleurs.texte }}>{libelle}</Texte>
    </Pressable>
  );
}

/**
 * Bloc « progression » : courbe de la mesure choisie, puis comparaison
 * d'un bilan avec le précédent et avec le bilan initial (flèches pour changer de bilan).
 */
const PRINCIPALES = ['score_inbody', 'poids', 'masse_grasse_pct', 'masse_grasse', 'masse_musculaire', 'eau', 'imc',
  'graisse_viscerale', 'niveau_graisse_viscerale', 'metabolisme_base', 'tour_taille', 'fc_repos', 'vo2max', 'vma', 'gainage', 'souplesse'];

export function Suivi({ donnees: d }: { donnees: NonNullable<ReturnType<typeof useSuivi>['donnees']> }) {
  const tous = [...d.mesures, ...d.tests];
  const defs = [...d.defsMesures.map((x) => ({ cle: x.type!, ...x })), ...d.defsTests.map((x) => ({ cle: x.test!, ...x }))]
    .filter((x) => tous.some((m) => m.type === x.cle));
  const [choix, setChoix] = useState<string>(defs[0]?.cle ?? 'poids');
  // Mesures principales d'abord ; le détail (segments, contrôles du rapport InBody…) sur demande.
  const [tout, setTout] = useState(false);
  const principales = defs.filter((x) => PRINCIPALES.includes(x.cle));
  const visibles = tout || principales.length === 0 ? defs : principales;
  // null = le dernier bilan (suit les nouveaux bilans ajoutés pendant que l'écran est ouvert).
  const [indice, setIndice] = useState<number | null>(null);

  if (d.bilans.length === 0) return <Vide>Pas encore de bilan.</Vide>;

  const def = defs.find((x) => x.cle === choix);
  const points = serie(d.bilans, tous, choix);
  const n = Math.min(Math.max(indice ?? d.bilans.length - 1, 0), d.bilans.length - 1);
  const bilan = d.bilans[n];
  const lignes = comparer(d.bilans, tous, n, visibles.map((x) => x.cle));

  return (
    <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espace.s, marginBottom: espace.m }}>
        {visibles.map((x) => (
          <Puce key={x.cle} actif={x.cle === choix} libelle={x.libelle} onPress={() => setChoix(x.cle)} />
        ))}
        {defs.length > principales.length && principales.length ? (
          <Puce actif={false} libelle={tout ? 'Moins de mesures' : `+ ${defs.length - principales.length} mesures détaillées`} onPress={() => setTout(!tout)} />
        ) : null}
      </View>
      <Carte>
        <Texte gras>{def?.libelle}</Texte>
        {points.length >= 2 ? (
          <Courbe points={points} unite={def?.unite} />
        ) : (
          <Texte doux>Il faut au moins deux bilans avec cette mesure pour tracer une courbe.</Texte>
        )}
      </Carte>

      <SousTitre>Comparaison des bilans</SousTitre>
      <Carte>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: espace.s }}>
          <Pressable disabled={n === 0} onPress={() => setIndice(n - 1)} style={{ padding: espace.s, opacity: n === 0 ? 0.3 : 1 }}>
            <Texte gras style={{ fontSize: 20 }}>‹</Texte>
          </Pressable>
          <View style={{ alignItems: 'center', flex: 1 }}>
            <Texte gras>{dateLongue(bilan.date)}</Texte>
            <Texte doux petit>Bilan {n + 1} sur {d.bilans.length} · {bilan.type}</Texte>
          </View>
          <Pressable disabled={n === d.bilans.length - 1} onPress={() => setIndice(n + 1)}
            style={{ padding: espace.s, opacity: n === d.bilans.length - 1 ? 0.3 : 1 }}>
            <Texte gras style={{ fontSize: 20 }}>›</Texte>
          </Pressable>
        </View>
        {lignes.map((l) => {
          const lib = defs.find((x) => x.cle === l.type)?.libelle ?? l.type;
          return (
            <View key={l.type} style={{ paddingVertical: espace.s, borderTopWidth: 1, borderTopColor: couleurs.bordure }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Texte gras>{lib}</Texte>
                <Texte gras>{nombre(l.actuel)} {l.unite}</Texte>
              </View>
              {n > 0 ? (
                <>
                  <Texte doux petit>vs précédent : {fmtEcart(l.vsPrecedent, l.unite)}</Texte>
                  <Texte petit style={{ color: l.favorable === null ? couleurs.texteDoux : l.favorable ? couleurs.vert : couleurs.orange }}>
                    vs initial : {fmtEcart(l.vsInitial, l.unite)}
                  </Texte>
                </>
              ) : null}
            </View>
          );
        })}
        {n === 0 ? <Texte doux petit>Bilan de référence : les bilans suivants s'y comparent.</Texte> : null}
      </Carte>
    </>
  );
}
