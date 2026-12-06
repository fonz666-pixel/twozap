import { lireReglages, verifier } from '@/lib/donnees';
import { supabase } from '@/lib/supabase';
import { alerteCarnet, solde, type Achat } from '@/metier/carnet';

/** Tout ce qu'il faut pour l'accueil et les séances d'un adhérent. */
export async function chargerResumeAdherent(adherentId: string) {
  const maintenant = new Date().toISOString();
  const [reglages, adherent, achats, reservations, derniereSeance, promos, contenus] = await Promise.all([
    lireReglages(),
    supabase
      .from('adherents')
      .select('id, public_cible, objectif_principal, objectifs_secondaires, frequence_cible, periodicite_bilan_j, date_entree, etape_id, coach_id, profile:profiles!adherents_profile_id_fkey(prenom, nom)')
      .eq('id', adherentId)
      .single()
      .then(verifier),
    supabase.from('package_purchases').select('seances_restantes, achete_le, seances_total, package:packages(nom)').eq('adherent_id', adherentId).order('achete_le').then(verifier),
    supabase
      .from('bookings')
      .select('id, statut, avantage_id, debut, fin, activity:activities(nom, a_apporter), slot:slots!inner(debut, fin, activity:activities(nom, a_apporter))')
      .eq('adherent_id', adherentId)
      .eq('statut', 'reservee')
      .gte('slot.debut', maintenant)
      .then(verifier),
    supabase.from('sessions').select('date').eq('adherent_id', adherentId).order('date', { ascending: false }).limit(1).then(verifier),
    supabase.from('promotions').select('*').eq('actif', true).then(verifier),
    supabase.from('contents').select('*').order('publie_le', { ascending: false }).then(verifier),
  ]);

  const a = adherent as any;
  const reste = solde(achats as Achat[]);
  const seuils = { seances: Number(reglages.alerte_carnet_seances ?? 2), jours: Number(reglages.alerte_carnet_jours ?? 10) };
  // Réservation à l'heure : l'heure et la séance choisies priment sur celles du créneau.
  const resas = (reservations as any[])
    .map((r) => ({ ...r, slot: { debut: r.debut ?? r.slot.debut, fin: r.fin ?? r.slot.fin, activity: r.activity ?? r.slot.activity } }))
    .sort((x, y) => x.slot.debut.localeCompare(y.slot.debut));

  return {
    reglages,
    adherent: a,
    achats: achats as any[],
    solde: reste,
    carnetBientotVide: alerteCarnet(reste, Number(a.frequence_cible), seuils),
    prochaineReservation: resas[0] ?? null,
    reservations: resas,
    derniereSeance: (derniereSeance as any[])[0]?.date ?? null,
    promos: promos as any[],
    contenus: contenus as any[],
  };
}
