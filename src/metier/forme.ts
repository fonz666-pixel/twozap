import { couleurs } from '@/theme';

/**
 * Score de forme du jour (sur 100), calculé en base à chaque questionnaire
 * (fonction interne.calcule_score_forme, poids dans le réglage score_forme_poids).
 * Ici : seulement la couleur affichée, selon les seuils réglables par les coachs.
 * C'est un outil d'aide au coach, jamais un avis médical.
 */
export type SeuilsForme = { vert: number; orange: number };

export type Feu = 'vert' | 'orange' | 'rouge';

export function feuForme(score: number, seuils: SeuilsForme): Feu {
  if (score >= seuils.vert) return 'vert';
  if (score >= seuils.orange) return 'orange';
  return 'rouge';
}

export const couleurFeu = (f: Feu) => couleurs[f];

export const MENTION_FORME = 'Indicateur d’aide au coaching, ce n’est pas un avis médical.';
