import { router } from 'expo-router';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';

import { Bouton, Carte, Champ, Choix, Ecran, Pastille, SousTitre, Texte, Vide } from '@/components/ui';
import { lireReglages, useChargement, verifier } from '@/lib/donnees';
import { dateLongue, heure } from '@/lib/format';
import { lireDateHeure } from '@/lib/planning';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { arrondi, couleurs, espace, largeurMax, polices } from '@/theme';

const STATUT: Record<string, [string, string]> = {
  reservee: ['Réservé', couleurs.marronClair],
  honoree: ['Présent', couleurs.vert],
  absente: ['Absent', couleurs.rouge],
  annulee_tardive: ['Annulé tard', couleurs.orange],
};
const JOURS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const JOURS_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const HAUTEUR_HEURE = 74;   // hauteur d'une plage d'une heure (grandes cases faciles à toucher)

type Vue = 'jour' | 'semaine' | 'mois' | 'liste';

/** Formats à l'heure de Paris, créés une seule fois (en créer un à chaque appel coûtait plusieurs secondes par affichage). */
const FMT_PARIS = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Paris', weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const CACHE_PARIS = new Map<string, { jour: number; h: number; m: string; cle: string }>();

/** Jour (0 = lundi), heure (7), minutes et clé de date (« 2026-12-07 ») d'un instant, à l'heure de Paris (mis en cache). */
function paris(d: string | Date) {
  const k = typeof d === 'string' ? d : d.toISOString();
  let r = CACHE_PARIS.get(k);
  if (!r) {
    const p: Record<string, string> = {};
    for (const x of FMT_PARIS.formatToParts(new Date(d))) p[x.type] = x.value;
    r = { jour: JOURS_EN.indexOf(p.weekday), h: Number(p.hour) % 24, m: p.minute, cle: `${p.year}-${p.month}-${p.day}` };
    if (CACHE_PARIS.size > 20000) CACHE_PARIS.clear();
    CACHE_PARIS.set(k, r);
  }
  return r;
}
const cleLocale = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const jjmm = (d: Date) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
const jjmmaaaa = (d: Date) => `${jjmm(d)}/${d.getFullYear()}`;
const plusJours = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const lundiDe = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };

/** « 9h », « 9h30 » (heure de Paris). */
const hm = (d: string | Date) => { const p = paris(d); return `${p.h}h${p.m === '00' ? '' : p.m}`; };
const ouvert = (c: any) => c.activity?.categorie === 'Créneau';
const chevauche = (x: { debut: string; fin: string }, c: { debut: string; fin: string }) =>
  new Date(x.debut).getTime() < new Date(c.fin).getTime() && new Date(x.fin).getTime() > new Date(c.debut).getTime();
const ADH = 'adherent:adherents(id, profile:profiles!adherents_profile_id_fkey(prenom, nom))';

/** Couleur de remplissage d'une séance. */
function teinte(pris: number, cap: number) {
  if (pris >= cap) return couleurs.rouge;
  if (pris / cap >= 0.75) return couleurs.orange;
  if (pris > 0) return couleurs.vert;
  return couleurs.texteDoux;
}

/** Début et fin de la période affichée. */
function periode(vue: Vue, ancre: Date): [Date, Date] {
  const a = new Date(ancre); a.setHours(0, 0, 0, 0);
  if (vue === 'jour') return [a, plusJours(a, 1)];
  if (vue === 'mois') {
    const debut = lundiDe(new Date(a.getFullYear(), a.getMonth(), 1));
    const dernier = new Date(a.getFullYear(), a.getMonth() + 1, 0);
    return [debut, plusJours(lundiDe(dernier), 7)];
  }
  const l = lundiDe(a);
  return [l, plusJours(l, 7)];
}

/**
 * Planning des coachs, comme un agenda : vues Jour / Semaine / Mois (et Liste),
 * plages horaires fixes, une case vide se touche pour créer une séance à cette heure-là.
 * Une séance se touche pour voir les inscrits, pointer, gérer la liste d'attente ou la modifier.
 */
