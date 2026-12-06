import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';

import { ActionsEdition, ChoixVisuel, ZoneTexte } from '@/components/edition';
import { MediaVue } from '@/components/media';
import { Bouton, Carte, Champ, Choix, Ecran, Ligne, Pastille, SousTitre, Texte, Vide } from '@/components/ui';
import { useChargement, verifier } from '@/lib/donnees';
import { dateCourte, dateLongue, heure } from '@/lib/format';
import { lireDateHeure } from '@/lib/planning';
import { supabase } from '@/lib/supabase';
import { couleurs, espace } from '@/theme';

export const CATEGORIES: [string, string][] = [['stage', 'Stage'], ['atelier', 'Atelier'], ['team_building', 'Team building'], ['evenement', 'Événement']];
export const PUBLICS: [string, string][] = [['adherents', 'Adhérents'], ['entreprises', 'Entreprises'], ['tous', 'Tous']];
const STATUTS: Record<string, [string, string]> = {
  nouvelle: ['À traiter', couleurs.rouge], confirmee: ['Confirmée', couleurs.vert], traitee: ['Traitée', couleurs.texteDoux], annulee: ['Annulée', couleurs.texteDoux],
};
const nom = (l: [string, string][], k: string) => l.find(([c]) => c === k)?.[1] ?? k;
const jourFr = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', year: 'numeric' }) : '');
const heureFr = (iso?: string | null) => (iso ? heure(iso).replace(' h ', ':') : '');

/** Stages, ateliers et team building : création, inscriptions des adhérents, demandes des entreprises. */
export default function Evenements() {
  const [edition, setEdition] = useState<any | null>(null);
  const { donnees: d, erreur, chargement, recharger } = useChargement(async () => {
    const [evts, insc] = await Promise.all([
      supabase.from('evenements').select('*').order('actif', { ascending: false }).order('debut', { ascending: true, nullsFirst: false }).then(verifier),
      supabase.from('inscriptions_evenement')
        .select('*, adherent:adherents(id, profile:profiles!adherents_profile_id_fkey(prenom, nom, telephone, email))')
        .order('cree_le', { ascending: false }).then(verifier),
    ]);
    return { evts: evts as any[], insc: insc as any[] };
  }, []);

  async function statut(id: string, s: string) {
    await supabase.from('inscriptions_evenement').update({ statut: s }).eq('id', id);
    recharger();
  }

  if (edition) return <EditionEvenement e={edition} fermer={() => { setEdition(null); recharger(); }} />;

  return (
    <Ecran titre="Stages et entreprises" sousTitre="Offres visibles dans l'appli des adhérents" chargement={chargement && !d} erreur={erreur} recharger={recharger}>
      <Bouton titre="← Retour" variante="contour" onPress={() => (router.canGoBack() ? router.back() : router.navigate('/coach/publications'))} style={{ marginBottom: espace.m }} />
      {d ? (
        <>
          <Bouton titre="+ Nouveau stage ou atelier" onPress={() => setEdition({ categorie: 'stage', public_cible: 'adherents', actif: true, programme: [] })} />
          {d.evts.length === 0 ? <Vide>Aucune offre.</Vide> : null}
          {d.evts.map((e) => {
            const lignes = d.insc.filter((i) => i.evenement_id === e.id);
            const inscrits = lignes.filter((i) => !i.entreprise && i.statut !== 'annulee').reduce((s, i) => s + i.personnes, 0);
            return (
              <Carte key={e.id} accent={e.actif ? couleurs.primaire : couleurs.bordure} style={{ marginTop: espace.m }}>
                {e.visuel_url ? <MediaVue url={e.visuel_url} hauteur={130} /> : null}
                <Pressable onPress={() => setEdition(e)}>
                  <Ligne libelle={e.titre} valeur={<Pastille texte={e.actif ? nom(CATEGORIES, e.categorie) : 'Masqué'} couleur={e.actif ? couleurs.jaune : couleurs.texteDoux} />} style={{ marginTop: e.visuel_url ? espace.s : 0 }} />
                  <Texte doux petit>
                    {nom(PUBLICS, e.public_cible)} · {e.debut ? `${dateLongue(e.debut)} à ${heure(e.debut)}` : 'Sur demande'}
                    {e.places ? ` · ${inscrits}/${e.places} places` : inscrits ? ` · ${inscrits} inscrit(s)` : ''} · toucher pour modifier
                  </Texte>
                </Pressable>
                {lignes.map((i) => {
                  const p = i.adherent?.profile;
                  const [lib, coul] = STATUTS[i.statut] ?? [i.statut, couleurs.texteDoux];
                  return (
                    <View key={i.id} style={{ borderTopWidth: 1, borderTopColor: couleurs.bordure, marginTop: espace.s, paddingTop: espace.s }}>
                      <Ligne libelle={i.entreprise ? `🏢 ${i.entreprise}` : `${p?.prenom ?? ''} ${p?.nom ?? ''}`} valeur={<Pastille texte={lib} couleur={coul} />} />
                      <Texte doux petit>
                        {i.personnes} pers. · le {dateCourte(i.cree_le)}
                        {i.entreprise ? ` · transmis par ${p?.prenom ?? ''} ${p?.nom ?? ''}` : ''}
                        {i.contact ? ` · contact ${i.contact}` : ''}{i.date_souhaitee ? ` · date souhaitée ${i.date_souhaitee}` : ''}
                      </Texte>
                      {i.message ? <Texte petit>« {i.message} »</Texte> : null}
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espace.s, marginTop: 4 }}>
                        {(i.telephone || p?.telephone) ? <Lien t="Appeler" on={() => Linking.openURL(`tel:${(i.telephone || p.telephone).replace(/\s/g, '')}`)} /> : null}
                        {(i.email || p?.email) ? <Lien t="E-mail" on={() => Linking.openURL(`mailto:${i.email || p.email}?subject=${encodeURIComponent(e.titre)}`)} /> : null}
                        {i.statut === 'nouvelle' ? <Lien t="Confirmer" on={() => statut(i.id, 'confirmee')} /> : null}
                        {i.statut !== 'traitee' && i.statut !== 'annulee' ? <Lien t="Traité" on={() => statut(i.id, 'traitee')} /> : null}
                        {i.statut !== 'annulee' ? <Lien t="Annuler" on={() => statut(i.id, 'annulee')} rouge /> : null}
                      </View>
                    </View>
                  );
                })}
              </Carte>
            );
          })}
        </>
      ) : null}
    </Ecran>
  );
}

