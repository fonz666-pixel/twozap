import { Carte, Ecran, Ligne, Pastille, SousTitre, Texte } from '@/components/ui';
import { useChargement, verifier } from '@/lib/donnees';
import { dateCourte } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { couleurs, espace } from '@/theme';

const CIBLES: Record<string, string> = {
  tous: 'Tous',
  performance: 'Performance',
  bien_etre: 'Bien-être',
  carnet_bientot_vide: 'Carnet bientôt vide',
  nouveaux: 'Nouveaux',
  inactifs: 'Inactifs',
};
const THEMES: Record<string, string> = {
  technique: 'Technique',
  recuperation: 'Récupération',
  nutrition: 'Nutrition générale',
  actus: 'Actus',
};

/** Promos et contenus publiés (lot 1 : consultation ; publication au lot 5). */
export default function Publications() {
  const { donnees: d, erreur, chargement, recharger } = useChargement(async () => {
    const [promos, contenus] = await Promise.all([
      supabase.from('promotions').select('*').order('debut', { ascending: false }).then(verifier),
      supabase.from('contents').select('*').order('publie_le', { ascending: false }).then(verifier),
    ]);
    return { promos: promos as any[], contenus: contenus as any[] };
  }, []);
  const jour = new Date().toISOString().slice(0, 10);

  return (
    <Ecran titre="Publications" chargement={chargement && !d} erreur={erreur} recharger={recharger}>
      {d ? (
        <>
          <SousTitre>Promos</SousTitre>
          {d.promos.map((p) => {
            const enCours = p.actif && p.debut <= jour && p.fin >= jour;
            return (
              <Carte key={p.id} accent={enCours ? couleurs.vert : couleurs.bordure}>
                <Texte gras>{p.titre}</Texte>
                <Texte doux petit>{p.texte}</Texte>
                <Ligne libelle={`Du ${dateCourte(p.debut)} au ${dateCourte(p.fin)}`} valeur={<Pastille texte={CIBLES[p.cible]} couleur={couleurs.marronClair} />} />
                {p.code ? <Texte petit>Code {p.code}{p.remise_pct ? ` · -${p.remise_pct} %` : ''}</Texte> : null}
              </Carte>
            );
          })}

          <SousTitre>Vidéos et articles</SousTitre>
          {d.contenus.map((c) => (
            <Carte key={c.id}>
              <Ligne libelle={`${c.type === 'video' ? '▶ Vidéo' : '📄 Article'} · ${THEMES[c.theme]}`} valeur={c.mis_en_avant ? <Pastille texte="À la une" couleur={couleurs.primaireFonce} /> : ''} />
              <Texte gras>{c.titre}</Texte>
              <Texte doux petit>Publié le {dateCourte(c.publie_le)}</Texte>
            </Carte>
          ))}
          <Texte doux petit style={{ marginTop: espace.m }}>Publication, ciblage et notifications : lot 5.</Texte>
        </>
      ) : null}
    </Ecran>
  );
}
