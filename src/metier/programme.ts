import { verifier } from '@/lib/donnees';
import { supabase } from '@/lib/supabase';

/** Date du jour au format AAAA-MM-JJ, à l'heure de Paris. */
export const aujourdhui = () => new Date().toLocaleDateString('fr-CA', { timeZone: 'Europe/Paris' });

/** Jour de la semaine à Paris (1 = lundi … 7 = dimanche). */
export const jourIso = (d = new Date()) => {
  const j = new Date(d.toLocaleString('en-US', { timeZone: 'Europe/Paris' })).getDay();
  return j === 0 ? 7 : j;
};

/** Lundi de la semaine (AAAA-MM-JJ, heure de Paris). */
export const lundiIso = (d = new Date()) => {
  const l = new Date(d.getTime() - (jourIso(d) - 1) * 86400000);
  return l.toLocaleDateString('fr-CA', { timeZone: 'Europe/Paris' });
};

/** Semaine du programme (1 = semaine du début) pour une date donnée. */
export function semaineProgramme(debut: string, date = aujourdhui()) {
  const ecart = Math.floor((Date.parse(date) - Date.parse(debut)) / 86400000);
  return Math.floor(ecart / 7) + 1;
}

/**
 * Programme actif de l'adhérent, avec les séances de la semaine en cours
 * et, pour chacune, l'entraînement déjà fait (ou commencé) s'il existe.
 */
export async function chargerSemaine(adherentId: string) {
  const programmes = await supabase
    .from('programs')
    .select('id, nom, debut, fin, programme_seances(id, semaine, jour, seance_type:seances_types(id, nom, duree_min))')
    .eq('adherent_id', adherentId).eq('actif', true).lte('debut', aujourdhui())
    .order('debut', { ascending: false }).limit(5).then(verifier);
  const p = (programmes as any[]).find((x) => x.programme_seances?.length);
  if (!p) return null;
  const semaine = semaineProgramme(p.debut);
  const lundi = lundiIso();
  const faits = await supabase.from('entrainements').select('id, programme_seance_id, statut, debut')
    .eq('adherent_id', adherentId).gte('debut', lundi).then(verifier);
  const seances = (p.programme_seances as any[])
    .filter((s) => s.semaine === semaine)
    .sort((a, b) => a.jour - b.jour)
    .map((s) => ({ ...s, fait: (faits as any[]).find((f) => f.programme_seance_id === s.id) ?? null }));
  const jour = jourIso();
  return {
    programme: p, semaine, seances,
    duJour: seances.find((s) => s.jour === jour) ?? null,
    enRetard: seances.filter((s) => s.jour < jour && s.fait?.statut !== 'termine'),
  };
}

export const JOURS = ['', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