function Lien({ t, on, rouge }: { t: string; on: () => void; rouge?: boolean }) {
  return (
    <Pressable onPress={on} style={{ paddingVertical: 4, paddingHorizontal: 2 }}>
      <Texte petit style={{ color: rouge ? couleurs.rouge : couleurs.primaire, textDecorationLine: 'underline' }}>{t}</Texte>
    </Pressable>
  );
}

/** « 9h00 | Accueil | Présentation de la journée » : une ligne par étape du programme. */
const programmeVersTexte = (p: any[]) => (p ?? []).map((x) => [x.heure, x.titre, x.detail].filter((v) => v != null && v !== '').join(' | ')).join('\n');
const texteVersProgramme = (t: string) => t.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
  const [a, b, c] = l.split('|').map((x) => x.trim());
  return b === undefined ? { heure: '', titre: a, detail: '' } : { heure: a, titre: b, detail: c ?? '' };
});

function EditionEvenement({ e, fermer }: { e: any; fermer: () => void }) {
  const [f, setF] = useState({
    titre: e.titre ?? '', categorie: e.categorie ?? 'stage', public_cible: e.public_cible ?? 'adherents', accroche: e.accroche ?? '',
    description: e.description ?? '', programme: programmeVersTexte(e.programme), jour: jourFr(e.debut), hDebut: heureFr(e.debut), hFin: heureFr(e.fin),
    lieu: e.lieu ?? '', places: e.places ? String(e.places) : '', prix: e.prix_texte ?? '', visuel: e.visuel_url ?? '', actif: e.actif !== false,
  });
  const [envoi, setEnvoi] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const maj = (k: string) => (v: any) => setF({ ...f, [k]: v });

  async function enregistrer() {
    if (!f.titre.trim()) return setMessage('Le titre est obligatoire.');
    let debut: Date | null = null, fin: Date | null = null;
    if (f.jour.trim()) {
      debut = lireDateHeure(f.jour, f.hDebut || '9:00');
      fin = f.hFin.trim() ? lireDateHeure(f.jour, f.hFin) : null;
      if (!debut) return setMessage('Date au format JJ/MM/AAAA et heure au format 9:00.');
      if (f.hFin.trim() && !fin) return setMessage('Heure de fin au format 17:30.');
    }
    const places = f.places.trim() ? Number(f.places) : null;
    if (places != null && (!Number.isInteger(places) || places < 1)) return setMessage('Nombre de places invalide.');
    const v = {
      titre: f.titre.trim(), categorie: f.categorie, public_cible: f.public_cible, accroche: f.accroche.trim() || null,
      description: f.description.trim() || null, programme: texteVersProgramme(f.programme), debut: debut?.toISOString() ?? null, fin: fin?.toISOString() ?? null,
      lieu: f.lieu.trim() || null, places, prix_texte: f.prix.trim() || null, visuel_url: f.visuel || null, actif: f.actif,
    };
    setEnvoi(true);
    const { error } = e.id ? await supabase.from('evenements').update(v).eq('id', e.id) : await supabase.from('evenements').insert(v);
    setEnvoi(false);
    if (error) return setMessage(error.message);
    fermer();
  }
  async function supprimer() {
    const { error } = await supabase.from('evenements').delete().eq('id', e.id);
    if (error) return setMessage(error.message);
    fermer();
  }

  return (
    <Ecran titre={e.id ? 'Modifier l\'offre' : 'Nouvelle offre'} sousTitre="Stage, atelier, team building ou événement">
      <Champ libelle="Titre *" valeur={f.titre} onChange={maj('titre')} placeholder="ex. Stage boxe et récupération" />
      <Choix libelle="Type" options={CATEGORIES} valeur={f.categorie} onChange={maj('categorie')} />
      <Choix libelle="Pour qui ?" options={PUBLICS} valeur={f.public_cible} onChange={maj('public_cible')} />
      <Champ libelle="Accroche (une phrase)" valeur={f.accroche} onChange={maj('accroche')} />
      <SousTitre>Visuel</SousTitre>
      <ChoixVisuel url={f.visuel} onChange={maj('visuel')} dossier="stages" />
      <ZoneTexte libelle="Description" valeur={f.description} onChange={maj('description')} />
      <ZoneTexte libelle="Programme : une ligne par étape, « heure | titre | détail »" valeur={f.programme} onChange={maj('programme')}
        placeholder={'9h00 | Accueil | Café et présentation\n10h00 | Atelier boxe | Initiation'} />
      <Texte doux petit style={{ marginBottom: espace.s }}>Laissez la date vide pour une offre « sur demande » (entreprises).</Texte>
      <View style={{ flexDirection: 'row', gap: espace.s }}>
        <Champ libelle="Date" valeur={f.jour} onChange={maj('jour')} placeholder="JJ/MM/AAAA" style={{ flex: 2 }} />
        <Champ libelle="Début" valeur={f.hDebut} onChange={maj('hDebut')} placeholder="9:00" style={{ flex: 1 }} />
        <Champ libelle="Fin" valeur={f.hFin} onChange={maj('hFin')} placeholder="17:30" style={{ flex: 1 }} />
      </View>
      <Champ libelle="Lieu" valeur={f.lieu} onChange={maj('lieu')} />
      <View style={{ flexDirection: 'row', gap: espace.s }}>
        <Champ libelle="Places (vide : illimité)" valeur={f.places} onChange={maj('places')} clavier="numeric" style={{ flex: 1 }} />
        <Champ libelle="Prix" valeur={f.prix} onChange={maj('prix')} placeholder="45 € ou Sur devis" style={{ flex: 1 }} />
      </View>
      <Choix libelle="Affichage" options={[['oui', 'En ligne'], ['non', 'Masqué']]} valeur={f.actif ? 'oui' : 'non'} onChange={(v) => maj('actif')(v === 'oui')} />
      <ActionsEdition envoi={envoi} enregistrer={enregistrer} fermer={fermer} supprimer={e.id ? supprimer : undefined} message={message} />
    </Ecran>
  );
}
