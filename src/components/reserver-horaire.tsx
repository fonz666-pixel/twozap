import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { Bouton, Carte, SousTitre, Texte } from '@/components/ui';
import { dateLongue, heure } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { arrondi, couleurs, espace, polices } from '@/theme';

export type CreneauOuvert = { id: string; debut: string; fin: string; capacite: number; places_restantes: number; ouvert: boolean; coach: string | null };
export type Seance = { id: string; nom: string; duree_min: number; compte_place: boolean };

const PAS = 30 * 60000;
/** « 9h », « 9h30 » (heure de Paris). */
const hm = (d: string | Date) => {
  const [h, m] = new Date(d).toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' }).split(':');
  return `${Number(h)}h${m === '00' ? '' : m}`;
};
const libDuree = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60}` : ''}`);
const jourDe = (d: string | Date) => new Date(d).toLocaleDateString('fr-CA', { timeZone: 'Europe/Paris' });

function Puce({ actif, desactive, onPress, haut, bas, couleurBas }: {
  actif: boolean; desactive?: boolean; onPress: () => void; haut: string; bas?: string; couleurBas?: string;
}) {
  return (
    <Pressable onPress={onPress} disabled={desactive}
      style={{ minWidth: 72, paddingHorizontal: 12, paddingVertical: 8, borderRadius: arrondi.m, alignItems: 'center', opacity: desactive ? 0.35 : 1,
        borderWidth: 1.5, borderColor: actif ? couleurs.primaire : couleurs.bordure, backgroundColor: actif ? couleurs.primaireClair : couleurs.carte }}>
      <Text style={{ fontFamily: actif ? polices.gras : polices.moyen, color: couleurs.texte, fontSize: 14 }}>{haut}</Text>
      {bas ? <Text style={{ fontFamily: polices.texte, color: couleurs.texteDoux, fontSize: 11, marginTop: 1, ...(couleurBas ? { color: couleurBas } : {}) }}>{bas}</Text> : null}
    </Pressable>
  );
}

/**
 * Réserver en trois choix : le jour, l'heure (avec la durée), puis la séance.
 * Les places affichées sont celles qui restent sur toute la durée choisie ; la cryo ne prend pas de place.
 */
