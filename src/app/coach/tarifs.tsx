import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Bouton, Carte, Champ, Choix, Ecran, Pastille, SousTitre, Texte } from '@/components/ui';
import { useChargement, verifier } from '@/lib/donnees';
import { supabase } from '@/lib/supabase';
import { couleurs, espace } from '@/theme';

type Offre = { id?: string; nom: string; type: 'carnet' | 'test' | 'carte_cadeau'; nb_seances: number; prix_cents: number;
  avantages: string | null; reserve_nouveaux: boolean; actif: boolean; ordre: number };
const TYPES: [Offre['type'], string][] = [['carnet', 'Carnet de séances'], ['test', 'Test / prestation'], ['carte_cadeau', 'Carte cadeau']];
const euros = (c: number) => `${(c / 100).toLocaleString('fr-FR', { minimumFractionDigits: c % 100 ? 2 : 0 })} €`;

/** Tarifs : les coachs modifient les carnets, tests et cartes cadeaux vendus (prix, nombre de séances, avantages, visibilité). */
export default function Tarifs() {
  const { donnees, erreur, chargement, recharger } = useChargement(async () =>
    (await supabase.from('packages').select('*').order('ordre').then(verifier)) as Offre[], []);
  const [nouvelle, setNouvelle] = useState(false);

  async function deplacer(liste: Offre[], i: number, sens: number) {
    const j = i + sens; if (j < 0 || j >= liste.length) return;
    await Promise.all([
      supabase.from('packages').update({ ordre: liste[j].ordre }).eq('id', liste[i].id!),
      supabase.from('packages').update({ ordre: liste[i].ordre }).eq('id', liste[j].id!),
    ]);
    recharger();
  }

  return (
    <Ecran titre="Tarifs" sousTitre="Carnets, tests et cartes cadeaux vendus" chargement={chargement && !donnees} erreur={erreur} recharger={recharger}>
      <Bouton titre="← Retour" variante="contour" onPress={() => (router.canGoBack() ? router.back() : router.navigate('/coach/reglages'))} style={{ marginBottom: espace.m }} />
      <Texte doux petit style={{ marginBottom: espace.m }}>
        Un changement de prix vaut pour les prochains achats ; les carnets déjà achetés gardent leur prix. Une offre masquée n'est plus proposée dans la boutique.
      </Texte>
      {donnees ? (
        <>
          {donnees.map((o, i) => (
            <LigneOffre key={o.id} o={o} recharger={recharger}
              monter={i > 0 ? () => deplacer(donnees, i, -1) : undefined} descendre={i < donnees.length - 1 ? () => deplacer(donnees, i, 1) : undefined} />
          ))}
          {nouvelle ? (
            <LigneOffre ouverte recharger={() => { setNouvelle(false); recharger(); }} annuler={() => setNouvelle(false)}
              o={{ nom: '', type: 'carnet', nb_seances: 10, prix_cents: 0, avantages: null, reserve_nouveaux: false, actif: true,
                ordre: Math.max(0, ...donnees.map((x) => x.ordre)) + 1 }} />
          ) : (
            <Bouton titre="+ Nouvelle offre" onPress={() => setNouvelle(true)} style={{ marginTop: espace.s }} />
          )}
        </>
      ) : null}
    </Ecran>
  );
}

