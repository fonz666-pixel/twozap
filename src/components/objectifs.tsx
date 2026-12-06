import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Bouton, Carte, Champ, Pastille, SousTitre, Texte } from '@/components/ui';
import { useChargement, verifier } from '@/lib/donnees';
import { dateLongue } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { couleurs, espace } from '@/theme';

type Objectif = {
  id: string; code: string | null; libelle: string; precision: string | null; categorie: string; source: string;
  sens: 'baisse' | 'hausse' | null; unite: string | null; aide: string | null; depart: number | null; cible: number | null;
  actuel: number | null; pct: number | null; principal: boolean; atteint_le: string | null;
};
type TypeObjectif = { code: string; libelle: string; categorie: string; source: string; aide: string | null; ordre: number };

const nb = (x: number | null) => (x == null ? '—' : String(Math.round(x * 10) / 10).replace('.', ','));
const COULEUR: Record<string, string> = { Silhouette: couleurs.primaire, 'Forme physique': couleurs.bleu, 'Bien-être': couleurs.vert, Personnel: couleurs.jaune };

/**
 * Objectifs à cocher : l'adhérent (ou son coach) choisit dans une liste, la cible est proposée,
 * et la progression se met à jour toute seule avec les bilans, les tests, les séances et les bilans de la semaine.
 */
export function Objectifs({ adherentId, pour, onChange }: { adherentId: string; pour: 'adherent' | 'coach'; onChange?: () => void }) {
  const [choix, setChoix] = useState(false);
  const { donnees: d, recharger } = useChargement(async () => {
    const [liste, types] = await Promise.all([
      supabase.rpc('objectifs', { p_adherent: adherentId }).then(verifier),
      supabase.from('objectifs_types').select('code, libelle, categorie, source, aide, ordre').order('ordre').then(verifier),
    ]);
    return { liste: liste as Objectif[], types: types as TypeObjectif[] };
  }, [adherentId]);
  const maj = () => { recharger(); onChange?.(); };
  if (!d) return null;
  const enCours = d.liste.filter((o) => !o.atteint_le);
  const atteints = d.liste.filter((o) => o.atteint_le);

  return (
    <>
      <SousTitre>{pour === 'coach' ? 'Objectifs' : 'Mes objectifs'}</SousTitre>
      {d.liste.length === 0 && !choix ? (
        <Carte accent={couleurs.primaire} style={{ marginBottom: espace.s }}>
          <Texte gras>{pour === 'coach' ? 'Aucun objectif choisi.' : 'Qu\'aimeriez-vous changer ?'}</Texte>
          <Texte doux petit>Cochez un ou plusieurs objectifs : vos progrès seront suivis automatiquement à chaque bilan.</Texte>
        </Carte>
      ) : null}
      {enCours.map((o) => <LigneObjectif key={o.id} o={o} maj={maj} />)}
      {atteints.length ? (
        <>
          <Texte doux petit style={{ marginTop: espace.s, marginBottom: 4 }}>ATTEINTS 🎉</Texte>
          {atteints.map((o) => <LigneObjectif key={o.id} o={o} maj={maj} />)}
        </>
      ) : null}
      {choix ? (
        <Choisir adherentId={adherentId} types={d.types} dejaPris={new Set(enCours.map((o) => o.code).filter(Boolean) as string[])}
          fermer={() => setChoix(false)} maj={maj} />
      ) : (
        <Bouton titre={d.liste.length ? '+ Ajouter un objectif' : 'Choisir mes objectifs'} variante={d.liste.length ? 'contour' : 'plein'}
          onPress={() => setChoix(true)} style={{ marginBottom: espace.m }} />
      )}
    </>
  );
}

