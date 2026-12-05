/**
 * Ciblage des promos (section 6 du brief) : une promo vise tous les adhérents,
 * un public (performance / bien-être), ceux dont le carnet se termine,
 * les nouveaux ou les inactifs.
 */
export type Promo = {
  id: string;
  titre: string;
  texte: string | null;
  code: string | null;
  remise_pct: number | null;
  cible: 'tous' | 'performance' | 'bien_etre' | 'carnet_bientot_vide' | 'nouveaux' | 'inactifs';
  debut: string;
  fin: string;
  actif: boolean;
};

export type ProfilCible = {
  public: 'performance' | 'bien_etre';
  carnetBientotVide: boolean;
  nouveau: boolean;   // entré depuis moins de 30 jours ([HYPOTHÈSE])
  inactif: boolean;   // sans séance depuis le seuil « alerte_inactif_jours »
};

export function promoVisible(p: Promo, a: ProfilCible, aujourdHui = new Date()): boolean {
  const jour = aujourdHui.toISOString().slice(0, 10);
  if (!p.actif || p.debut > jour || p.fin < jour) return false;
  switch (p.cible) {
    case 'tous': return true;
    case 'performance':
    case 'bien_etre': return a.public === p.cible;
    case 'carnet_bientot_vide': return a.carnetBientotVide;
    case 'nouveaux': return a.nouveau;
    case 'inactifs': return a.inactif;
  }
}
