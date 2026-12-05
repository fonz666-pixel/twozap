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
  // Marque (fresque de la salle)
  primaire: '#F29A2E',        // orange « two »
  primaireFonce: '#D8741F',   // orange profond (ombre des lettres)
  primaireClair: '#3A2413',   // orange très sombre (fond d'un choix sélectionné, en thème sombre)
  jaune: '#F6B84B',           // jaune-orangé des éclaboussures
  marron: '#4A2A18',          // chocolat « zap » (boules, logo sur fond clair)
  marronClair: '#8A5A36',     // marron des boules (reflet)
  creme: '#FCF8F2',           // crème des bulles (bulle du logo, QR code)
  mur: '#2B231E',             // mur de la fresque, version nuit
  // Thème sombre, façon applis de sport haut de gamme (WHOOP, Future…)
  fond: '#110B08',            // presque noir, teinté chocolat
  carte: '#1C1511',
  carteHaute: '#271E18',      // carte en relief (héros, choix)
  bordure: '#33281F',
  barre: '#0A0604',           // barre d'onglets
  titre: '#FFFFFF',
  texte: '#F3EAE1',
  texteDoux: '#A8988B',
  piste: '#33281F',           // fond des jauges et anneaux
  surPrimaire: '#1A0D05',     // texte posé sur l'orange
  // Feux du score de forme et des alertes (fonction, pas décor : gardés lisibles)
  vert: '#3DD68C',
  orange: '#F5A524',
  rouge: '#FF5A4E',
  bleu: '#5AB4FF',
} as const;

/** Polices : Inter pour le texte, Barlow Condensed (sportive, serrée) pour les titres et les chiffres. */
export const polices = {
  texte: 'Inter_400Regular',
  moyen: 'Inter_500Medium',
  gras: 'Inter_700Bold',
  titre: 'BarlowCondensed_700Bold',
  chiffre: 'BarlowCondensed_600SemiBold',
} as const;

export const espace = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32 } as const;
export const arrondi = { s: 10, m: 18, l: 26 } as const;
export const texte = { petit: 13, normal: 15, grand: 18, titre: 34, enorme: 44 } as const;

/** Largeur maximale du contenu sur ordinateur (la démo se regarde surtout sur téléphone). */
export const largeurMax = 720;
