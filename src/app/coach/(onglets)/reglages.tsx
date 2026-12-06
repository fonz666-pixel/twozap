import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { CarteNotifications } from '@/components/carte-notifications';
import { JournalEmails } from '@/components/journal-emails';
import { Bouton, Carte, Ecran, Ligne, Pastille, SousTitre, Texte } from '@/components/ui';
import { useChargement, verifier } from '@/lib/donnees';
import { euros } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { arrondi, couleurs, espace, polices } from '@/theme';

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
          <CarteNotifications pour="coach" />
          <JournalEmails />
          <SousTitre>Seuils et règles</SousTitre>
          {d.reglages.filter((r) => r.cle !== 'push_cle_publique').map((r) => (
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
          <Texte doux petit style={{ marginBottom: espace.s }}>
            « À apporter » est repris dans le rappel de la veille (e-mail et notification) et sur la réservation de l'adhérent. Touchez une activité pour le modifier.
          </Texte>
          <Carte>
            {d.activites.map((a) => <ActiviteReglage key={a.id} a={a} recharger={recharger} />)}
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

/** Une activité : nom, durée, pastilles, et « À apporter » modifiable. */
function ActiviteReglage({ a, recharger }: { a: any; recharger: () => void }) {
  const [ouvert, setOuvert] = useState(false);
  const [texte, setTexte] = useState<string>(a.a_apporter ?? '');
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function enregistrer() {
    setEnvoi(true); setErreur(null);
    const { error } = await supabase.from('activities').update({ a_apporter: texte.trim() || null }).eq('id', a.id);
    setEnvoi(false);
    if (error) return setErreur(error.message);
    setOuvert(false); recharger();
  }

  return (
    <View style={{ paddingVertical: espace.s, borderBottomWidth: 1, borderBottomColor: couleurs.bordure }}>
      <Pressable onPress={() => setOuvert(!ouvert)}>
        <Ligne
          libelle={`${a.nom} · ${a.duree_min} min`}
          valeur={!a.actif ? <Pastille texte="Désactivée" couleur={couleurs.texteDoux} />
            : a.necessite_screening ? <Pastille texte="Contre-indications" couleur={couleurs.rouge} /> : ''}
        />
        <Texte doux petit>À apporter : {a.a_apporter ?? 'rien de particulier'}</Texte>
      </Pressable>
      {ouvert ? (
        <View style={{ marginTop: espace.s, gap: espace.s }}>
          <TextInput value={texte} onChangeText={setTexte} multiline placeholder="Ex. : serviette, bouteille d'eau, baskets propres"
            placeholderTextColor={couleurs.texteDoux}
            style={{ borderWidth: 1, borderColor: couleurs.bordure, borderRadius: arrondi.s, padding: espace.m, minHeight: 64,
              color: couleurs.texte, backgroundColor: couleurs.carteHaute, fontFamily: polices.texte }} />
          {erreur ? <Texte petit style={{ color: couleurs.rouge }}>{erreur}</Texte> : null}
          <View style={{ flexDirection: 'row', gap: espace.s }}>
            <Bouton titre="Enregistrer" onPress={enregistrer} desactive={envoi} style={{ flex: 1 }} />
            <Bouton titre="Annuler" variante="contour" onPress={() => { setOuvert(false); setTexte(a.a_apporter ?? ''); }} style={{ flex: 1 }} />
          </View>
        </View>
      ) : null}
    </View>
  );
}
