import { router } from 'expo-router';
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
 * Chaque règle est expliquée en une phrase et se modifie sur place.
 */
export default function Reglages() {
  const { donnees: d, erreur, chargement, recharger } = useChargement(async () => {
    const [reglages, etapes, activites, offres] = await Promise.all([
      supabase.from('reglages').select('*').order('ordre', { nullsFirst: false }).order('cle').then(verifier),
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
          <Bouton titre="Tarifs : carnets, tests, cartes cadeaux" onPress={() => router.push('/coach/tarifs')} style={{ marginTop: espace.m }} />
          <Bouton titre="Charte graphique (couleurs, polices, logo)" variante="contour" onPress={() => router.push('/coach/charte')} style={{ marginTop: espace.s }} />
          <ReglagesExpliques reglages={d.reglages} recharger={recharger} />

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

/** Règles groupées (Réservations, Ouverture, Messages…), chacune avec son explication et sa valeur modifiable. */
function ReglagesExpliques({ reglages, recharger }: { reglages: any[]; recharger: () => void }) {
  const [avance, setAvance] = useState(false);
  const groupes = [...new Set(reglages.filter((r) => r.groupe).map((r) => r.groupe as string))];
  const autres = reglages.filter((r) => !r.groupe && r.cle !== 'push_cle_publique');
  const affiche = (v: unknown) => {
    if (Array.isArray(v)) return `${v.length} éléments`;
    if (v && typeof v === 'object') return Object.entries(v).map(([k, x]) => `${k} ${x}`).join(' · ');
    return String(v);
  };
  return (
    <>
      {groupes.map((g) => (
        <View key={g}>
          <SousTitre>{g}</SousTitre>
          <Carte>
            {reglages.filter((r) => r.groupe === g).map((r) => <UnReglage key={r.cle} r={r} recharger={recharger} />)}
          </Carte>
        </View>
      ))}
      <Pressable onPress={() => setAvance(!avance)} style={{ paddingVertical: espace.m }}>
        <Texte doux petit>{avance ? '▾' : '▸'} Réglages avancés (questionnaires, mesures, scores) : en lecture seule</Texte>
      </Pressable>
      {avance ? (
        <Carte>
          {autres.map((r) => <Ligne key={r.cle} libelle={r.libelle} valeur={<Texte doux petit>{affiche(r.valeur)}</Texte>} />)}
        </Carte>
      ) : null}
    </>
  );
}

/** Oui / non (vrai/faux ou 1/0), nombre, heure « 07:30 », ou liste de nombres « 30, 45, 60 ». */
function UnReglage({ r, recharger }: { r: any; recharger: () => void }) {
  const v = r.valeur;
  const oui = typeof v === 'boolean' || r.cle === 'absence_decomptee';
  const liste = Array.isArray(v);
  const versTexte = () => (liste ? (v as number[]).join(', ') : String(v));
  const [texte, setTexte] = useState(versTexte());
  const [etat, setEtat] = useState<{ ok: boolean; t: string } | null>(null);

  async function enregistrer(nouvelle: unknown) {
    setEtat(null);
    const { error } = await supabase.from('reglages').update({ valeur: nouvelle, modifie_le: new Date().toISOString() }).eq('cle', r.cle);
    if (error) return setEtat({ ok: false, t: error.message });
    setEtat({ ok: true, t: 'Enregistré' });
    recharger();
  }
  function valider() {
    const t = texte.trim();
    if (liste) {
      const l = t.split(/[,;\s]+/).filter(Boolean).map(Number);
      if (!l.length || l.some((n) => !Number.isFinite(n) || n <= 0)) return setEtat({ ok: false, t: 'Nombres séparés par des virgules' });
      return enregistrer(l);
    }
    if (typeof v === 'number') {
      const n = Number(t.replace(',', '.'));
      if (!Number.isFinite(n) || n < 0) return setEtat({ ok: false, t: 'Nombre attendu' });
      return enregistrer(n);
    }
    if (/^\d{1,2}:\d{2}$/.test(String(v))) {
      const m = t.replace('h', ':').match(/^(\d{1,2}):(\d{2})$/);
      if (!m) return setEtat({ ok: false, t: 'Heure au format 07:30' });
      return enregistrer(`${m[1].padStart(2, '0')}:${m[2]}`);
    }
    return enregistrer(t);
  }

  const actif = typeof v === 'boolean' ? v : Number(v) === 1;
  return (
    <View style={{ paddingVertical: espace.s, borderBottomWidth: 1, borderBottomColor: couleurs.bordure }}>
      <Texte gras>{r.libelle}</Texte>
      {r.aide ? <Texte doux petit>{r.aide}</Texte> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: espace.s, marginTop: espace.s }}>
        {oui ? (
          ['Oui', 'Non'].map((o) => {
            const choisi = (o === 'Oui') === actif;
            return (
              <Pressable key={o} onPress={() => !choisi && enregistrer(typeof v === 'boolean' ? o === 'Oui' : o === 'Oui' ? 1 : 0)}
                style={{ paddingHorizontal: espace.l, paddingVertical: 6, borderRadius: 999, borderWidth: 1.5,
                  borderColor: choisi ? couleurs.primaire : couleurs.bordure, backgroundColor: choisi ? couleurs.primaireClair : 'transparent' }}>
                <Texte style={{ color: choisi ? couleurs.primaire : couleurs.texte }}>{o}</Texte>
              </Pressable>
            );
          })
        ) : (
          <>
            <TextInput value={texte} onChangeText={setTexte} onSubmitEditing={valider} keyboardType={typeof v === 'number' ? 'numeric' : 'default'}
              style={{ width: liste ? 160 : 90, borderWidth: 1, borderColor: couleurs.bordure, borderRadius: arrondi.s, paddingHorizontal: espace.m, paddingVertical: 6,
                color: couleurs.texte, backgroundColor: couleurs.carteHaute, fontFamily: polices.texte }} />
            {r.unite ? <Texte doux>{r.unite}</Texte> : null}
            {texte.trim() !== versTexte() ? <Bouton titre="OK" onPress={valider} style={{ paddingVertical: 6, paddingHorizontal: espace.m }} /> : null}
          </>
        )}
        {r.hypothese ? <Pastille texte="À valider" couleur={couleurs.orange} /> : null}
        {etat ? <Texte petit style={{ color: etat.ok ? couleurs.vert : couleurs.rouge }}>{etat.t}</Texte> : null}
      </View>
    </View>
  );
}