export function ReserverHoraire({ creneaux, seances, durees, onFait }: {
  creneaux: CreneauOuvert[]; seances: Seance[]; durees: number[]; onFait: (message: string) => void;
}) {
  const jours = useMemo(() => {
    const l: string[] = [];
    const d = new Date();
    for (let i = 0; i < 14; i++) { l.push(jourDe(d)); d.setDate(d.getDate() + 1); }
    return l;
  }, []);
  const parJour = useMemo(() => {
    const m = new Map<string, CreneauOuvert[]>();
    for (const c of creneaux) m.set(jourDe(c.debut), [...(m.get(jourDe(c.debut)) ?? []), c]);
    return m;
  }, [creneaux]);

  const [jour, setJour] = useState<string>(() => jours.find((j) => parJour.has(j)) ?? jours[0]);
  const [duree, setDuree] = useState<number>(60);
  const [debut, setDebut] = useState<string | null>(null);
  const [seance, setSeance] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; texte: string; attente?: boolean } | null>(null);
  const [envoi, setEnvoi] = useState(false);

  const duJour = (parJour.get(jour) ?? []).slice().sort((a, b) => a.debut.localeCompare(b.debut));
  const choisie = seances.find((s) => s.id === seance);
  const sansPlace = choisie && !choisie.compte_place;
  const dureeEff = sansPlace ? choisie!.duree_min : duree;

  /** Places restantes pour [t, t + durée] : le minimum des créneaux traversés ; null si le club est fermé sur une partie. */
  function places(t: number, d: number): number | null {
    let min = Infinity;
    for (let x = t; x < t + d * 60000; x += 15 * 60000) {
      const c = duJour.find((k) => new Date(k.debut).getTime() <= x && new Date(k.fin).getTime() > x);
      if (!c || !c.ouvert) return null;
      min = Math.min(min, c.places_restantes);
    }
    return min;
  }
  const maintenant = Date.now();
  const debuts: number[] = [];
  for (const c of duJour) {
    for (let t = new Date(c.debut).getTime(); t < new Date(c.fin).getTime(); t += PAS) if (t > maintenant && !debuts.includes(t)) debuts.push(t);
  }
  debuts.sort((a, b) => a - b);

  async function reserver(attente = false) {
    if (!debut || !seance) return;
    setEnvoi(true); setMessage(null);
    const args = { p_debut: debut, p_duree: dureeEff, p_activity: seance };
    const { data, error } = await supabase.rpc(attente ? 'attente_horaire' : 'reserver_horaire', args);
    setEnvoi(false);
    if (error) return setMessage({ ok: false, texte: error.message });
    if (attente) {
      setMessage(null);
      return onFait(`Vous êtes ${data === 1 ? '1er' : `${data}e`} sur la liste d'attente pour ${heure(debut)}. Si une place se libère, vous êtes inscrit automatiquement et prévenu.`);
    }
    if (data?.complet) {
      return setMessage({ ok: false, attente: true, texte: `Le créneau de ${heure(data.heure)} vient d'être complet.` });
    }
    const fin = new Date(new Date(debut).getTime() + dureeEff * 60000);
    setDebut(null); setSeance(null);
    onFait(`${choisie?.nom} réservé le ${dateLongue(debut)}, de ${heure(debut)} à ${heure(fin)}${data?.offerte ? ' : offert par vos avantages.' : '.'}`);
  }

  // Autres heures libres le même jour, si l'horaire choisi est complet.
  const suggestions = debut && !sansPlace && (places(new Date(debut).getTime(), dureeEff) ?? 0) <= 0
    ? debuts.filter((t) => (places(t, dureeEff) ?? 0) > 0).sort((a, b) => Math.abs(a - new Date(debut).getTime()) - Math.abs(b - new Date(debut).getTime())).slice(0, 3)
    : [];

  return (
    <>
      <SousTitre>Réserver</SousTitre>
      <Carte>
        <Texte petit gras style={{ color: couleurs.texteDoux, marginBottom: espace.s }}>1. LE JOUR</Texte>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: espace.s, paddingBottom: 4 }}>
          {jours.map((j) => {
            const d = new Date(`${j}T12:00:00`);
            const ouvert = parJour.has(j);
            return (
              <Puce key={j} actif={j === jour} desactive={!ouvert} onPress={() => { setJour(j); setDebut(null); setMessage(null); }}
                haut={`${d.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '')} ${d.getDate()}`}
                bas={ouvert ? d.toLocaleDateString('fr-FR', { month: 'short' }).replace('.', '') : 'fermé'} />
            );
          })}
        </ScrollView>

        <Texte petit gras style={{ color: couleurs.texteDoux, marginTop: espace.l, marginBottom: espace.s }}>2. L'HEURE ET LA DURÉE</Texte>
        {!sansPlace ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espace.s, marginBottom: espace.m }}>
            {durees.map((m) => (
              <Puce key={m} actif={m === duree} onPress={() => { setDuree(m); setMessage(null); }} haut={libDuree(m)} />
            ))}
          </View>
        ) : <Texte doux petit style={{ marginBottom: espace.s }}>{choisie!.nom} : {choisie!.duree_min} min, sans limite de places.</Texte>}
        {debuts.length === 0 ? <Texte doux>Pas de créneau ouvert ce jour-là.</Texte> : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espace.s }}>
            {debuts.map((t) => {
              const p = places(t, dureeEff);
              const iso = new Date(t).toISOString();
              const libre = sansPlace ? p !== null : (p ?? 0) > 0;
              return (
                <Puce key={t} actif={debut === iso} desactive={p === null} onPress={() => { setDebut(iso); setMessage(null); }}
                  haut={hm(iso)}
                  bas={p === null ? 'fermé' : sansPlace ? 'libre' : libre ? `${p} place${p > 1 ? 's' : ''}` : 'complet'}
                  couleurBas={p === null ? undefined : !libre ? couleurs.rouge : sansPlace || p > 1 ? couleurs.vert : couleurs.orange} />
              );
            })}
          </View>
        )}

        <Texte petit gras style={{ color: couleurs.texteDoux, marginTop: espace.l, marginBottom: espace.s }}>3. LA SÉANCE</Texte>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espace.s }}>
          {seances.map((s) => (
            <Puce key={s.id} actif={s.id === seance} onPress={() => { setSeance(s.id); setMessage(null); }} haut={s.nom} />
          ))}
        </View>

        {debut && seance ? (
          <View style={{ marginTop: espace.l, paddingTop: espace.m, borderTopWidth: 1, borderTopColor: couleurs.bordure }}>
            <Texte gras>{choisie?.nom}</Texte>
            <Texte doux>{dateLongue(debut)}, de {heure(debut)} à {heure(new Date(new Date(debut).getTime() + dureeEff * 60000))}</Texte>
            {suggestions.length ? (
              <>
                <Texte style={{ color: couleurs.orange, marginTop: espace.s }}>Complet à cette heure. Places libres à :</Texte>
                <View style={{ flexDirection: 'row', gap: espace.s, marginTop: espace.s }}>
                  {suggestions.map((t) => (
                    <Puce key={t} actif={false} onPress={() => setDebut(new Date(t).toISOString())} haut={hm(new Date(t))} />
                  ))}
                </View>
                <Bouton titre="Ou me mettre sur liste d'attente" variante="contour" onPress={() => reserver(true)} desactive={envoi} style={{ marginTop: espace.m }} />
              </>
            ) : (
              <Bouton titre={envoi ? 'Réservation…' : 'Réserver'} onPress={() => reserver()} desactive={envoi} style={{ marginTop: espace.m }} />
            )}
          </View>
        ) : (
          <Texte doux petit style={{ marginTop: espace.m }}>Choisissez une heure puis une séance.</Texte>
        )}
        {message ? (
          <View style={{ marginTop: espace.m }}>
            <Texte style={{ color: message.ok ? couleurs.vert : couleurs.rouge }}>{message.texte}</Texte>
            {message.attente ? <Bouton titre="Me mettre sur liste d'attente" variante="contour" onPress={() => reserver(true)} style={{ marginTop: espace.s }} /> : null}
          </View>
        ) : null}
      </Carte>
    </>
  );
}
