import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { supabase } from '@/lib/supabase';

/**
 * Petit utilitaire de chargement : exécute une fonction asynchrone,
 * expose les données, l'erreur et une fonction pour recharger.
 * Les données sont relues à chaque retour sur l'écran (après une saisie, un import…).
 */
export function useChargement<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [donnees, setDonnees] = useState<T | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [chargement, setChargement] = useState(true);

  const charger = useCallback(async () => {
    setChargement(true);
    try {
      setDonnees(await fn());
      setErreur(null);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : String(e));
    } finally {
      setChargement(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useFocusEffect(
    useCallback(() => {
      charger();
    }, [charger]),
  );

  return { donnees, erreur, chargement, recharger: charger };
}

/** Lève une erreur lisible si Supabase en renvoie une. */
export function verifier<T>(r: { data: T | null; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
}

/** Tous les réglages des coachs, sous forme { clé: valeur }. */
export async function lireReglages(): Promise<Record<string, any>> {
  const lignes = verifier(await supabase.from('reglages').select('cle, valeur'));
  return Object.fromEntries(lignes.map((l: { cle: string; valeur: unknown }) => [l.cle, l.valeur]));
}
