/**
 * Règles métier du carnet de séances (section 6 du brief).
 *
 * - Chaque séance validée débite 1 séance du carnet actif le plus ancien
 *   (fait en base lors de l'enregistrement de la séance, lot 3).
 * - Projection : date de fin = aujourd'hui + (séances restantes / fréquence cible) semaines.
 * - Alerte quand il reste peu de séances OU quand le carnet sera vide bientôt.
 *   Les deux seuils sont des réglages modifiables par les coachs.
 */

export type Achat = { seances_restantes: number; achete_le: string };

/** Solde total : somme des séances restantes de tous les carnets. */
export function solde(achats: Achat[]): number {
  return achats.reduce((s, a) => s + a.seances_restantes, 0);
}

/** Date à laquelle le carnet sera vide au rythme de la fréquence cible (séances / semaine). */
export function dateFinCarnet(seancesRestantes: number, frequenceCible: number, aujourdHui = new Date()): Date | null {
  if (frequenceCible <= 0) return null;
  const semaines = seancesRestantes / frequenceCible;
  return new Date(aujourdHui.getTime() + semaines * 7 * 86400000);
}

export type SeuilsCarnet = { seances: number; jours: number };

/** Faut-il alerter le coach et l'adhérent ? */
export function alerteCarnet(seancesRestantes: number, frequenceCible: number, seuils: SeuilsCarnet, aujourdHui = new Date()) {
  const fin = dateFinCarnet(seancesRestantes, frequenceCible, aujourdHui);
  const joursRestants = fin ? (fin.getTime() - aujourdHui.getTime()) / 86400000 : Infinity;
  return seancesRestantes <= seuils.seances || joursRestants < seuils.jours;
}
