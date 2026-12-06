import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Objectifs } from '@/components/objectifs';
import { Carte, SousTitre, Texte } from '@/components/ui';
import { useChargement, verifier } from '@/lib/donnees';
import { dateLongue } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { couleurs, espace, polices } from '@/theme';

export type Point = { libelle: string; fait: boolean; date?: string | null; detail?: string | null; action: string; action_coach: string };
export type Etape = { ordre: number; nom: string; description: string | null; couleur: string | null; points: Point[]; complete: boolean };
export type Parcours = {
  etape_courante: number; etapes: Etape[]; prochaine_action: Point | null; avancement: number; total: number;
  evolution: { type: string; avant: number; apres: number; unite: string | null }[];
};

const nb = (x: number) => String(x).replace('.', ',');

const MESURES: Record<string, { nom: string; baisse: boolean }> = {
  poids: { nom: 'Poids', baisse: true },
  masse_grasse_pct: { nom: 'Masse grasse', baisse: true },
  masse_musculaire: { nom: 'Masse musculaire', baisse: false },
  tour_taille: { nom: 'Tour de taille', baisse: true },
};

/** Lit le parcours calculé par la base (points cochés d'après les données, étape avancée toute seule). */
export const lireParcours = async (adherentId: string) =>
  (await supabase.rpc('parcours', { p_adherent: adherentId }).then(verifier)) as Parcours;

/** Avancement global : étape courante, barre en 4 segments, nombre de points validés. */
export function Avancement({ p }: { p: Parcours }) {
  const pct = Math.round((100 * p.avancement) / Math.max(1, p.total));
  return (
    <>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <Texte gras>Étape {p.etape_courante} sur 4 : {p.etapes[p.etape_courante - 1]?.nom}</Texte>
        <Texte style={{ fontFamily: polices.chiffre, fontSize: 22, color: couleurs.primaire }}>{pct} %</Texte>
      </View>
      <View style={{ flexDirection: 'row', gap: 4, marginTop: espace.s }}>
        {p.etapes.map((e) => (
          <View key={e.ordre} style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: couleurs.piste, overflow: 'hidden' }}>
            <View style={{ width: `${(100 * e.points.filter((x) => x.fait).length) / e.points.length}%`, height: 8, backgroundColor: e.couleur ?? couleurs.primaire }} />
          </View>
        ))}
      </View>
      <Texte doux petit style={{ marginTop: espace.xs }}>{p.avancement} points validés sur {p.total}</Texte>
    </>
  );
}

/** Les 4 étapes, avec leur liste de points (l'étape en cours est ouverte). */
export function Etapes({ p, pour }: { p: Parcours; pour: 'adherent' | 'coach' }) {
  const [ouverte, setOuverte] = useState<number | null>(null);
  return (
    <>
      {p.etapes.map((e) => {
        const etat = e.ordre < p.etape_courante ? 'fait' : e.ordre === p.etape_courante ? 'encours' : 'avenir';
        const voir = ouverte === null ? etat === 'encours' : ouverte === e.ordre;
        const couleur = e.couleur ?? couleurs.primaire;
        return (
          <Carte key={e.ordre} accent={etat === 'avenir' ? couleurs.bordure : couleur} style={{ marginBottom: espace.s }}>
            <Pressable onPress={() => setOuverte(voir ? -1 : e.ordre)}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Texte gras style={{ fontSize: 17, opacity: etat === 'avenir' ? 0.55 : 1 }}>{e.ordre}. {e.nom.toUpperCase()}</Texte>
                <Texte petit style={{ color: e.complete ? couleurs.vert : etat === 'encours' ? couleur : couleurs.texteDoux }}>
                  {e.complete ? '✓ validée' : etat === 'encours' ? 'en cours' : etat === 'fait' ? 'à compléter' : 'à venir'}  {voir ? '▴' : '▾'}
                </Texte>
              </View>
              {e.description ? <Texte doux petit style={{ opacity: etat === 'avenir' ? 0.6 : 1 }}>{e.description}</Texte> : null}
            </Pressable>
            {voir ? (
              <View style={{ marginTop: espace.s }}>
                {e.points.map((x) => (
                  <View key={x.libelle} style={{ flexDirection: 'row', gap: espace.s, paddingVertical: 4 }}>
                    <Texte style={{ width: 20, color: x.fait ? couleurs.vert : couleurs.texteDoux }}>{x.fait ? '✓' : '○'}</Texte>
                    <View style={{ flex: 1 }}>
                      <Texte style={{ opacity: x.fait ? 1 : 0.8 }}>{x.libelle}</Texte>
                      {x.fait && x.date ? <Texte doux petit>le {dateLongue(x.date)}</Texte> : null}
                      {x.detail && x.libelle !== 'Objectifs choisis' ? <Texte doux petit>{x.detail}</Texte> : null}
                      {!x.fait && etat !== 'avenir' ? (
                        <Texte petit style={{ color: couleurs.primaire }}>→ {pour === 'coach' ? x.action_coach : x.action}</Texte>
                      ) : null}
                    </View>
                  </View>
                ))}
              </View>
            ) : null}
          </Carte>
        );
      })}
    </>
  );
}

/** Progrès chiffrés entre le premier et le dernier bilan mesuré. */
export function Progres({ p }: { p: Parcours }) {
  const lignes = p.evolution.filter((m) => MESURES[m.type]);
  if (!lignes.length) return null;
  return (
    <>
      <SousTitre>Progrès depuis le premier bilan</SousTitre>
      <Carte>
        {lignes.map((m) => {
          const ecart = Math.round((m.apres - m.avant) * 10) / 10;
          const bien = ecart === 0 ? null : MESURES[m.type].baisse ? ecart < 0 : ecart > 0;
          const unite = m.unite ?? (m.type === 'masse_grasse_pct' ? '%' : '');
          return (
            <View key={m.type} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 }}>
              <Texte>{MESURES[m.type].nom}</Texte>
              <Texte>
                <Texte doux>{nb(m.avant)} → </Texte>
                <Texte gras>{nb(m.apres)} {unite}</Texte>
                <Texte style={{ color: bien == null ? couleurs.texteDoux : bien ? couleurs.vert : couleurs.orange }}>
                  {'  '}{ecart > 0 ? '+' : ''}{nb(ecart)}
                </Texte>
              </Texte>
            </View>
          );
        })}
      </Carte>
    </>
  );
}

/** Fiche adhérent (coach) : où en est la personne dans la méthode, et ce que le coach doit faire pour la faire avancer. */
export function CarteParcoursCoach({ adherentId }: { adherentId: string }) {
  const { donnees: p, recharger } = useChargement(() => lireParcours(adherentId), [adherentId]);
  if (!p) return null;
  return (
    <>
      <SousTitre>Parcours (méthode Zapata)</SousTitre>
      <Carte style={{ marginBottom: espace.s }}>
        <Avancement p={p} />
        {p.prochaine_action ? (
          <Texte style={{ marginTop: espace.s, color: couleurs.primaire }}>À faire : {p.prochaine_action.action_coach}</Texte>
        ) : <Texte style={{ marginTop: espace.s, color: couleurs.vert }}>Tout est à jour.</Texte>}
      </Carte>
      <Etapes p={p} pour="coach" />
      <Objectifs adherentId={adherentId} pour="coach" onChange={recharger} />
      <Progres p={p} />
    </>
  );
}
