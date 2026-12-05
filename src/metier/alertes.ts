import { alerteCarnet } from '@/metier/carnet';
import { feuForme } from '@/metier/forme';

/**
 * Alertes de la liste des adhérents côté coach (section 3 du brief) :
 * carnet presque vide, bilan à faire, forme du jour basse, inactif depuis X jours.
 * Tous les seuils viennent des réglages des coachs.
 */
export type Alerte = { code: 'carnet' | 'bilan' | 'forme' | 'inactif'; libelle: string; gravite: 'rouge' | 'orange' };

export type DonneesAlerte = {
  solde: number;
  frequenceCible: number;
  periodiciteBilanJ: number;
  dernierBilan: string | null;
  derniereSeance: string | null;
  dernierScoreForme: { score: number; date: string } | null;
};

export function calculerAlertes(a: DonneesAlerte, reglages: Record<string, any>, aujourdHui = new Date()): Alerte[] {
  const alertes: Alerte[] = [];
  const jours = (d: string) => (aujourdHui.getTime() - new Date(d).getTime()) / 86400000;

  const seuilsCarnet = { seances: Number(reglages.alerte_carnet_seances ?? 2), jours: Number(reglages.alerte_carnet_jours ?? 10) };
  if (alerteCarnet(a.solde, a.frequenceCible, seuilsCarnet, aujourdHui)) {
    alertes.push({ code: 'carnet', libelle: a.solde === 0 ? 'Carnet vide' : `Carnet : ${a.solde} séance${a.solde > 1 ? 's' : ''}`, gravite: a.solde <= 1 ? 'rouge' : 'orange' });
  }

  if (!a.dernierBilan || jours(a.dernierBilan) > a.periodiciteBilanJ) {
    alertes.push({ code: 'bilan', libelle: 'Bilan à faire', gravite: 'orange' });
  }

  // Forme du jour : seulement si le questionnaire date de moins de 24 h.
  if (a.dernierScoreForme && jours(a.dernierScoreForme.date) < 1) {
    const feu = feuForme(a.dernierScoreForme.score, reglages.score_forme_seuils ?? { vert: 70, orange: 45 });
    if (feu !== 'vert') alertes.push({ code: 'forme', libelle: `Forme du jour : ${a.dernierScoreForme.score}/100`, gravite: feu });
  }

  const seuilInactif = Number(reglages.alerte_inactif_jours ?? 14);
  if (!a.derniereSeance || jours(a.derniereSeance) > seuilInactif) {
    alertes.push({ code: 'inactif', libelle: `Inactif depuis plus de ${seuilInactif} jours`, gravite: 'orange' });
  }
  return alertes;
}
