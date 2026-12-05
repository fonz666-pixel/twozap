/**
 * Comparaison des bilans (section 6 du brief) : bilan N contre bilan N-1
 * et contre le bilan initial, en valeur et en pourcentage.
 */
export type Bilan = { id: string; date: string; type: string };
export type Mesure = { assessment_id: string; type: string; valeur: number | string; unite: string | null };

// Pour ces mesures, une baisse est une bonne nouvelle (affichée en vert).
export const BAISSE_POSITIVE = new Set(['poids', 'masse_grasse_pct', 'masse_grasse', 'tour_taille', 'graisse_viscerale', 'imc', 'fc_repos']);

export type Ecart = { valeur: number; pct: number | null };

export function ecart(avant: number | undefined, apres: number | undefined): Ecart | null {
  if (avant === undefined || apres === undefined) return null;
  return { valeur: apres - avant, pct: avant !== 0 ? ((apres - avant) / Math.abs(avant)) * 100 : null };
}

export type LigneComparaison = {
  type: string;
  unite: string | null;
  actuel: number;
  vsPrecedent: Ecart | null;
  vsInitial: Ecart | null;
  /** vrai si l'évolution depuis le bilan initial va dans le bon sens */
  favorable: boolean | null;
};

/** Compare le bilan d'indice `n` (dans la liste triée par date) au précédent et au premier. */
export function comparer(bilans: Bilan[], mesures: Mesure[], n: number, types: string[]): LigneComparaison[] {
  const tries = [...bilans].sort((a, b) => a.date.localeCompare(b.date));
  const cible = tries[n];
  if (!cible) return [];
  const valeur = (bilanId: string | undefined, type: string) => {
    const m = mesures.find((x) => x.assessment_id === bilanId && x.type === type);
    return m ? Number(m.valeur) : undefined;
  };
  // « Précédent » = dernier bilan antérieur qui contient cette mesure (un bilan peut être partiel).
  const precedent = (type: string) => {
    for (let i = n - 1; i >= 0; i--) {
      const v = valeur(tries[i].id, type);
      if (v !== undefined) return v;
    }
    return undefined;
  };
  const initiale = (type: string) => {
    for (let i = 0; i < n; i++) {
      const v = valeur(tries[i].id, type);
      if (v !== undefined) return v;
    }
    return undefined;
  };

  return types
    .map((type) => {
      const actuel = valeur(cible.id, type);
      if (actuel === undefined) return null;
      const vsInitial = ecart(initiale(type), actuel);
      const favorable = vsInitial && Math.abs(vsInitial.valeur) > 1e-9
        ? BAISSE_POSITIVE.has(type) ? vsInitial.valeur < 0 : vsInitial.valeur > 0
        : null;
      return {
        type,
        unite: mesures.find((m) => m.type === type)?.unite ?? null,
        actuel,
        vsPrecedent: ecart(precedent(type), actuel),
        vsInitial,
        favorable,
      };
    })
    .filter((l): l is LigneComparaison => l !== null);
}

/** Série d'une mesure pour la courbe. */
export function serie(bilans: Bilan[], mesures: Mesure[], type: string) {
  return bilans
    .map((b) => {
      const m = mesures.find((x) => x.assessment_id === b.id && x.type === type);
      return m ? { date: b.date, valeur: Number(m.valeur) } : null;
    })
    .filter((p): p is { date: string; valeur: number } => p !== null);
}
