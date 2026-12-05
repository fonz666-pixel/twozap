import { JournalEmails } from '@/components/journal-emails';
import { Carte, Ecran, Ligne, Pastille, SousTitre, Texte } from '@/components/ui';
import { useChargement, verifier } from '@/lib/donnees';
import { euros } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { couleurs, espace } from '@/theme';

/**
 * Réglages : tout ce que les coachs adaptent sans toucher au code
 * (seuils, étapes de la méthode, activités, tarifs).
 * Lot 1 : consultation. La modification arrive avec les lots qui les utilisent.
 */
export default function Reglages() {
  const { donnees: d, erreur, chargement, recharger } = useChargement(async () => {
    const [reglages, etapes, activites, offres] = await Promise.all([
      supabase.from('reglages').select('*').order('cle').then(verifier),
      supabase.from('methode_etapes').select('*').order('ordre').then(verifier),
      supabase.from('activities').select('*').order('ordre').then(verifier),
      supabase.from('packages').select('*').order('ordre').then(verifier),
    ]);
    return { reglages: reglages as any[], etapes: etapes as any[], activites: activites as any[], offres: offres as any[] };
  }, []);

  const affiche = (v: unknown) => {
    if (Array.isArray(v)) return `${v.length} éléments`;
    if (v && typeof v === 'object') return Object.entries(v).map(([k, x]) => `${k} ${x}`).join(' · ');
    if (v === true) return 'oui';
    if (v === false) return 'non';
    return String(v);
  };

  return (
    <Ecran titre="Réglages" sousTitre="Paramètres modifiables par les coachs" chargement={chargement && !d} erreur={erreur} recharger={recharger}>
      {d ? (
        <>
          <JournalEmails />
          <SousTitre>Seuils et règles</SousTitre>
          {d.reglages.map((r) => (
            <Carte key={r.cle} style={{ paddingVertical: espace.m }}>
              <Texte>{r.libelle}</Texte>
              <Ligne libelle={affiche(r.valeur)} valeur={r.hypothese ? <Pastille texte="Hypothèse" couleur={couleurs.orange} /> : ''} />
            </Carte>
          ))}

          <SousTitre>Étapes de la méthode</SousTitre>
          <Carte>
            {d.etapes.map((e) => (
              <Ligne key={e.id} libelle={`${e.ordre}. ${e.nom}`} valeur="" />
            ))}
          </Carte>

          <SousTitre>Activités</SousTitre>
          <Carte>
            {d.activites.map((a) => (
              <Ligne
                key={a.id}
                libelle={`${a.nom} · ${a.duree_min} min`}
                valeur={
                  !a.actif ? (
                    <Pastille texte="Désactivée" couleur={couleurs.texteDoux} />
                  ) : a.necessite_screening ? (
                    <Pastille texte="Contre-indications" couleur={couleurs.rouge} />
                  ) : (
                    ''
                  )
                }
              />
            ))}
          </Carte>

          <SousTitre>Tarifs</SousTitre>
          <Carte>
            {d.offres.map((o) => (
              <Ligne key={o.id} libelle={o.nom} valeur={euros(o.prix_cents)} />
            ))}
          </Carte>
          <Texte doux petit style={{ marginTop: espace.m }}>Tarifs du site (2016-2019), à faire valider par les coachs.</Texte>
        </>
      ) : null}
    </Ecran>
  );
}
