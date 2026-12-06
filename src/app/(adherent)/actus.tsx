import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking } from 'react-native';

import { MediaVue } from '@/components/media';
import { Bouton, Carte, Choix, Ecran, Ligne, Pastille, Texte, Vide } from '@/components/ui';
import { useChargement, verifier } from '@/lib/donnees';
import { dateLongue } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { couleurs, espace } from '@/theme';

const THEMES: Record<string, string> = { actus: 'Actus', technique: 'Technique', recuperation: 'Récupération', nutrition: 'Nutrition' };

/** Les actus de la salle : photos, vidéos d'exercices, conseils. */
export default function Actus() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [theme, setTheme] = useState('tous');
  const [ouvert, setOuvert] = useState<string | null>(id ?? null);
  const { donnees, erreur, chargement, recharger } = useChargement(async () =>
    (await supabase.from('contents').select('*').order('publie_le', { ascending: false }).then(verifier)) as any[], []);
  const liste = (donnees ?? []).filter((c) => theme === 'tous' || c.theme === theme);

  return (
    <Ecran titre="Les actus" sousTitre="Photos, vidéos et conseils de vos coachs" chargement={chargement && !donnees} erreur={erreur} recharger={recharger}>
      <Bouton titre="← Retour" variante="contour" onPress={() => (router.canGoBack() ? router.back() : router.navigate('/accueil'))} style={{ marginBottom: espace.m }} />
      <Choix libelle="" options={[['tous', 'Tout'], ...Object.entries(THEMES)] as [string, string][]} valeur={theme} onChange={setTheme} />
      {donnees && liste.length === 0 ? <Vide>Rien pour l'instant dans ce thème.</Vide> : null}
      {liste.map((c) => (
        <Carte key={c.id} style={{ marginBottom: espace.m }}>
          {c.visuel_url || c.url ? <MediaVue url={c.visuel_url || c.url} hauteur={c.type === 'photo' ? 240 : 200} /> : null}
          <Ligne libelle={THEMES[c.theme] ?? c.theme} valeur={c.mis_en_avant ? <Pastille texte="À la une" couleur={couleurs.primaire} /> : ''} style={{ marginTop: espace.s }} />
          <Texte gras style={{ fontSize: 17 }}>{c.titre}</Texte>
          {c.resume ? <Texte doux>{c.resume}</Texte> : null}
          {c.texte ? (
            ouvert === c.id ? <Texte style={{ marginTop: espace.s }}>{c.texte}</Texte>
              : <Bouton titre="Lire l'article" variante="contour" onPress={() => setOuvert(c.id)} style={{ marginTop: espace.s }} />
          ) : null}
          {c.url && c.visuel_url ? <Bouton titre="Ouvrir le lien" variante="contour" onPress={() => Linking.openURL(c.url)} style={{ marginTop: espace.s }} /> : null}
          <Texte doux petit style={{ marginTop: 4 }}>{dateLongue(c.publie_le)}</Texte>
        </Carte>
      ))}
    </Ecran>
  );
}