function LigneObjectif({ o, maj }: { o: Objectif; maj: () => void }) {
  const [edition, setEdition] = useState(false);
  const [cible, setCible] = useState(o.cible == null ? '' : nb(o.cible));
  const mesurable = o.source !== 'manuel';
  const couleur = COULEUR[o.categorie] ?? couleurs.primaire;

  async function cocher() {
    await supabase.from('adherent_objectifs').update({ atteint_le: o.atteint_le ? null : new Date().toISOString() }).eq('id', o.id).then(verifier);
    maj();
  }
  async function enregistrer() {
    const v = Number(cible.replace(',', '.'));
    await supabase.from('adherent_objectifs').update({ cible: cible.trim() && !Number.isNaN(v) ? v : null }).eq('id', o.id).then(verifier);
    setEdition(false); maj();
  }
  async function retirer() {
    await supabase.from('adherent_objectifs').delete().eq('id', o.id).then(verifier);
    maj();
  }

  return (
    <Carte accent={o.atteint_le ? couleurs.vert : couleur} style={{ marginBottom: espace.s }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: espace.s }}>
        <Pressable onPress={mesurable && !o.atteint_le ? undefined : cocher} hitSlop={8}
          style={{ width: 26, height: 26, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center',
            borderColor: o.atteint_le ? couleurs.vert : couleurs.bordure, backgroundColor: o.atteint_le ? couleurs.vert : 'transparent' }}>
          {o.atteint_le ? <Texte gras style={{ color: couleurs.fond }}>✓</Texte> : null}
        </Pressable>
        <View style={{ flex: 1 }}>
          <Texte gras>{o.libelle}{o.principal && !o.atteint_le ? '  ★' : ''}</Texte>
          {o.precision ? <Texte doux petit>{o.precision}</Texte> : null}
        </View>
        <Pastille texte={o.categorie} couleur={couleur} />
      </View>

      {mesurable && o.cible != null && o.actuel != null && !o.atteint_le ? (
        <View style={{ marginTop: espace.s }}>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: couleurs.piste, overflow: 'hidden' }}>
            <View style={{ width: `${o.pct ?? 0}%`, height: 8, backgroundColor: couleur }} />
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
            <Texte doux petit>Départ {nb(o.depart)}</Texte>
            <Texte petit gras>Aujourd'hui {nb(o.actuel)} {o.unite}</Texte>
            <Texte doux petit>Cible {nb(o.cible)}</Texte>
          </View>
        </View>
      ) : null}
      {mesurable && (o.cible == null || o.actuel == null) && !o.atteint_le ? (
        <Texte doux petit style={{ marginTop: 4 }}>
          {o.actuel == null
            ? `${o.aide ?? 'Mesuré au prochain bilan'} : le suivi commence dès la première mesure${o.cible != null ? ` (cible ${nb(o.cible)} ${o.unite ?? ''})` : ''}.`
            : `Aujourd'hui : ${nb(o.actuel)} ${o.unite ?? ''}. Fixez une cible.`}
        </Texte>
      ) : null}
      {!mesurable && !o.atteint_le ? <Texte doux petit style={{ marginTop: 4 }}>Cochez la case quand c'est atteint.</Texte> : null}
      {o.atteint_le ? <Texte petit style={{ marginTop: 4, color: couleurs.vert }}>Atteint le {dateLongue(o.atteint_le)}</Texte> : null}

      {edition ? (
        <View style={{ flexDirection: 'row', gap: espace.s, alignItems: 'flex-end', marginTop: espace.s }}>
          <Champ libelle={`Cible${o.unite ? ` (${o.unite})` : ''}`} valeur={cible} onChange={setCible} clavier="numeric" style={{ flex: 1 }} />
          <Bouton titre="OK" onPress={enregistrer} style={{ marginBottom: espace.m }} />
        </View>
      ) : (
        <View style={{ flexDirection: 'row', gap: espace.l, marginTop: espace.s }}>
          {mesurable && !o.atteint_le ? <Pressable onPress={() => setEdition(true)}><Texte petit style={{ color: couleurs.primaire }}>Modifier la cible</Texte></Pressable> : null}
          <Pressable onPress={retirer}><Texte petit doux>Retirer</Texte></Pressable>
        </View>
      )}
    </Carte>
  );
}

function Choisir({ adherentId, types, dejaPris, fermer, maj }: {
  adherentId: string; types: TypeObjectif[]; dejaPris: Set<string>; fermer: () => void; maj: () => void;
}) {
  const [coches, setCoches] = useState<Set<string>>(new Set());
  const [libre, setLibre] = useState('');
  const [precision, setPrecision] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const categories = [...new Set(types.map((t) => t.categorie))];
  const basculer = (c: string) => { const n = new Set(coches); n.has(c) ? n.delete(c) : n.add(c); setCoches(n); };
  const total = coches.size + (libre.trim() ? 1 : 0);

  async function ajouter() {
    setEnvoi(true); setErreur(null);
    try {
      for (const code of coches) {
        await supabase.rpc('objectif_ajouter', { p_adherent: adherentId, p_code: code, p_precision: code === 'evenement' ? precision || null : null }).then(verifier);
      }
      if (libre.trim()) await supabase.rpc('objectif_ajouter', { p_adherent: adherentId, p_code: null, p_libelle: libre.trim() }).then(verifier);
      fermer(); maj();
    } catch (e: any) { setErreur(e.message ?? String(e)); }
    setEnvoi(false);
  }

  return (
    <Carte style={{ marginBottom: espace.m }}>
      <Texte gras>Cochez vos objectifs</Texte>
      <Texte doux petit>La cible est proposée d'après votre dernier bilan ; vous pourrez la modifier.</Texte>
      {categories.map((c) => (
        <View key={c} style={{ marginTop: espace.m }}>
          <Texte petit style={{ color: COULEUR[c] ?? couleurs.primaire, marginBottom: 4 }}>{c.toUpperCase()}</Texte>
          {types.filter((t) => t.categorie === c).map((t) => {
            const pris = dejaPris.has(t.code); const oui = coches.has(t.code) || pris;
            return (
              <Pressable key={t.code} disabled={pris} onPress={() => basculer(t.code)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: espace.s, paddingVertical: 7, opacity: pris ? 0.5 : 1 }}>
                <View style={{ width: 22, height: 22, borderRadius: 5, borderWidth: 2, alignItems: 'center', justifyContent: 'center',
                  borderColor: oui ? couleurs.primaire : couleurs.bordure, backgroundColor: oui ? couleurs.primaire : 'transparent' }}>
                  {oui ? <Texte gras style={{ color: couleurs.surPrimaire, fontSize: 13 }}>✓</Texte> : null}
                </View>
                <View style={{ flex: 1 }}>
                  <Texte>{t.libelle}{pris ? ' (déjà choisi)' : ''}</Texte>
                  {t.aide ? <Texte doux petit>{t.aide}</Texte> : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
      {coches.has('evenement') ? (
        <Champ libelle="Quelle course ou quel événement ?" valeur={precision} onChange={setPrecision} placeholder="ex. semi-marathon de Bordeaux, avril" />
      ) : null}
      <View style={{ marginTop: espace.m }}>
        <Champ libelle="Un autre objectif, avec vos mots" valeur={libre} onChange={setLibre} placeholder="ex. porter mes petits-enfants sans douleur" />
      </View>
      {erreur ? <Texte style={{ color: couleurs.rouge }}>{erreur}</Texte> : null}
      <View style={{ flexDirection: 'row', gap: espace.s }}>
        <Bouton titre="Annuler" variante="contour" onPress={fermer} style={{ flex: 1 }} />
        <Bouton titre={total ? `Ajouter (${total})` : 'Ajouter'} onPress={ajouter} desactive={!total || envoi} style={{ flex: 1 }} />
      </View>
    </Carte>
  );
}
