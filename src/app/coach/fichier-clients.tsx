import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Bouton, Carte, Champ, Ecran, Pastille, Texte, Vide } from '@/components/ui';
import { useChargement, verifier } from '@/lib/donnees';
import { euros } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { arrondi, couleurs, espace, polices } from '@/theme';

type Ligne = { id: string; libelle: string; initiales: string | null; nom: string; montant_2025: number; note: string | null; adherent_id: string | null };

/**
 * Fichier clients 2025 (tableau Excel des coachs), réservé aux coachs :
 * chaque ligne est « à compléter » jusqu'à la création de la fiche adhérent.
 * Le montant 2025 n'est jamais visible des adhérents (table fermée aux non-coachs).
 */
export default function FichierClients() {
  const [recherche, setRecherche] = useState('');
  const [filtre, setFiltre] = useState<'tous' | 'a_completer' | 'fiche'>('tous');
  // Ligne en cours de modification (ou « nouvelle » pour un client ajouté à la main).
  const [edition, setEdition] = useState<{ id: string | null; nom: string; initiales: string; montant: string; note: string } | null>(null);
  const [messageEd, setMessageEd] = useState<string | null>(null);

  async function enregistrer() {
    if (!edition) return;
    if (!edition.nom.trim()) return setMessageEd('Le nom est obligatoire.');
    const montant = Number(edition.montant.replace(',', '.').replace(/\s|€/g, '') || 0);
    if (Number.isNaN(montant)) return setMessageEd('Montant invalide.');
    const v = { nom: edition.nom.trim(), initiales: edition.initiales.trim() || null, montant_2025: montant, note: edition.note.trim() || null };
    const { error } = edition.id
      ? await supabase.from('fichier_clients').update(v).eq('id', edition.id)
      : await supabase.from('fichier_clients').insert({ ...v, libelle: v.nom });
    if (error) return setMessageEd(error.message);
    setEdition(null); setMessageEd(null); recharger();
  }

  async function supprimer(id: string) {
    const { error } = await supabase.from('fichier_clients').delete().eq('id', id);
    if (error) return setMessageEd(error.message);
    setEdition(null); recharger();
  }

  const formulaire = (
    <Carte accent={couleurs.primaire}>
      <Champ libelle="Nom *" valeur={edition?.nom ?? ''} onChange={(v) => edition && setEdition({ ...edition, nom: v })} />
      <Champ libelle="Initiales du coach" valeur={edition?.initiales ?? ''} onChange={(v) => edition && setEdition({ ...edition, initiales: v })} placeholder="ex. PZ, CZ" />
      <Champ libelle="Montant 2025" unite="€" valeur={edition?.montant ?? ''} onChange={(v) => edition && setEdition({ ...edition, montant: v })} clavier="decimal-pad" />
      <Champ libelle="Note" valeur={edition?.note ?? ''} onChange={(v) => edition && setEdition({ ...edition, note: v })} placeholder="formule, remarque…" />
      {messageEd ? <Texte style={{ color: couleurs.rouge, marginBottom: espace.s }}>{messageEd}</Texte> : null}
      <View style={{ flexDirection: 'row', gap: espace.s }}>
        <Bouton titre="Enregistrer" onPress={enregistrer} style={{ flex: 1 }} />
        <Bouton titre="Annuler" variante="contour" onPress={() => { setEdition(null); setMessageEd(null); }} style={{ flex: 1 }} />
      </View>
      {edition?.id ? (
        <Pressable onPress={() => supprimer(edition.id!)} style={{ alignSelf: 'center', marginTop: espace.m }}>
          <Texte petit style={{ color: couleurs.rouge }}>Supprimer cette ligne</Texte>
        </Pressable>
      ) : null}
    </Carte>
  );
  const { donnees, erreur, chargement, recharger } = useChargement(async () =>
    (await supabase.from('fichier_clients').select('*').order('montant_2025', { ascending: false }).then(verifier)) as Ligne[], []);

  const liste = (donnees ?? []).filter((l) =>
    (filtre === 'tous' || (filtre === 'fiche') === !!l.adherent_id)
    && `${l.libelle} ${l.nom}`.toLowerCase().includes(recherche.trim().toLowerCase()));
  const total = (donnees ?? []).reduce((n, l) => n + Number(l.montant_2025 ?? 0), 0);
  const faites = (donnees ?? []).filter((l) => l.adherent_id).length;

  return (
    <Ecran titre="Fichier clients" sousTitre="Abonnements 2025 · visible des coachs seulement" chargement={chargement && !donnees} erreur={erreur} recharger={recharger}>
      {donnees ? (
        <>
          <View style={{ flexDirection: 'row', gap: espace.s, marginBottom: espace.m }}>
            {([[String(donnees.length), 'clients'], [euros(total * 100).replace(',00', ''), 'abonnements 2025'], [`${faites}/${donnees.length}`, 'fiches créées']] as const).map(([v, l]) => (
              <View key={l} style={{ flex: 1, backgroundColor: couleurs.carte, borderRadius: arrondi.m, borderWidth: 1, borderColor: couleurs.bordure, padding: espace.m }}>
                <Text style={{ fontFamily: polices.chiffre, fontSize: 22, color: couleurs.primaire }}>{v}</Text>
                <Texte doux petit>{l}</Texte>
              </View>
            ))}
          </View>
          <Champ libelle="Rechercher" valeur={recherche} onChange={setRecherche} placeholder="Nom" />
          <View style={{ flexDirection: 'row', gap: espace.s, marginBottom: espace.m }}>
            {([['tous', 'Tous'], ['a_completer', 'À compléter'], ['fiche', 'Fiche créée']] as const).map(([k, l]) => (
              <Pressable key={k} onPress={() => setFiltre(k)} style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999,
                backgroundColor: filtre === k ? couleurs.primaire : couleurs.carte, borderWidth: 1, borderColor: filtre === k ? couleurs.primaire : couleurs.bordure }}>
                <Text style={{ fontFamily: polices.moyen, color: filtre === k ? couleurs.surPrimaire : couleurs.texte }}>{l}</Text>
              </Pressable>
            ))}
          </View>
          <Bouton titre="+ Ajouter un client" variante="contour" onPress={() => { setMessageEd(null); setEdition({ id: null, nom: '', initiales: '', montant: '', note: '' }); }}
            style={{ marginBottom: espace.m }} />
          {edition && !edition.id ? formulaire : null}
          {liste.length === 0 ? <Vide>Aucun client.</Vide> : null}
          {liste.map((l) => edition?.id === l.id ? <View key={l.id}>{formulaire}</View> : (
            <Carte key={l.id} style={{ paddingVertical: espace.m }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: espace.s }}>
                <View style={{ flex: 1 }}>
                  <Texte gras>{l.nom}{l.initiales ? <Texte doux> · {l.initiales}</Texte> : null}</Texte>
                  {l.note ? <Texte doux petit>{l.note}</Texte> : null}
                </View>
                <Text style={{ fontFamily: polices.chiffre, fontSize: 20, color: couleurs.titre }}>{euros(Number(l.montant_2025) * 100).replace(',00', '')}</Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: espace.s }}>
                {l.adherent_id ? <Pastille texte="Fiche créée" couleur={couleurs.vert} /> : <Pastille texte="À compléter" couleur={couleurs.orange} />}
                <Pressable onPress={() => { setMessageEd(null); setEdition({ id: l.id, nom: l.nom, initiales: l.initiales ?? '', montant: String(l.montant_2025 ?? '').replace('.', ','), note: l.note ?? '' }); }}>
                  <Texte petit style={{ color: couleurs.primaire }}>Modifier</Texte>
                </Pressable>
                {l.adherent_id ? (
                  <Pressable onPress={() => router.push({ pathname: '/coach/adherent/[id]', params: { id: l.adherent_id! } })}>
                    <Texte petit style={{ color: couleurs.primaire }}>Voir la fiche</Texte>
                  </Pressable>
                ) : (
                  <Pressable onPress={() => router.push({ pathname: '/coach/nouvel-adherent', params: { nom: l.nom, fichier: l.id } })}>
                    <Texte petit style={{ color: couleurs.primaire }}>Créer la fiche</Texte>
                  </Pressable>
                )}
              </View>
            </Carte>
          ))}
          <Bouton titre="Retour" variante="contour" onPress={() => router.back()} style={{ marginTop: espace.s }} />
        </>
      ) : null}
    </Ecran>
  );
}
