/**
 * Charte graphique de Twozap : UN SEUL fichier à modifier pour passer
 * sur la vraie charte (couleurs, arrondis, tailles de texte).
 * [HYPOTHÈSE] jaune-orangé (logo Instagram) et marron (décors du site),
 * en attendant la charte officielle des coachs.
 */
export const couleurs = {
  primaire: '#F2A33A',        // jaune-orangé
  primaireFonce: '#D9821F',
  primaireClair: '#FDEBD0',
  marron: '#5A3A22',
  marronClair: '#8A6A50',
  fond: '#FBF7F2',            // crème
  carte: '#FFFFFF',
  bordure: '#EADFD3',
  texte: '#2B1D12',
  texteDoux: '#7A6656',
  surPrimaire: '#2B1D12',     // texte posé sur le jaune
  // Feux du score de forme et des alertes
  vert: '#2E8B57',
  orange: '#E08A1E',
  rouge: '#C0392B',
} as const;

export const espace = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32 } as const;
export const arrondi = { s: 8, m: 12, l: 20 } as const;
export const texte = { petit: 13, normal: 15, grand: 18, titre: 24, enorme: 34 } as const;

/** Largeur maximale du contenu sur ordinateur (la démo se regarde surtout sur téléphone). */
export const largeurMax = 720;
