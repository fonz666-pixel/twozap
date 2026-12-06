import { lireReglages, verifier } from '@/lib/donnees';
import { supabase } from '@/lib/supabase';
import { calculerAlertes } from '@/metier/alertes';
import { solde } from '@/metier/carnet';
import { aujourdhui, jourIso, lundiIso } from '@/metier/programme';

/**
 * Suivi des adhérents pour les coachs : alertes, assiduité, inactivité, bilans de la semaine, messages, records, parcours.
 * Partagé par l'accueil coach et la liste « Actions du jour ».
 */
export async function chargerSuiviCoach() {
  const septJours = new Date(Date.now() - 7 * 86400000).toISOString();
  const lundiPrecedent = new Date(Date.parse(lundiIso()) - 7 * 86400000).toISOString().slice(0, 10);
  const [reglages, adherents, achats, seances, bilans, formes, programmes, entrainements, bilansHebdo, messages, series, parcours] = await Promise.all([
    lireReglages(),
    supabase
      .from('adherents')
      .select('id, public_cible, objectif_principal, frequence_cible, periodicite_bilan_j, statut, coach_id, profile:profiles!adherents_profile_id_fkey(prenom, nom, telephone), etape:methode_etapes(nom)')
      .then(verifier),
    supabase.from('package_purchases').select('adherent_id, seances_restantes, achete_le').then(verifier),
    // Dernière séance, dernier bilan, dernier questionnaire : lus en ordre décroissant, on garde le premier par adhérent.
    supabase.from('sessions').select('adherent_id, date').order('date', { ascending: false }).then(verifier),
    supabase.from('assessments').select('adherent_id, date').order('date', { ascending: false }).then(verifier),
    supabase.from('readiness_checks').select('adherent_id, date, score').order('date', { ascending: false }).then(verifier),
    // Cahier des charges : programmes, séances faites, bilans hebdo, messages non lus, records de la semaine.
    supabase.from('programs').select('id, adherent_id, debut, programme_seances(id, semaine, jour)').eq('actif', true).order('debut', { ascending: false }).then(verifier),
    supabase.from('entrainements').select('adherent_id, programme_seance_id, debut').eq('statut', 'termine').then(verifier),
    supabase.from('bilans_hebdo').select('adherent_id, vu_le').gte('semaine', lundiPrecedent).then(verifier),
    supabase.from('messages').select('adherent_id, auteur:profiles(role)').eq('lu', false).then(verifier),
    supabase.from('series_realisees').select('adherent_id, exercice_id, charge_kg, entrainement:entrainements!inner(debut, statut)').eq('entrainement.statut', 'termine').not('charge_kg', 'is', null).then(verifier),
    // Parcours (méthode) : étape à jour et ce qui bloque, pour chaque adhérent actif.
    supabase.rpc('parcours_resume').then((r) => (r.data ?? []) as { adherent_id: string; etape: number; bloque: string | null }[]),
  ]);
  // Records battus ces 7 derniers jours (charge supérieure à toutes les précédentes sur l'exercice).
  const meilleur = new Map<string, number>(); const records = new Map<string, number>();
  const chrono = (series as any[]).sort((a, b) => a.entrainement.debut.localeCompare(b.entrainement.debut));
  for (const x of chrono) {
    const k = `${x.adherent_id}|${x.exercice_id}`, c = Number(x.charge_kg), avant = meilleur.get(k);
    if (avant !== undefined && c > avant && new Date(x.entrainement.debut).toISOString() >= septJours) records.set(x.adherent_id, (records.get(x.adherent_id) ?? 0) + 1);
    if (avant === undefined || c > avant) meilleur.set(k, c);
  }
  const auj = aujourdhui();
  const premier = <T extends { adherent_id: string }>(l: T[], id: string) => l.find((x) => x.adherent_id === id) ?? null;

  return (adherents as any[]).map((a) => {
    const s = solde((achats as any[]).filter((x) => x.adherent_id === a.id));
    const forme = premier(formes as any[], a.id);
    const alertes = calculerAlertes(
      {
        solde: s,
        frequenceCible: Number(a.frequence_cible),
        periodiciteBilanJ: a.periodicite_bilan_j,
        dernierBilan: premier(bilans as any[], a.id)?.date ?? null,
        derniereSeance: premier(seances as any[], a.id)?.date ?? null,
        dernierScoreForme: forme ? { score: forme.score, date: forme.date } : null,
      },
      reglages,
    );
    // Assiduité : séances du programme dont la date est passée (ou aujourd'hui) et faites.
    const prog = (programmes as any[]).find((p) => p.adherent_id === a.id && p.programme_seances.length);
    const prevues = prog ? (prog.programme_seances as any[]).filter((ps) => {
      const date = new Date(Date.parse(prog.debut) + ((ps.semaine - 1) * 7 + ps.jour - 1) * 86400000).toISOString().slice(0, 10);
      return date < auj;
    }) : [];
    const faitesIds = new Set((entrainements as any[]).filter((e) => e.adherent_id === a.id).map((e) => e.programme_seance_id));
    const faites = prevues.filter((ps) => faitesIds.has(ps.id)).length;
    const dernierEffort = [premier(seances as any[], a.id)?.date, ...(entrainements as any[]).filter((e) => e.adherent_id === a.id).map((e) => e.debut)]
      .filter(Boolean).sort().pop() ?? null;
    return {
      ...a, solde: s, alertes,
      assiduite: prevues.length ? { faites, prevues: prevues.length } : null,
      manquees: prevues.length - faites,
      inactif: !dernierEffort || dernierEffort < septJours,
      bilanEnRetard: jourIso() >= 1 && !(bilansHebdo as any[]).some((b) => b.adherent_id === a.id),
      nonLus: (messages as any[]).filter((m) => m.adherent_id === a.id && m.auteur?.role === 'adherent').length,
      records: records.get(a.id) ?? 0,
      parcours: parcours.find((x) => x.adherent_id === a.id) ?? null,
    };
  });
}

export type SuiviAdherent = Awaited<ReturnType<typeof chargerSuiviCoach>>[number];
