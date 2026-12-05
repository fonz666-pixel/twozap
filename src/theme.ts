/**
 * Charte graphique de Twozap : UN SEUL fichier à modifier pour changer les couleurs.
 * Couleurs relevées sur la fresque graffiti de la salle (photo Instagram twozapzapata,
 * docs/charte/fresque-salle-instagram.jpg), corrigées de l'éclairage chaud de la photo :
 *  - orange et jaune-orangé du mot « two », des éclaboussures et des pastilles ;
 *  - marron chocolat du mot « zap » et des grosses boules ;
 *  - gris béton du mur, bande blanche, crème des bulles, traits noirs.
 * [HYPOTHÈSE] en attendant une charte officielle (codes couleur du logo) des coachs.
 */
export const couleurs = {
  primaire: '#F29A2E',        // orange « two »
  primaireFonce: '#D8741F',   // orange profond (ombre des lettres)
  primaireClair: '#FBE3C2',   // orange très pâle (fonds de mise en avant)
  jaune: '#F6B84B',           // jaune-orangé des éclaboussures
  marron: '#4A2A18',          // chocolat « zap »
  marronClair: '#8A5A36',     // marron des boules (reflet)
  beton: '#8E8983',           // gris du mur
  betonClair: '#DCD8D2',
  fond: '#EFEBE6',            // mur gris clair
  carte: '#FCF8F2',           // crème des bulles
  bordure: '#DDD3C7',
  texte: '#231A14',           // trait noir
  texteDoux: '#6F6259',
  surPrimaire: '#2A170C',     // texte posé sur l'orange
  // Feux du score de forme et des alertes (fonction, pas décor : gardés lisibles)
  vert: '#2E8B57',
  orange: '#D9731A',
  rouge: '#C0392B',
} as const;

export const espace = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32 } as const;
export const arrondi = { s: 8, m: 14, l: 22 } as const;
export const texte = { petit: 13, normal: 15, grand: 18, titre: 26, enorme: 34 } as const;

/** Largeur maximale du contenu sur ordinateur (la démo se regarde surtout sur téléphone). */
export const largeurMax = 720;
