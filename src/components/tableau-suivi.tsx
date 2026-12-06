import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { Courbe, type Point } from '@/components/courbe';
import type { useSuivi } from '@/components/suivi';
import { Carte, Texte } from '@/components/ui';
import { BAISSE_POSITIVE, serie } from '@/metier/bilans';
import { arrondi, couleurs, espace, polices } from '@/theme';

type Donnees = NonNullable<ReturnType<typeof useSuivi>['donnees']>;
type Tuile = { cle: string; libelle: string; unite: string; points: Point[] };

const CORPS: [string, string, string][] = [
  ['poids', 'Poids', 'kg'], ['masse_grasse_pct', 'Masse grasse', '%'], ['masse_musculaire', 'Muscle', 'kg'], ['score_inbody', 'Score InBody', '/100'],
  ['niveau_graisse_viscerale', 'Graisse viscérale', 'niveau'], ['rapport_taille_hanches', 'Taille / hanches', ''],
];
const TESTS: [string, string, string][] = [
  ['vo2_pic', 'Cardio · VO2', 'mL/kg/min'], ['puissance_max', 'Puissance max', 'W'], ['prehension_droite', 'Force · préhension', 'kg'],
  ['squat_jump_hauteur', 'Détente · squat jump', 'cm'], ['depense_repos', 'Dépense au repos', 'kcal/j'],
];
const v = (x: number) => (Math.abs(x) >= 100 ? String(Math.round(x)) : String(Math.round(x * 10) / 10)).replace('.', ',');
const auPlusDeuxDecimales = (x: number, cle: string) => (cle === 'rapport_taille_hanches' ? x.toFixed(2).replace('.', ',') : v(x));

const depuis = (d: string) => {
  const x = new Date(d);
  return x.toLocaleDateString('fr-FR', x.getFullYear() === new Date().getFullYear() ? { month: 'long' } : { month: 'short', year: 'numeric' }).replace('.', '');
};

function Mini({ points, couleur }: { points: Point[]; couleur: string }) {
  if (points.length < 2) return <View style={{ height: 30 }} />;
  const vals = points.map((p) => p.valeur);
  let min = Math.min(...vals), max = Math.max(...vals);
  if (min === max) { min -= 1; max += 1; }
  const xy = points.map((p, i) => [4 + (i / (points.length - 1)) * 92, 26 - ((p.valeur - min) / (max - min)) * 22]);
  const d = xy.map(([a, b], i) => `${i ? 'L' : 'M'}${a.toFixed(1)},${b.toFixed(1)}`).join(' ');
  const [lx, ly] = xy[xy.length - 1];
  return (
    <Svg width="100%" height={30} viewBox="0 0 100 30" preserveAspectRatio="none">
      <Path d={d} stroke={couleur} strokeWidth={2} fill="none" strokeLinejoin="round" />
      <Circle cx={lx} cy={ly} r={2.8} fill={couleur} />
    </Svg>
  );
}

function TuileVue({ t, actif, onPress }: { t: Tuile; actif: boolean; onPress: () => void }) {
  const dernier = t.points[t.points.length - 1];
  const premier = t.points[0];
  const ecart = t.points.length > 1 ? dernier.valeur - premier.valeur : null;
  const bon = ecart === null || Math.abs(ecart) < 1e-9 ? null : BAISSE_POSITIVE.has(t.cle) ? ecart < 0 : ecart > 0;
  const couleur = bon === null ? couleurs.texteDoux : bon ? couleurs.vert : couleurs.orange;
  return (
    <Pressable onPress={onPress} style={{ width: '48.5%', backgroundColor: couleurs.carte, borderRadius: arrondi.m, padding: espace.m, marginBottom: espace.s,
      borderWidth: 1.5, borderColor: actif ? couleurs.primaire : couleurs.bordure }}>
      <Text numberOfLines={1} style={{ fontFamily: polices.moyen, fontSize: 12, color: couleurs.texteDoux }}>{t.libelle}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4, marginTop: 2 }}>
        <Text style={{ fontFamily: polices.chiffre, fontSize: 28, color: couleurs.texte }}>{auPlusDeuxDecimales(dernier.valeur, t.cle)}</Text>
        <Text style={{ fontFamily: polices.texte, fontSize: 11, color: couleurs.texteDoux }}>{t.unite}</Text>
      </View>
      <Text style={{ fontFamily: polices.gras, fontSize: 12, color: couleur }}>
        {ecart === null ? `en ${depuis(dernier.date)}` : `${ecart > 0 ? '▲ +' : ecart < 0 ? '▼ ' : '= '}${auPlusDeuxDecimales(ecart, t.cle)} depuis ${depuis(premier.date)}`}
      </Text>
      <Mini points={t.points} couleur={bon === false ? couleurs.orange : couleurs.primaire} />
    </Pressable>
  );
}

/** Tableau de suivi : une tuile par indicateur (valeur, tendance, mini-courbe) ; toucher une tuile ouvre sa courbe. */
export function TableauSuivi({ donnees: d }: { donnees: Donnees }) {
  const tous = [...d.bilans, ...d.autresBilans].sort((a, b) => a.date.localeCompare(b.date));
  const construire = (defs: [string, string, string][], bilans: any[]) => defs
    .map(([cle, libelle, unite]) => ({ cle, libelle, unite, points: serie(bilans, d.toutesMesures, cle) as Point[] }))
    .filter((t) => t.points.length > 0);
  const corps = construire(CORPS, d.bilans).slice(0, 4);
  const tests = construire(TESTS, tous);
  const [choix, setChoix] = useState<string | null>(null);
  const choisie = [...corps, ...tests].find((t) => t.cle === (choix ?? corps[0]?.cle ?? tests[0]?.cle));
  if (!corps.length && !tests.length) return null;

  return (
    <>
      {corps.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
          {corps.map((t) => <TuileVue key={t.cle} t={t} actif={choisie?.cle === t.cle} onPress={() => setChoix(t.cle)} />)}
        </View>
      ) : null}
      {choisie ? (
        <Carte>
          <Texte gras>{choisie.libelle}</Texte>
          {choisie.points.length >= 2
            ? <Courbe points={choisie.points} unite={choisie.unite} hauteur={170} />
            : <Texte doux petit>Une seule mesure pour l'instant : la courbe apparaîtra au prochain bilan.</Texte>}
        </Carte>
      ) : null}
      {tests.length ? (
        <>
          <Texte petit gras style={{ color: couleurs.texteDoux, textTransform: 'uppercase', letterSpacing: 1, marginBottom: espace.s }}>Tests de forme</Texte>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
            {tests.map((t) => <TuileVue key={t.cle} t={t} actif={choisie?.cle === t.cle} onPress={() => setChoix(t.cle)} />)}
          </View>
        </>
      ) : null}
    </>
  );
}
