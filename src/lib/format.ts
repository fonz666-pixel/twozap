/** La salle est à Bordeaux : dates et heures toujours affichées à l'heure de Paris, quel que soit l'appareil. */
const FUSEAU = 'Europe/Paris';

/** Mise en forme française des montants, dates et nombres. */

export const euros = (cents: number) =>
  (cents / 100).toLocaleString('fr-FR', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
  });

export const dateCourte = (d: string | Date) =>
  new Date(d).toLocaleDateString('fr-FR', { timeZone: FUSEAU, day: 'numeric', month: 'short' });

export const dateLongue = (d: string | Date) =>
  new Date(d).toLocaleDateString('fr-FR', { timeZone: FUSEAU, weekday: 'long', day: 'numeric', month: 'long' });

export const heure = (d: string | Date) =>
  new Date(d).toLocaleTimeString('fr-FR', { timeZone: FUSEAU, hour: '2-digit', minute: '2-digit' }).replace(':', ' h ');

export const nombre = (n: number, dec = 1) =>
  n.toLocaleString('fr-FR', { maximumFractionDigits: dec });

export const joursEntre = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / 86400000);

/** Libellés lisibles des types de mesure enregistrés en base. */
export const LIBELLES_MESURE: Record<string, string> = {
  poids: 'Poids',
  masse_grasse_pct: 'Masse grasse',
  masse_grasse: 'Masse grasse (kg)',
  masse_musculaire: 'Masse musculaire',
  eau: 'Eau corporelle',
  imc: 'IMC',
  graisse_viscerale: 'Graisse viscérale',
  metabolisme_base: 'Métabolisme de base',
  tour_taille: 'Tour de taille',
  fc_repos: 'FC de repos',
};

export const LIBELLES_TEST: Record<string, string> = {
  gainage: 'Gainage',
  souplesse: 'Souplesse',
  vma: 'VMA',
  vo2max: 'VO2 max',
};
