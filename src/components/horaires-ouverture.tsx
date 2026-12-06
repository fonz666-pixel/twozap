import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Bouton, Carte, Champ, Choix, SousTitre, Texte } from '@/components/ui';
import { lireReglages, useChargement, verifier } from '@/lib/donnees';
import { supabase } from '@/lib/supabase';
import { couleurs, espace } from '@/theme';

const JOURS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
const hm = (t: string) => { const [h, m] = t.slice(0, 5).split(':'); return `${Number(h)}h${m === '00' ? '' : m}`; };
const lireHeure = (s: string) => { const m = s.trim().match(/^(\d{1,2})\s*[:hH]\s*(\d{2})?$/); return m && Number(m[1]) < 24 ? `${m[1].padStart(2, '0')}:${m[2] ?? '00'}` : null; };

type Ligne = { jour: number; ouvert: boolean; debut: string; fin: string; coach_id: string | null; coach2_id: string | null; places: number | null };

/**
 * Horaires d'ouverture de la semaine : chaque jour ouvert l'est automatiquement à la réservation
 * (créneaux d'une heure), plusieurs semaines à l'avance. Un jour férié ou de congé se ferme dans le planning.
 */
export function HorairesOuverture({ coachs }: { coachs: { id: string; prenom: string }[] }) {
  const { donnees: d, recharger } = useChargement(async () => {
    const [lignes, fermes, reglages] = await Promise.all([
      supabase.from('horaires_ouverture').select('*').order('jour').then(verifier),
      supabase.from('journees_fermees').select('jour, motif').gte('jour', new Date().toLocaleDateString('fr-CA', { timeZone: 'Europe/Paris' })).order('jour').then(verifier),
      lireReglages(),
    ]);
    return { lignes: lignes as Ligne[], fermes: fermes as any[], reglages };
  }, []);
  const [edition, setEdition] = useState<{ jour: number; debut: string; fin: string; coach: string; coach2: string; places: string } | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);
  const [envoi, setEnvoi] = useState(false);

  const prenom = (id: string | null) => coachs.find((c) => c.id === id)?.prenom;
  const placesDefaut = (deux: boolean) => Number(d?.reglages?.[deux ? 'places_2_coachs' : 'places_1_coach']) || (deux ? 6 : 4);
  const semaines = Number(d?.reglages?.ouverture_semaines) || 3;

  async function appliquer(maj: PromiseLike<{ error: any }>) {
    setEnvoi(true); setMessage(null);
    const { error } = await maj;
    if (error) { setEnvoi(false); return setMessage({ ok: false, texte: error.message }); }
    const r = await supabase.rpc('appliquer_horaires');
    setEnvoi(false);
    if (r.error) return setMessage({ ok: false, texte: r.error.message });
    setMessage({ ok: true, texte: r.data ? `Enregistré : ${r.data} créneau${r.data > 1 ? 'x' : ''} d'une heure ouvert${r.data > 1 ? 's' : ''} à la réservation.`
      : 'Enregistré. Les jours déjà ouverts gardent leurs réglages : modifiez-les dans le planning si besoin.' });
    setEdition(null); recharger();
  }

  function enregistrer() {
    if (!edition) return;
    const debut = lireHeure(edition.debut), fin = lireHeure(edition.fin);
    if (!debut || !fin || fin <= debut) return setMessage({ ok: false, texte: 'Heures au format 7:30 et 19:00, la fermeture après l\'ouverture.' });
    appliquer(supabase.from('horaires_ouverture').update({ debut, fin, coach_id: edition.coach || null, coach2_id: edition.coach2 || null,
      places: edition.places.trim() ? Math.max(1, Number(edition.places) || 1) : null, modifie_le: new Date().toISOString() }).eq('jour', edition.jour));
  }

  return (
    <>
      <SousTitre>Horaires d'ouverture</SousTitre>
      <Carte>
        <Texte doux petit style={{ marginBottom: espace.m }}>
          Chaque jour ouvert est mis automatiquement en réservation, {semaines} semaines à l'avance (un créneau par heure). Rien à faire chaque semaine.
          Pour un jour férié ou des congés : Planning, vue Jour, « Fermer ce jour ».
        </Texte>
        {(d?.lignes ?? []).map((l) => {
          const places = l.places ?? placesDefaut(!!l.coach2_id);
          return (
            <View key={l.jour} style={{ paddingVertical: 10, borderTopWidth: l.jour > 1 ? 1 : 0, borderTopColor: couleurs.bordure }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: espace.s }}>
                <Texte gras style={{ width: 92 }}>{JOURS[l.jour - 1]}</Texte>
                <Texte style={{ flex: 1, color: l.ouvert ? couleurs.texte : couleurs.texteDoux }}>
                  {l.ouvert ? `${hm(l.debut)}–${hm(l.fin)} · ${[prenom(l.coach_id), prenom(l.coach2_id)].filter(Boolean).join(' + ') || 'coach ?'} · ${places} places` : 'Fermé'}
                </Texte>
                {l.ouvert ? (
                  <Pressable onPress={() => setEdition({ jour: l.jour, debut: hm(l.debut).replace('h', ':').replace(/:$/, ':00'), fin: hm(l.fin).replace('h', ':').replace(/:$/, ':00'),
                    coach: l.coach_id ?? '', coach2: l.coach2_id ?? '', places: l.places ? String(l.places) : '' })} hitSlop={8}>
                    <Texte petit style={{ color: couleurs.primaire }}>Modifier</Texte>
                  </Pressable>
                ) : null}
                <Pressable disabled={envoi} hitSlop={8}
                  onPress={() => appliquer(supabase.from('horaires_ouverture').update({ ouvert: !l.ouvert, modifie_le: new Date().toISOString() }).eq('jour', l.jour))}>
                  <Texte petit style={{ color: l.ouvert ? couleurs.rouge : couleurs.vert }}>{l.ouvert ? 'Fermer' : 'Ouvrir'}</Texte>
                </Pressable>
              </View>
              {edition?.jour === l.jour ? (
                <View style={{ marginTop: espace.s }}>
                  <View style={{ flexDirection: 'row', gap: espace.m }}>
                    <Champ libelle="Ouverture" placeholder="7:30" valeur={edition.debut} onChange={(v) => setEdition({ ...edition, debut: v })} style={{ flex: 1 }} />
                    <Champ libelle="Fermeture" placeholder="19:00" valeur={edition.fin} onChange={(v) => setEdition({ ...edition, fin: v })} style={{ flex: 1 }} />
                  </View>
                  <Choix libelle="Coach" valeur={edition.coach} onChange={(v) => setEdition({ ...edition, coach: v })}
                    options={coachs.map((c) => [c.id, c.prenom] as [string, string])} />
                  <Choix libelle="Deuxième coach" valeur={edition.coach2} onChange={(v) => setEdition({ ...edition, coach2: v })}
                    options={[['', 'Aucun'], ...coachs.filter((c) => c.id !== edition.coach).map((c) => [c.id, c.prenom] as [string, string])]} />
                  <Champ libelle="Places par heure" placeholder={`${placesDefaut(!!edition.coach2)} (automatique)`} valeur={edition.places}
                    onChange={(v) => setEdition({ ...edition, places: v })} clavier="numeric" />
                  <View style={{ flexDirection: 'row', gap: espace.s }}>
                    <Bouton titre="Enregistrer" onPress={enregistrer} desactive={envoi} style={{ flex: 1 }} />
                    <Bouton titre="Annuler" variante="contour" onPress={() => setEdition(null)} style={{ flex: 1 }} />
                  </View>
                </View>
              ) : null}
            </View>
          );
        })}
        {message ? <Texte style={{ marginTop: espace.s, color: message.ok ? couleurs.vert : couleurs.rouge }}>{message.texte}</Texte> : null}
      </Carte>

      {d?.fermes.length ? (
        <Carte>
          <Texte gras>Jours fermés à venir</Texte>
          {d.fermes.map((f) => (
            <View key={f.jour} style={{ flexDirection: 'row', alignItems: 'center', marginTop: 6 }}>
              <Texte style={{ flex: 1 }}>
                {new Date(`${f.jour}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}{f.motif ? ` · ${f.motif}` : ''}
              </Texte>
              <Pressable disabled={envoi} onPress={() => appliquer(supabase.from('journees_fermees').delete().eq('jour', f.jour))}>
                <Texte petit style={{ color: couleurs.vert }}>Rouvrir</Texte>
              </Pressable>
            </View>
          ))}
        </Carte>
      ) : null}
    </>
  );
}
