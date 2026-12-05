import { useSyncExternalStore } from 'react';

/**
 * Mode « visite guidée » (démonstration) : quand il est actif, une pastille
 * « Visite » reste affichée sur tous les écrans pour revenir à la liste des étapes.
 * Mémorisé dans le navigateur (web) pour survivre à un rechargement.
 */
const CLE = 'twozap-visite';
const lu = () => {
  try { return typeof localStorage !== 'undefined' && localStorage.getItem(CLE) === '1'; } catch { return false; }
};
let actif = lu();
const abonnes = new Set<() => void>();

export function setVisite(v: boolean) {
  actif = v;
  try { if (typeof localStorage !== 'undefined') v ? localStorage.setItem(CLE, '1') : localStorage.removeItem(CLE); } catch {}
  abonnes.forEach((f) => f());
}

export function useVisite() {
  return useSyncExternalStore(
    (f) => { abonnes.add(f); return () => { abonnes.delete(f); }; },
    () => actif,
    () => false,
  );
}