function LigneOffre({ o, recharger, ouverte, annuler, monter, descendre }: {
  o: Offre; recharger: () => void; ouverte?: boolean; annuler?: () => void; monter?: () => void; descendre?: () => void;
}) {
  const [edition, setEdition] = useState(!!ouverte);
  const [f, setF] = useState({
    nom: o.nom, type: o.type as string, nb: String(o.nb_seances ?? 0), prix: o.prix_cents ? String(o.prix_cents / 100).replace('.', ',') : '',
    avantages: o.avantages ?? '', nouveaux: o.reserve_nouveaux ? 'oui' : 'non', actif: o.actif ? 'oui' : 'non',
  });
  const [msg, setMsg] = useState<string | null>(null);
  const maj = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });
  const parSeance = o.type === 'carnet' && o.nb_seances ? o.prix_cents / o.nb_seances : null;

  async function enregistrer() {
    setMsg(null);
    const prix = Number(f.prix.replace(',', '.').replace(/[^\d.]/g, ''));
    if (!f.nom.trim()) return setMsg('Donnez un nom à l\'offre.');
    if (!f.prix.trim() || Number.isNaN(prix)) return setMsg('Indiquez un prix en euros.');
    const nb = Math.max(0, Math.round(Number(f.nb) || 0));
    if (f.type === 'carnet' && nb < 1) return setMsg('Un carnet doit compter au moins une séance.');
    const valeurs = { nom: f.nom.trim(), type: f.type, nb_seances: f.type === 'carnet' ? nb : 0, prix_cents: Math.round(prix * 100),
      avantages: f.avantages.trim() || null, reserve_nouveaux: f.nouveaux === 'oui', actif: f.actif === 'oui', ordre: o.ordre };
    const r = o.id ? await supabase.from('packages').update(valeurs).eq('id', o.id) : await supabase.from('packages').insert(valeurs);
    if (r.error) return setMsg(r.error.message);
    setEdition(false); recharger();
  }

  if (!edition) {
    return (
      <Carte accent={o.actif ? couleurs.primaire : couleurs.bordure} style={{ marginBottom: espace.s, opacity: o.actif ? 1 : 0.6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: espace.s }}>
          <View style={{ flex: 1 }}>
            <Texte gras>{o.nom}</Texte>
            <Texte doux petit>
              {TYPES.find((t) => t[0] === o.type)?.[1]}{o.type === 'carnet' ? ` · ${o.nb_seances} séance${o.nb_seances > 1 ? 's' : ''}` : ''}
              {parSeance ? ` · ${euros(Math.round(parSeance))} la séance` : ''}
            </Texte>
            {o.avantages ? <Texte doux petit>{o.avantages}</Texte> : null}
          </View>
          <Texte gras style={{ fontSize: 20, color: couleurs.primaire }}>{euros(o.prix_cents)}</Texte>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: espace.m, marginTop: espace.s }}>
          {!o.actif ? <Pastille texte="Masquée" couleur={couleurs.texteDoux} /> : null}
          {o.reserve_nouveaux ? <Pastille texte="Nouveaux seulement" couleur={couleurs.bleu} /> : null}
          <View style={{ flex: 1 }} />
          {monter ? <Pressable onPress={monter} hitSlop={6}><Texte doux>▲</Texte></Pressable> : null}
          {descendre ? <Pressable onPress={descendre} hitSlop={6}><Texte doux>▼</Texte></Pressable> : null}
          <Pressable onPress={() => setEdition(true)} hitSlop={6}><Texte style={{ color: couleurs.primaire }}>Modifier</Texte></Pressable>
        </View>
      </Carte>
    );
  }
  return (
    <Carte accent={couleurs.primaire} style={{ marginBottom: espace.s }}>
      <SousTitre>{o.id ? 'Modifier l\'offre' : 'Nouvelle offre'}</SousTitre>
      <Champ libelle="Nom" valeur={f.nom} onChange={maj('nom')} placeholder="ex. Carnet 10 séances" />
      <Choix libelle="Type" valeur={f.type} onChange={maj('type')} options={TYPES} />
      <View style={{ flexDirection: 'row', gap: espace.s }}>
        <Champ libelle="Prix" unite="€" valeur={f.prix} onChange={maj('prix')} clavier="decimal-pad" style={{ flex: 1 }} />
        {f.type === 'carnet' ? <Champ libelle="Séances" valeur={f.nb} onChange={maj('nb')} clavier="numeric" style={{ flex: 1 }} /> : null}
      </View>
      <Champ libelle="Avantages (affichés au client)" valeur={f.avantages} onChange={maj('avantages')} placeholder="ex. Tenue EMS offerte" />
      <Choix libelle="Réservé aux nouveaux clients" valeur={f.nouveaux} onChange={maj('nouveaux')} options={[['non', 'Non'], ['oui', 'Oui']]} />
      <Choix libelle="Proposé dans la boutique" valeur={f.actif} onChange={maj('actif')} options={[['oui', 'Oui'], ['non', 'Non, masqué']]} />
      {msg ? <Texte style={{ color: couleurs.rouge, marginBottom: espace.s }}>{msg}</Texte> : null}
      <View style={{ flexDirection: 'row', gap: espace.s }}>
        <Bouton titre="Annuler" variante="contour" onPress={() => (annuler ? annuler() : setEdition(false))} style={{ flex: 1 }} />
        <Bouton titre="Enregistrer" onPress={enregistrer} style={{ flex: 1 }} />
      </View>
    </Carte>
  );
}
