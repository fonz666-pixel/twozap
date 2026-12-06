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

/** Avec l'année (bilans, historiques sur plusieurs années). */
export const dateLongueAn = (d: string | Date) =>
  new Date(d).toLocaleDateString('fr-FR', { timeZone: FUSEAU, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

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
  proteines: 'Protéines',
  mineraux: 'Minéraux',
  score_inbody: 'Score InBody',
  poids_cible: 'Poids cible',
  controle_poids: 'Contrôle du poids',
  controle_graisse: 'Contrôle de la graisse',
  controle_muscle: 'Contrôle du muscle',
  rapport_taille_hanches: 'Rapport taille-hanches',
  niveau_graisse_viscerale: 'Graisse viscérale (niveau)',
  degre_obesite: 'Degré d\'obésité',
  maigre_bras_droit: 'Maigre bras droit',
  maigre_bras_gauche: 'Maigre bras gauche',
  maigre_tronc: 'Maigre tronc',
  maigre_jambe_droite: 'Maigre jambe droite',
  maigre_jambe_gauche: 'Maigre jambe gauche',
  gras_bras_droit: 'Graisse bras droit',
  gras_bras_gauche: 'Graisse bras gauche',
  gras_tronc: 'Graisse tronc',
  gras_jambe_droite: 'Graisse jambe droite',
  gras_jambe_gauche: 'Graisse jambe gauche',
  // Tests de force et de puissance
  prehension_gauche: 'Préhension main gauche',
  prehension_droite: 'Préhension main droite',
  prehension_asymetrie: 'Asymétrie de préhension',
  pompes_reps: 'Pompes',
  pompes_force_max: 'Pompes, force max',
  squats_reps: 'Squats',
  squats_force_max: 'Squats, force max',
  squat_jump_hauteur: 'Squat jump, hauteur',
  squat_jump_puissance: 'Squat jump, puissance',
  // Cardio (VO2)
  vo2_pic: 'VO2 pic',
  puissance_max: 'Puissance max',
  fc_max_atteinte: 'FC max atteinte',
  seuil1_fc: 'Seuil 1 (FC)',
  seuil2_fc: 'Seuil 2 (FC)',
  seuil1_puissance: 'Seuil 1 (puissance)',
  seuil2_puissance: 'Seuil 2 (puissance)',
  // Métabolisme
  depense_repos: 'Dépense au repos',
  depense_repos_pct: 'Dépense au repos / prédite',
  quotient_respiratoire: 'Quotient respiratoire',
};

export const LIBELLES_CATEGORIE: Record<string, string> = {
  composition: 'Composition corporelle (InBody)',
  force: 'Force et puissance',
  cardio: 'Cardio (VO2)',
  metabolisme: 'Métabolisme de repos',
};

export const LIBELLES_TEST: Record<string, string> = {
  gainage: 'Gainage',
  souplesse: 'Souplesse',
  vma: 'VMA',
  vo2max: 'VO2 max',
};