export default function Planning() {
  const { profil } = useSession();
  const { width } = useWindowDimensions();
  const [vue, setVue] = useState<Vue>('semaine');
  const [ancre, setAncre] = useState(() => new Date());
  const [coach, setCoach] = useState<string>('tous');
  const [choisi, setChoisi] = useState<string | null>(null);
  const [debut, fin] = periode(vue, ancre);

  const { donnees: d, erreur, chargement, recharger } = useChargement(async () => {
    const [creneaux, activites, coachs, horaires, attentes, reglages] = await Promise.all([
      supabase
        .from('slots')
        .select('id, debut, fin, capacite, coach_id, coach2_id, activity:activities(id, nom, categorie), coach:profiles!slots_coach_id_fkey(prenom), '
          + 'coach2:profiles!slots_coach2_id_fkey(prenom), '
          + 'bookings(id, statut, avantage_id, adherent:adherents(id, profile:profiles!adherents_profile_id_fkey(prenom, nom))), '
          + 'invites(id, prenom, statut, adherent:adherents(profile:profiles!adherents_profile_id_fkey(prenom))), '
          + 'liste_attente(id, statut, cree_le, adherent:adherents(id, profile:profiles!adherents_profile_id_fkey(prenom, nom)))')
        .gte('debut', debut.toISOString()).lt('debut', fin.toISOString()).order('debut').then(verifier),
      supabase.from('activities').select('id, nom, duree_min, categorie').eq('actif', true).order('ordre').then(verifier),
      supabase.from('profiles').select('id, prenom').in('role', ['coach', 'admin']).order('prenom').then(verifier),
      // Réservations à l'heure (créneaux ouverts) : elles peuvent couvrir plusieurs créneaux.
      supabase.from('bookings').select(`id, statut, debut, fin, avantage_id, activity:activities(nom, compte_place), ${ADH}`)
        .not('debut', 'is', null).neq('statut', 'annulee').gte('debut', debut.toISOString()).lt('debut', fin.toISOString()).order('debut').then(verifier),
      supabase.from('liste_attente').select(`id, statut, cree_le, debut, fin, activity:activities(nom), ${ADH}`)
        .not('debut', 'is', null).eq('statut', 'attente').gte('debut', debut.toISOString()).lt('debut', fin.toISOString()).order('cree_le').then(verifier),
      lireReglages(),
    ]);
    return { creneaux: creneaux as any[], activites: (activites as any[]).filter((a) => a.categorie !== 'Créneau'), coachs: coachs as any[],
             horaires: horaires as any[], attentes: attentes as any[], reglages };
  }, [debut.getTime(), fin.getTime()]);

  const [form, setForm] = useState<{ activite: string; date: string; heure: string; capacite: string; semaines: string; coach: string } | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);
  const [envoi, setEnvoi] = useState(false);

  const visibles = (d?.creneaux ?? []).filter((c) => coach === 'tous' || c.coach_id === coach || c.coach2_id === coach);
  // Séances rangées par jour et par heure, calculé une fois (et non pour chaque case de la grille).
  const parCase = new Map<string, any[]>();
  for (const c of visibles) {
    const p = paris(c.debut);
    for (const k of [p.cle, `${p.cle}|${p.h}`]) (parCase.get(k) ?? parCase.set(k, []).get(k)!).push(c);
  }
  /** Inscrits d'une séance ; pour un créneau ouvert, toutes les réservations à l'heure qui le traversent. */
  const inscrits = (c: any): any[] => (ouvert(c) ? (d?.horaires ?? []).filter((b) => chevauche(b, c)) : c.bookings);
  const pris = (c: any) => inscrits(c).filter((b) => ['reservee', 'honoree'].includes(b.statut) && b.activity?.compte_place !== false).length
    + (c.invites as any[]).filter((i) => ['prevu', 'venu'].includes(i.statut)).length;
  const attente = (c: any): any[] => (ouvert(c) ? (d?.attentes ?? []).filter((w) => chevauche(w, c)) : (c.liste_attente as any[]).filter((w) => w.statut === 'attente'));
  const [journee, setJournee] = useState<{ date: string; coach: string; coach2: string; places: string; semaine: string } | null>(null);
  const placesDefaut = (deux: boolean) => String(Number(d?.reglages?.[deux ? 'places_2_coachs' : 'places_1_coach']) || (deux ? 6 : 4));
  const ouvrirForm = () => {
    setChoisi(null); setForm(null); setMessage(null);
    const j = vue === 'jour' ? ancre : plusJours(new Date(), 1);
    setJournee({ date: jjmmaaaa(j), coach: coach !== 'tous' ? coach : profil?.id ?? '', coach2: '', places: placesDefaut(false), semaine: 'non' });
  };
  async function fermerJour() {
    const jour = cleLocale(ancre);
    const motif = typeof window !== 'undefined' && window.prompt
      ? window.prompt(`Fermer le ${dateLongue(ancre)} (férié, congés…) ? Motif (facultatif) :`, '') : '';
    if (motif === null) return;
    setEnvoi(true); setMessage(null);
    const { data, error } = await supabase.rpc('fermer_journee', { p_jour: jour, p_motif: motif || null });
    setEnvoi(false);
    if (error) return setMessage({ ok: false, texte: error.message });
    const r = data as { fermes: number; gardes: number };
    setMessage({ ok: true, texte: `Jour fermé : ${r.fermes} créneau${r.fermes > 1 ? 'x' : ''} retiré${r.fermes > 1 ? 's' : ''}.`
      + (r.gardes ? ` ${r.gardes} gardé${r.gardes > 1 ? 's' : ''} car des adhérents y sont inscrits : annulez-les ou prévenez-les.` : '')
      + ' Il ne sera pas rouvert automatiquement (« Ouvrir un jour » pour le rouvrir).' });
    recharger();
  }

  async function ouvrirJournees() {
    if (!journee) return;
    const m = journee.date.trim().match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/);
    if (!m) return setMessage({ ok: false, texte: 'Date au format JJ/MM/AAAA.' });
    const j0 = new Date(Number(m[3] ?? new Date().getFullYear()), Number(m[2]) - 1, Number(m[1]));
    const jours = journee.semaine === 'oui'
      ? Array.from({ length: 6 }, (_, k) => plusJours(lundiDe(j0), k)).filter((x) => cleLocale(x) >= cleLocale(new Date()))
      : [j0];
    setEnvoi(true); setMessage(null);
    let n = 0;
    for (const x of jours) {
      const { data, error } = await supabase.rpc('ouvrir_journee', { p_jour: cleLocale(x), p_coach: journee.coach || null,
        p_coach2: journee.coach2 || null, p_capacite: Math.max(1, Number(journee.places) || 1) });
      if (error) { setEnvoi(false); return setMessage({ ok: false, texte: error.message }); }
      n += data as number;
    }
    setEnvoi(false); setJournee(null);
    setMessage({ ok: true, texte: n ? `${n} créneau${n > 1 ? 'x' : ''} d'une heure ouvert${n > 1 ? 's' : ''} à la réservation.` : 'Ces journées étaient déjà ouvertes.' });
    recharger();
  }
  const selection = visibles.find((c) => c.id === choisi) ?? null;

  const nouvelle = (jour?: Date, h?: number) => {
    setChoisi(null); setMessage(null);
    setForm({ activite: d?.activites[0]?.id ?? '', date: jour ? jjmmaaaa(jour) : '', heure: h != null ? `${String(h).padStart(2, '0')}:00` : '',
              capacite: '4', semaines: '1', coach: coach !== 'tous' ? coach : profil?.id ?? '' });
  };

  async function creer() {
    if (!form) return;
    const act = d!.activites.find((a) => a.id === form.activite);
    const deb = lireDateHeure(form.date, form.heure);
    if (!act || !deb) return setMessage({ ok: false, texte: 'Activité, date (JJ/MM) et heure (HH:MM) obligatoires.' });
    const n = Math.max(1, Math.min(Number(form.semaines) || 1, 26));
    const lignes = Array.from({ length: n }, (_, k) => {
      const x = new Date(deb.getTime() + k * 7 * 86400000);
      return { activity_id: act.id, coach_id: form.coach || profil!.id, debut: x.toISOString(),
               fin: new Date(x.getTime() + act.duree_min * 60000).toISOString(), capacite: Math.max(1, Number(form.capacite) || 1) };
    });
    setEnvoi(true);
    const { error } = await supabase.from('slots').insert(lignes);
    setEnvoi(false);
    if (error) return setMessage({ ok: false, texte: error.message });
    setMessage({ ok: true, texte: `${n} séance${n > 1 ? 's' : ''} ${act.nom} créée${n > 1 ? 's' : ''}.` });
    setForm(null);
    recharger();
  }

  async function faire(p: PromiseLike<{ error: any }>, ok?: string) {
    setEnvoi(true); setMessage(null);
    const { error } = await p;
    setEnvoi(false);
    if (error) setMessage({ ok: false, texte: error.message });
    else if (ok) setMessage({ ok: true, texte: ok });
    recharger();
  }

  function deplacer(sens: number) {
    setChoisi(null);
    const a = new Date(ancre);
    if (vue === 'jour') a.setDate(a.getDate() + sens);
    else if (vue === 'mois') a.setMonth(a.getMonth() + sens, 1);
    else a.setDate(a.getDate() + 7 * sens);
    setAncre(a);
  }

  const titrePeriode = vue === 'jour' ? dateLongue(debut)
    : vue === 'mois' ? `${MOIS[ancre.getMonth()]} ${ancre.getFullYear()}`
    : `Semaine du ${jjmm(debut)} au ${jjmm(plusJours(debut, 6))}`;
  const total = visibles.reduce((s, c) => s + c.capacite, 0);
  const occupes = visibles.reduce((s, c) => s + Math.min(pris(c), c.capacite), 0);

  // Plages horaires : 6 h – 21 h, élargies si une séance tombe en dehors.
  const heuresSeances = visibles.map((c) => paris(c.debut).h);
  const hMin = Math.min(6, ...heuresSeances);
  const hMax = Math.max(21, ...heuresSeances);
  const plages = Array.from({ length: hMax - hMin + 1 }, (_, k) => hMin + k);
  const jours = vue === 'jour' ? [debut] : Array.from({ length: 7 }, (_, k) => plusJours(debut, k));
  const largeurUtile = Math.min(width, largeurMax) - espace.l * 2 - 44;
  const colonne = vue === 'jour' ? largeurUtile : Math.max(96, Math.floor(largeurUtile / 7));
  const aujourdhui = cleLocale(new Date());

  const carteSeance = (c: any, compacte: boolean) => {
    const p = pris(c); const t = teinte(p, c.capacite); const att = attente(c).length;
    const passe = new Date(c.fin).getTime() < Date.now();
    if (ouvert(c)) {
      const liste = inscrits(c).filter((b) => b.statut !== 'annulee');
      const reste = Math.max(0, c.capacite - p);
      return (
        <Pressable key={c.id} onPress={() => { setForm(null); setChoisi(c.id); }}
          style={{ flex: 1, borderRadius: arrondi.s, padding: 6, borderWidth: 1.5, opacity: passe ? 0.55 : 1, borderLeftWidth: 4,
            borderColor: choisi === c.id ? couleurs.primaire : t, backgroundColor: t + '1A' }}>
          <Text numberOfLines={1} style={{ fontFamily: polices.gras, fontSize: 12, color: couleurs.texte }}>
            {hm(c.debut)}–{hm(c.fin)}{compacte ? '' : `  ·  ${[c.coach?.prenom, c.coach2?.prenom].filter(Boolean).join(' + ')}`}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 3, marginVertical: 4 }}>
            {Array.from({ length: c.capacite }, (_, k) => (
              <View key={k} style={{ width: compacte ? 9 : 14, height: compacte ? 9 : 14, borderRadius: 3,
                backgroundColor: k < p ? t : 'transparent', borderWidth: 1.5, borderColor: k < p ? t : couleurs.texteDoux }} />
            ))}
          </View>
          <Text style={{ fontFamily: polices.gras, fontSize: compacte ? 11 : 13, color: t === couleurs.texteDoux ? couleurs.vert : t }}>
            {reste ? `${reste} place${reste > 1 ? 's' : ''} libre${reste > 1 ? 's' : ''}` : 'complet'}{att ? ` · ${att} en attente` : ''}
          </Text>
          {!compacte ? liste.map((b) => (
            <Text key={b.id} numberOfLines={1} style={{ fontFamily: polices.texte, fontSize: 12, color: couleurs.texte, marginTop: 2 }}>
              {b.adherent?.profile?.prenom} {b.adherent?.profile?.nom?.[0] ?? ''}. · {b.activity?.nom} <Text style={{ color: couleurs.texteDoux }}>{hm(b.debut)}–{hm(b.fin)}</Text>
            </Text>
          )) : null}
        </Pressable>
      );
    }
    return (
      <Pressable key={c.id} onPress={() => { setForm(null); setChoisi(c.id); }}
        style={{ flex: 1, borderRadius: arrondi.s, padding: 6, borderWidth: 1.5, opacity: passe ? 0.55 : 1, borderLeftWidth: 4,
          borderColor: choisi === c.id ? couleurs.primaire : t, backgroundColor: t + '26' }}>
        <Text numberOfLines={1} style={{ fontFamily: polices.gras, fontSize: 12, color: couleurs.texte }}>
          {heure(c.debut).replace(' h ', 'h')} {compacte ? '' : '· '}{compacte ? '' : c.activity?.nom}
        </Text>
        {compacte ? <Text numberOfLines={1} style={{ fontFamily: polices.texte, fontSize: 11, color: couleurs.texte }}>{c.activity?.nom}</Text> : null}
        <Text style={{ fontFamily: polices.chiffre, fontSize: 18, color: t }}>{p}/{c.capacite}{p >= c.capacite ? ' complet' : ''}</Text>
        <Text numberOfLines={1} style={{ fontFamily: polices.texte, fontSize: 11, color: couleurs.texteDoux }}>
          {c.coach?.prenom ?? ''}{att ? ` · ${att} en attente` : ''}
        </Text>
      </Pressable>
    );
  };

  return (
    <Ecran titre="Planning" chargement={chargement && !d} erreur={erreur} recharger={recharger}>
      {/* Vue + période */}
      <View style={{ flexDirection: 'row', backgroundColor: couleurs.carte, borderRadius: 999, borderWidth: 1, borderColor: couleurs.bordure, padding: 3, marginBottom: espace.m }}>
        {([['jour', 'Jour'], ['semaine', 'Semaine'], ['mois', 'Mois'], ['liste', 'Liste']] as const).map(([v, l]) => (
          <Pressable key={v} onPress={() => { setVue(v); setChoisi(null); }}
            style={{ flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 999, backgroundColor: vue === v ? couleurs.primaire : 'transparent' }}>
            <Text style={{ fontFamily: polices.gras, color: vue === v ? couleurs.surPrimaire : couleurs.texte }}>{l}</Text>
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: espace.s, marginBottom: espace.s }}>
        <Pressable onPress={() => deplacer(-1)} hitSlop={8} style={styles.fleche}><ChevronLeft size={20} color={couleurs.texte} /></Pressable>
        <Pressable onPress={() => { setAncre(new Date()); setChoisi(null); }} style={{ flex: 1, alignItems: 'center' }}>
          <Texte gras style={{ textTransform: vue === 'mois' ? 'capitalize' : 'none' }}>{titrePeriode}</Texte>
          <Texte doux petit>{visibles.length} séance{visibles.length > 1 ? 's' : ''} · {occupes}/{total} places prises</Texte>
        </Pressable>
        <Pressable onPress={() => deplacer(1)} hitSlop={8} style={styles.fleche}><ChevronRight size={20} color={couleurs.texte} /></Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: espace.s, paddingBottom: espace.m }}>
        {[['tous', 'Tous les coachs'], ...(d?.coachs ?? []).map((c) => [c.id, c.id === profil?.id ? `Moi (${c.prenom})` : c.prenom])].map(([id, l]) => (
          <Puce key={id} actif={coach === id} texte={l} onPress={() => { setCoach(id); setChoisi(null); }} />
        ))}
        <Puce actif={false} texte="Horaires d'ouverture" onPress={() => router.push('/coach/semaine-type')} />
        {vue === 'jour' ? <Puce actif={false} texte="Fermer ce jour" onPress={fermerJour} /> : null}
        <Puce actif={false} texte="Ouvrir un jour" onPress={ouvrirForm} />
        <Puce actif={false} texte="+ Cours" onPress={() => nouvelle()} />
        <Puce actif={false} texte="QR de l'accueil" onPress={() => router.push('/coach/qr-accueil')} />
      </ScrollView>

      {message ? <Carte accent={message.ok ? couleurs.vert : couleurs.rouge}><Texte>{message.texte}</Texte></Carte> : null}

      {/* Jour et semaine : plages horaires fixes, cases vides cliquables */}
      {d && (vue === 'jour' || vue === 'semaine') ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -espace.l }} contentContainerStyle={{ paddingHorizontal: espace.l }}>
          <View>
            <View style={{ flexDirection: 'row' }}>
              <View style={{ width: 44 }} />
              {jours.map((j, k) => {
                const auj = cleLocale(j) === aujourdhui;
                return (
                  <Pressable key={k} onPress={() => { setVue('jour'); setAncre(j); }} style={{ width: colonne, alignItems: 'center', paddingVertical: 6 }}>
                    <Text style={{ fontFamily: polices.gras, color: auj ? couleurs.primaire : couleurs.texte }}>{JOURS[(j.getDay() + 6) % 7]}</Text>
                    <View style={{ minWidth: 30, alignItems: 'center', borderRadius: 999, backgroundColor: auj ? couleurs.primaire : 'transparent', paddingHorizontal: 6 }}>
                      <Text style={{ fontFamily: polices.chiffre, fontSize: 18, color: auj ? couleurs.surPrimaire : couleurs.texteDoux }}>{j.getDate()}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
            {plages.map((h) => (
              <View key={h} style={{ flexDirection: 'row', minHeight: HAUTEUR_HEURE, borderTopWidth: 1, borderTopColor: couleurs.bordure }}>
                <View style={{ width: 44, paddingTop: 4 }}>
                  <Text style={{ fontFamily: polices.chiffre, fontSize: 15, color: couleurs.texteDoux }}>{h}h</Text>
                </View>
                {jours.map((j, k) => {
                  const ici = parCase.get(`${cleLocale(j)}|${h}`) ?? [];
                  const passe = new Date(j.getFullYear(), j.getMonth(), j.getDate(), h + 1).getTime() < Date.now();
                  return (
                    <View key={k} style={{ width: colonne, padding: 2, borderLeftWidth: 1, borderLeftColor: couleurs.bordure, gap: 2,
                      flexDirection: vue === 'jour' ? 'row' : 'column' }}>
                      {ici.map((c) => carteSeance(c, vue === 'semaine'))}
                      {!passe && (ici.length === 0 || vue === 'jour') ? (
                        <Pressable onPress={() => nouvelle(j, h)}
                          style={({ pressed }) => ({ flex: ici.length ? 0 : 1, minHeight: HAUTEUR_HEURE - 6, width: ici.length ? 44 : undefined, borderRadius: arrondi.s,
                            alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? couleurs.primaireClair : 'transparent' })}>
                          <Plus size={16} color={couleurs.bordure} />
                        </Pressable>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            ))}
          </View>
        </ScrollView>
      ) : null}

      {/* Mois : un carré par jour, toucher un jour ouvre la vue Jour */}
      {d && vue === 'mois' ? (
        <View>
          <View style={{ flexDirection: 'row' }}>
            {JOURS.map((j) => <Text key={j} style={{ flex: 1, textAlign: 'center', fontFamily: polices.gras, color: couleurs.texteDoux, paddingVertical: 4 }}>{j}</Text>)}
          </View>
          {Array.from({ length: Math.round((fin.getTime() - debut.getTime()) / (7 * 86400000)) }, (_, s) => (
            <View key={s} style={{ flexDirection: 'row' }}>
              {Array.from({ length: 7 }, (_, k) => {
                const j = plusJours(debut, s * 7 + k);
                const ici = parCase.get(cleLocale(j)) ?? [];
                const horsMois = j.getMonth() !== ancre.getMonth();
                const cap = ici.reduce((x, c) => x + c.capacite, 0);
                const occ = ici.reduce((x, c) => x + Math.min(pris(c), c.capacite), 0);
                const t = ici.length ? teinte(occ, cap) : couleurs.bordure;
                const auj = cleLocale(j) === aujourdhui;
                return (
                  <Pressable key={k} onPress={() => { setVue('jour'); setAncre(j); }}
                    style={{ flex: 1, aspectRatio: 0.8, margin: 2, borderRadius: arrondi.s, padding: 4, opacity: horsMois ? 0.35 : 1,
                      backgroundColor: ici.length ? t + '22' : couleurs.carte, borderWidth: auj ? 2 : 1, borderColor: auj ? couleurs.primaire : couleurs.bordure }}>
                    <Text style={{ fontFamily: polices.chiffre, fontSize: 16, color: auj ? couleurs.primaire : couleurs.texte }}>{j.getDate()}</Text>
                    {ici.length ? (
                      <View style={{ marginTop: 'auto' }}>
                        <Text style={{ fontFamily: polices.gras, fontSize: 11, color: couleurs.texte }}>{ici.length} séance{ici.length > 1 ? 's' : ''}</Text>
                        <Text style={{ fontFamily: polices.chiffre, fontSize: 14, color: t }}>{occ}/{cap}</Text>
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          ))}
          <Texte doux petit style={{ textAlign: 'center', marginTop: espace.s }}>Touchez un jour pour l'ouvrir et y ajouter des séances.</Texte>
        </View>
      ) : null}

      {d && vue === 'liste' ? (
        visibles.length === 0 ? <Vide>Aucune séance cette semaine.</Vide> : jours.map((j, k) => {
          const liste = parCase.get(cleLocale(j)) ?? [];
          if (!liste.length) return null;
          return (
            <View key={k}>
              <SousTitre>{dateLongue(j)}</SousTitre>
              {liste.map((c) => <FicheSeance key={c.id} c={c} coachs={d.coachs} envoi={envoi} faire={faire} pris={pris(c)} inscrits={inscrits(c)} enAttente={attente(c)} />)}
            </View>
          );
        })
      ) : null}

      {d && vue !== 'liste' ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espace.m, marginVertical: espace.m }}>
          {[[couleurs.texteDoux, 'vide'], [couleurs.vert, 'places libres'], [couleurs.orange, 'presque plein'], [couleurs.rouge, 'complet']].map(([c, l]) => (
            <View key={l} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c }} /><Texte doux petit>{l}</Texte>
            </View>
          ))}
        </View>
      ) : null}

      {/* Création (case vide ou « + Séance ») et fiche d'une séance : fenêtre par-dessus le planning */}
      <Modal visible={!!(form && d) || !!selection || !!journee} transparent animationType="fade" onRequestClose={() => { setForm(null); setChoisi(null); setJournee(null); }}>
        <Pressable onPress={() => { setForm(null); setChoisi(null); setJournee(null); }} style={{ flex: 1, backgroundColor: '#000000AA', justifyContent: 'flex-end', alignItems: 'center' }}>
          <Pressable onPress={() => {}} style={{ width: '100%', maxWidth: largeurMax, maxHeight: '88%' }}>
            <ScrollView contentContainerStyle={{ padding: espace.m }}>
              {message ? <Carte accent={message.ok ? couleurs.vert : couleurs.rouge}><Texte>{message.texte}</Texte></Carte> : null}
              {journee && d ? (
                <Carte accent={couleurs.primaire}>
                  <Texte gras style={{ fontSize: 17, color: couleurs.titre }}>Ouvrir des journées à la réservation</Texte>
                  <Texte doux petit style={{ marginBottom: espace.m }}>
                    Un créneau par heure, de {d.reglages?.heure_ouverture ?? '07:30'} à {d.reglages?.heure_fermeture ?? '19:00'}. Les adhérents choisissent ensuite
                    leur heure, leur durée et leur séance. La cryo ne prend pas de place.
                  </Texte>
                  <Champ libelle="Jour" placeholder="JJ/MM/AAAA" valeur={journee.date} onChange={(v) => setJournee({ ...journee, date: v })} />
                  <Choix libelle="Toute la semaine (lundi au samedi)" valeur={journee.semaine} onChange={(v) => setJournee({ ...journee, semaine: v })}
                    options={[['non', 'Ce jour seulement'], ['oui', 'Toute la semaine']]} />
                  <Choix libelle="Coach" valeur={journee.coach} onChange={(v) => setJournee({ ...journee, coach: v })}
                    options={d.coachs.map((c) => [c.id, c.prenom] as [string, string])} />
                  <Choix libelle="Deuxième coach" valeur={journee.coach2}
                    onChange={(v) => setJournee({ ...journee, coach2: v, places: placesDefaut(!!v) })}
                    options={[['', 'Aucun'], ...d.coachs.filter((c) => c.id !== journee.coach).map((c) => [c.id, c.prenom] as [string, string])]} />
                  <Champ libelle="Places par heure" valeur={journee.places} onChange={(v) => setJournee({ ...journee, places: v })} clavier="numeric" />
                  <Texte doux petit style={{ marginBottom: espace.m }}>
                    Par défaut {placesDefaut(false)} avec un coach, {placesDefaut(true)} à deux (Réglages). Chaque heure reste modifiable ensuite dans le planning.
                  </Texte>
                  <View style={{ flexDirection: 'row', gap: espace.s }}>
                    <Bouton titre={envoi ? 'Ouverture…' : 'Ouvrir'} onPress={ouvrirJournees} desactive={envoi} style={{ flex: 1 }} />
                    <Bouton titre="Annuler" variante="contour" onPress={() => setJournee(null)} style={{ flex: 1 }} />
                  </View>
                </Carte>
              ) : form && d ? (
                <Carte accent={couleurs.primaire}>
                  <Texte gras style={{ fontSize: 17, color: couleurs.titre, marginBottom: espace.s }}>Nouveau cours à horaire fixe</Texte>
                  <Choix libelle="Activité" valeur={form.activite} onChange={(v) => setForm({ ...form, activite: v })}
                    options={d.activites.map((a) => [a.id, a.nom] as [string, string])} />
                  <Choix libelle="Coach" valeur={form.coach} onChange={(v) => setForm({ ...form, coach: v })}
                    options={d.coachs.map((c) => [c.id, c.prenom] as [string, string])} />
                  <View style={{ flexDirection: 'row', gap: espace.m }}>
                    <Champ libelle="Date" placeholder="JJ/MM" valeur={form.date} onChange={(v) => setForm({ ...form, date: v })} style={{ flex: 1 }} />
                    <Champ libelle="Heure" placeholder="HH:MM" valeur={form.heure} onChange={(v) => setForm({ ...form, heure: v })} style={{ flex: 1 }} />
                  </View>
                  <View style={{ flexDirection: 'row', gap: espace.m }}>
                    <Champ libelle="Places" valeur={form.capacite} onChange={(v) => setForm({ ...form, capacite: v })} clavier="numeric" style={{ flex: 1 }} />
                    <Champ libelle="Répéter" unite="semaines" valeur={form.semaines} onChange={(v) => setForm({ ...form, semaines: v })} clavier="numeric" style={{ flex: 1 }} />
                  </View>
                  <View style={{ flexDirection: 'row', gap: espace.s }}>
                    <Bouton titre="Créer" onPress={creer} desactive={envoi} style={{ flex: 1 }} />
                    <Bouton titre="Annuler" variante="contour" onPress={() => setForm(null)} style={{ flex: 1 }} />
                  </View>
                </Carte>
              ) : selection && d ? (
                <FicheSeance key={selection.id} c={selection} coachs={d.coachs} envoi={envoi} faire={faire} fermer={() => setChoisi(null)} pris={pris(selection)}
                  inscrits={inscrits(selection)} enAttente={attente(selection)} />
              ) : null}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </Ecran>
  );
}

function Puce({ actif, texte, onPress }: { actif: boolean; texte: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={{ paddingHorizontal: espace.m, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: actif ? couleurs.primaire : couleurs.bordure,
      backgroundColor: actif ? couleurs.primaire : couleurs.carte }}>
      <Text style={{ fontFamily: polices.gras, fontSize: 13, color: actif ? couleurs.surPrimaire : couleurs.texte }}>{texte}</Text>
    </Pressable>
  );
}

/** Fiche d'une séance : inscrits et pointage, invités, liste d'attente, modification, suppression. */
function FicheSeance({ c, coachs, envoi, faire, fermer, pris, inscrits, enAttente }: {
  c: any; coachs: any[]; envoi: boolean; pris: number; inscrits: any[]; enAttente: any[];
  faire: (p: PromiseLike<{ error: any }>, ok?: string) => void; fermer?: () => void;
}) {
  const [edition, setEdition] = useState<{ date: string; heure: string; capacite: string; coach: string; coach2: string } | null>(null);
  const resas = inscrits.filter((b) => b.statut !== 'annulee').sort((a, b) => (a.debut ?? '').localeCompare(b.debut ?? ''));
  const invites = (c.invites as any[]).filter((i) => i.statut !== 'annule');
  const attente = [...enAttente].sort((a, b) => a.cree_le.localeCompare(b.cree_le));
  const estOuvert = ouvert(c);
  const commence = new Date(c.debut).getTime() - Date.now() < 2 * 3600000;   // pointage possible 2 h avant
  const t = teinte(pris, c.capacite);

  function enregistrer() {
    if (!edition) return;
    const debut = lireDateHeure(edition.date, edition.heure);
    if (!debut) return;
    const duree = new Date(c.fin).getTime() - new Date(c.debut).getTime();
    const deplacee = debut.getTime() !== new Date(c.debut).getTime();
    faire(supabase.from('slots').update({
      debut: debut.toISOString(), fin: new Date(debut.getTime() + duree).toISOString(),
      capacite: Math.max(1, Number(edition.capacite) || 1), coach_id: edition.coach || null, coach2_id: edition.coach2 || null,
    }).eq('id', c.id), 'Séance modifiée.' + (deplacee && resas.some((b) => b.statut === 'reservee') ? ' Les inscrits sont prévenus par e-mail.' : ''));
    setEdition(null);
  }

  return (
    <Carte accent={t}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: espace.s }}>
        <View style={{ flex: 1 }}>
          <Texte gras style={{ fontSize: 17, color: couleurs.titre }}>{heure(c.debut)} – {heure(c.fin)} · {estOuvert ? 'Créneau ouvert' : c.activity?.nom}</Texte>
          <Texte doux petit>{dateLongue(c.debut)}{c.coach?.prenom ? ` · avec ${[c.coach.prenom, c.coach2?.prenom].filter(Boolean).join(' et ')}` : ''}</Texte>
        </View>
        <Pastille texte={`${pris}/${c.capacite}${pris >= c.capacite ? ' complet' : ''}`} couleur={t} />
      </View>
      {estOuvert ? (
        <Texte doux petit style={{ marginTop: 4 }}>
          {Math.max(0, c.capacite - pris)} place{c.capacite - pris > 1 ? 's' : ''} libre{c.capacite - pris > 1 ? 's' : ''} sur {c.capacite}. Chaque adhérent a choisi sa séance et son heure ; la cryo ne compte pas.
        </Texte>
      ) : null}

      {resas.map((b) => (
        <View key={b.id} style={{ flexDirection: 'row', alignItems: 'center', gap: espace.s, marginTop: 8 }}>
          <Pressable style={{ flex: 1 }} onPress={() => router.push({ pathname: '/coach/adherent/[id]', params: { id: b.adherent.id } })}>
            <Texte>{b.adherent?.profile?.prenom} {b.adherent?.profile?.nom}{b.avantage_id ? ' · offerte' : ''}</Texte>
            {b.debut ? <Texte doux petit>{b.activity?.nom} · {hm(b.debut)}–{hm(b.fin)}{b.activity?.compte_place === false ? ' · sans place' : ''}</Texte> : null}
          </Pressable>
          {b.statut === 'reservee' && commence ? (
            <Bouton titre="Absent" variante="contour" onPress={() => faire(supabase.rpc('pointer_coach', { p_booking: b.id, p_present: false }))} desactive={envoi} style={{ paddingVertical: 4, paddingHorizontal: espace.s }} />
          ) : (
            <>
              <Pastille texte={STATUT[b.statut]?.[0] ?? b.statut} couleur={STATUT[b.statut]?.[1] ?? couleurs.texteDoux} />
              {b.statut === 'honoree' || b.statut === 'absente' ? (
                <Pressable disabled={envoi} onPress={() => faire(supabase.rpc('pointer_coach', { p_booking: b.id, p_present: b.statut === 'absente' }))}>
                  <Texte petit style={{ color: couleurs.texteDoux, textDecorationLine: 'underline' }}>{b.statut === 'absente' ? 'Il est venu' : 'Absent'}</Texte>
                </Pressable>
              ) : null}
            </>
          )}
        </View>
      ))}
      {invites.map((i) => (
        <View key={i.id} style={{ flexDirection: 'row', alignItems: 'center', gap: espace.s, marginTop: 8 }}>
          <Texte style={{ flex: 1 }}>{i.prenom} <Texte doux petit>(invité de {i.adherent?.profile?.prenom})</Texte></Texte>
          {i.statut === 'prevu' && commence ? (
            <Bouton titre="Absent" variante="contour" onPress={() => faire(supabase.from('invites').update({ statut: 'absent' }).eq('id', i.id))} desactive={envoi} style={{ paddingVertical: 4, paddingHorizontal: espace.s }} />
          ) : (
            <Pastille texte={i.statut === 'venu' ? 'Venu' : i.statut === 'absent' ? 'Absent' : 'Invité'} couleur={i.statut === 'venu' ? couleurs.vert : couleurs.jaune} />
          )}
        </View>
      ))}
      {resas.length === 0 && invites.length === 0 ? <Texte doux petit style={{ marginTop: 6 }}>Aucun inscrit pour l'instant.</Texte> : null}
      {commence && (resas.some((b) => b.statut === 'reservee') || invites.some((i) => i.statut === 'prevu')) ? (
        <Texte doux petit style={{ marginTop: 6 }}>Marquez seulement les absents : les autres passent « Présent » tout seuls à la fin de la séance.</Texte>
      ) : null}

      {attente.length ? (
        <View style={{ marginTop: espace.m }}>
          <Texte petit gras style={{ color: couleurs.orange }}>Liste d'attente ({attente.length})</Texte>
          {attente.map((w, k) => (
            <Texte key={w.id} petit doux>{k + 1}. {w.adherent?.profile?.prenom} {w.adherent?.profile?.nom}{w.debut ? ` · ${w.activity?.nom ?? ''} ${hm(w.debut)}–${hm(w.fin)}` : ''}</Texte>
          ))}
          <Texte petit doux style={{ marginTop: 2 }}>Si une place se libère, le premier qui a un carnet valide est inscrit et prévenu par e-mail.</Texte>
        </View>
      ) : null}

      {edition ? (
        <View style={{ marginTop: espace.m }}>
          <View style={{ flexDirection: 'row', gap: espace.m }}>
            <Champ libelle="Date" placeholder="JJ/MM" valeur={edition.date} onChange={(v) => setEdition({ ...edition, date: v })} style={{ flex: 1 }} />
            <Champ libelle="Heure" placeholder="HH:MM" valeur={edition.heure} onChange={(v) => setEdition({ ...edition, heure: v })} style={{ flex: 1 }} />
            <Champ libelle="Places" valeur={edition.capacite} onChange={(v) => setEdition({ ...edition, capacite: v })} clavier="numeric" style={{ flex: 1 }} />
          </View>
          <Choix libelle="Coach" valeur={edition.coach} onChange={(v) => setEdition({ ...edition, coach: v })} options={coachs.map((x) => [x.id, x.prenom] as [string, string])} />
          {estOuvert ? (
            <Choix libelle="Deuxième coach" valeur={edition.coach2} onChange={(v) => setEdition({ ...edition, coach2: v })}
              options={[['', 'Aucun'], ...coachs.filter((x) => x.id !== edition.coach).map((x) => [x.id, x.prenom] as [string, string])]} />
          ) : null}
          <View style={{ flexDirection: 'row', gap: espace.s }}>
            <Bouton titre="Enregistrer" onPress={enregistrer} desactive={envoi} style={{ flex: 1 }} />
            <Bouton titre="Annuler" variante="contour" onPress={() => setEdition(null)} style={{ flex: 1 }} />
          </View>
        </View>
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espace.m, marginTop: espace.m }}>
          {new Date(c.debut).getTime() > Date.now() ? (
            <Pressable onPress={() => setEdition({
              date: new Date(c.debut).toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', year: 'numeric' }),
              heure: new Date(c.debut).toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' }),
              capacite: String(c.capacite), coach: c.coach_id ?? '', coach2: c.coach2_id ?? '' })}>
              <Texte petit style={{ color: couleurs.primaire }}>{estOuvert ? 'Modifier (places, coachs)' : 'Modifier (horaire, places, coach)'}</Texte>
            </Pressable>
          ) : null}
          {resas.length === 0 && invites.length === 0 ? (
            <Pressable onPress={() => { faire(supabase.from('slots').delete().eq('id', c.id), estOuvert ? 'Créneau fermé.' : 'Séance supprimée.'); fermer?.(); }}>
              <Texte petit style={{ color: couleurs.rouge }}>{estOuvert ? 'Fermer ce créneau' : 'Supprimer la séance'}</Texte>
            </Pressable>
          ) : null}
          {fermer ? <Pressable onPress={fermer}><Texte petit doux>Fermer</Texte></Pressable> : null}
        </View>
      )}
    </Carte>
  );
}

const styles = {
  colonne: { width: 112 },
  fleche: { padding: 8, borderRadius: 999, borderWidth: 1, borderColor: couleurs.bordure, backgroundColor: couleurs.carte },
} as const;
