import { Carte, Ecran, Ligne, SousTitre, Texte } from '@/components/ui';
import { useChargement, verifier } from '@/lib/donnees';
import { dateLongue, heure } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { couleurs, espace } from '@/theme';

/** Planning des 7 prochains jours (lot 1 : consultation ; gestion des créneaux au lot 3). */
export default function Planning() {
  const { donnees, erreur, chargement, recharger } = useChargement(async () => {
    const debut = new Date();
    const fin = new Date(debut.getTime() + 7 * 86400000);
    const creneaux = await supabase
      .from('slots')
      .select('id, debut, capacite, activity:activities(nom), coach:profiles(prenom), bookings(statut, adherent:adherents(profile:profiles!adherents_profile_id_fkey(prenom, nom)))')
      .gte('debut', debut.toISOString())
      .lt('debut', fin.toISOString())
      .order('debut')
      .then(verifier);
    // Regroupement par jour
    const jours = new Map<string, any[]>();
    for (const c of creneaux as any[]) {
      const cle = c.debut.slice(0, 10);
      jours.set(cle, [...(jours.get(cle) ?? []), c]);
    }
    return [...jours.entries()];
  }, []);

  return (
    <Ecran titre="Planning" sousTitre="Les 7 prochains jours" chargement={chargement && !donnees} erreur={erreur} recharger={recharger}>
      {(donnees ?? []).map(([jour, creneaux]) => (
        <Carte key={jour}>
          <SousTitre style={{ marginTop: 0 }}>{dateLongue(jour)}</SousTitre>
          {creneaux.map((c) => {
            const resas = (c.bookings as any[]).filter((b) => b.statut === 'reservee');
            return (
              <Ligne
                key={c.id}
                libelle={`${heure(c.debut)} · ${c.activity?.nom ?? ''} (${c.coach?.prenom ?? ''})`}
                valeur={
                  <Texte gras style={{ color: resas.length ? couleurs.marron : couleurs.texteDoux }}>
                    {resas.length ? resas.map((b) => b.adherent?.profile?.prenom).join(', ') : `0 / ${c.capacite}`}
                  </Texte>
                }
              />
            );
          })}
        </Carte>
      ))}
      <Texte doux petit style={{ marginTop: espace.m }}>Création et modification des créneaux : lot 3.</Texte>
    </Ecran>
  );
}
