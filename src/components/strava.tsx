import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, Platform, Pressable, Text, View } from 'react-native';

import { Bouton, Carte, SousTitre, Texte } from '@/components/ui';
import { useChargement, verifier } from '@/lib/donnees';
import { supabase } from '@/lib/supabase';
import { couleurs, espace, polices } from '@/theme';

const ORANGE_STRAVA = '#FC5200';
const SPORTS: Record<string, string> = {
  Run: 'Course', TrailRun: 'Trail', Walk: 'Marche', Hike: 'Randonnée', Ride: 'Vélo', VirtualRide: 'Vélo d\'intérieur', EBikeRide: 'Vélo électrique',
  Swim: 'Natation', WeightTraining: 'Musculation', Workout: 'Entraînement', HighIntensityIntervalTraining: 'Fractionné', Yoga: 'Yoga',
  Pilates: 'Pilates', Elliptical: 'Elliptique', Rowing: 'Aviron', StairStepper: 'Escalier', Crossfit: 'CrossFit',
};
const duree = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)} h ${String(Math.round((s % 3600) / 60)).padStart(2, '0')}` : `${Math.round(s / 60)} min`);
const km = (m: number) => `${(m / 1000).toFixed(1).replace('.', ',')} km`;

/**
 * Activités de la montre, relayées par Strava (Garmin Connect → Strava → Twozap).
 * Règles Strava : 7 derniers jours seulement ; les coachs ne voient rien sans l'accord de l'adhérent.
 */
export function CarteStrava({ adherentId, pour }: { adherentId: string; pour: 'adherent' | 'coach' }) {
  const params = useLocalSearchParams<{ strava?: string; message?: string }>();
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(params.strava ? { ok: params.strava === 'ok', t: params.message ?? '' } : null);
  const [occupe, setOccupe] = useState(false);
  const { donnees: d, recharger } = useChargement(async () => {
    const [cx, acts] = await Promise.all([
      supabase.from('strava_connexions').select('*').eq('adherent_id', adherentId).maybeSingle().then(verifier),
      supabase.from('strava_activites').select('*').eq('adherent_id', adherentId).order('debut', { ascending: false }).then(verifier),
    ]);
    return { cx: cx as any, acts: acts as any[] };
  }, [adherentId]);

  async function appeler(action: string) {
    setOccupe(true); setMsg(null);
    const { data, error } = await supabase.functions.invoke('strava', { body: { action } });
    setOccupe(false);
    const erreur = (data as any)?.erreur ?? (error ? await (error as any).context?.json?.().then((j: any) => j?.erreur).catch(() => null) ?? error.message : null);
    if (erreur) { setMsg({ ok: false, t: erreur }); return null; }
    return data as any;
  }
  async function connecter() {
    const r = await appeler('lien');
    if (!r?.url) return;
    if (Platform.OS === 'web') window.location.href = r.url; else Linking.openURL(r.url);
  }
  async function actualiser() {
    const r = await appeler('synchro');
    if (r) { setMsg({ ok: true, t: `${r.activites} activité${r.activites > 1 ? 's' : ''} sur 7 jours` }); recharger(); }
  }
  async function deconnecter() {
    if (await appeler('deconnecter')) { setMsg({ ok: true, t: 'Strava déconnecté : vos données Strava sont effacées de Twozap.' }); recharger(); }
  }
  async function partager(v: boolean) {
    const { error } = await supabase.rpc('strava_partage', { p_partage: v });
    if (error) return setMsg({ ok: false, t: error.message });
    recharger();
  }

  if (!d) return null;
  if (pour === 'coach' && !d.cx) {
    return (
      <>
        <SousTitre>Montre (Strava)</SousTitre>
        <Texte doux petit>Pas de partage : l'adhérent n'a pas connecté Strava, ou ne partage pas ses activités avec les coachs.</Texte>
      </>
    );
  }

  const totalS = d.acts.reduce((n, a) => n + (a.duree_s ?? 0), 0);
  const totalM = d.acts.reduce((n, a) => n + Number(a.distance_m ?? 0), 0);

  return (
    <>
      <SousTitre>Ma montre : 7 derniers jours</SousTitre>
      <Carte accent={ORANGE_STRAVA}>
        {!d.cx ? (
          <>
            <Texte>
              Reliez votre montre : vos activités Garmin passent par Strava et s'affichent ici. Dans l'appli Garmin Connect,
              activez d'abord le partage vers Strava (Paramètres › Applications connectées).
            </Texte>
            <Pressable onPress={connecter} disabled={occupe} style={({ pressed }) => ({ marginTop: espace.m, backgroundColor: ORANGE_STRAVA, borderRadius: 6,
              paddingVertical: 12, alignItems: 'center', opacity: pressed || occupe ? 0.7 : 1 })}>
              <Text style={{ color: '#fff', fontFamily: polices.gras, fontSize: 15 }}>{occupe ? 'Ouverture de Strava…' : 'Se connecter avec Strava'}</Text>
            </Pressable>
            <Texte doux petit style={{ marginTop: espace.s }}>
              Twozap lit seulement vos activités non privées des 7 derniers jours, ne les garde pas plus longtemps, et ne les montre à vos coachs que si vous l'acceptez.
            </Texte>
          </>
        ) : (
          <>
            <View style={{ flexDirection: 'row', gap: espace.s, marginBottom: espace.m }}>
              {([[String(d.acts.length), 'activités'], [duree(totalS), 'en tout'], [totalM ? km(totalM) : '–', 'parcourus']] as const).map(([v, l]) => (
                <View key={l} style={{ flex: 1, backgroundColor: couleurs.carteHaute, borderRadius: 12, padding: espace.s }}>
                  <Text style={{ fontFamily: polices.chiffre, fontSize: 22, color: couleurs.titre }}>{v}</Text>
                  <Texte doux petit>{l}</Texte>
                </View>
              ))}
            </View>
            {d.acts.length === 0 ? <Texte doux>Aucune activité ces 7 derniers jours.</Texte> : null}
            {d.acts.map((a) => (
              <View key={a.id} style={{ paddingVertical: espace.s, borderBottomWidth: 1, borderBottomColor: couleurs.bordure }}>
                <Texte gras>{SPORTS[a.sport] ?? a.sport ?? 'Activité'}{a.nom ? <Texte doux> · {a.nom}</Texte> : null}</Texte>
                <Texte doux petit>
                  {new Date(a.debut).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'short' })}
                  {a.duree_s ? ` · ${duree(a.duree_s)}` : ''}{Number(a.distance_m) > 0 ? ` · ${km(Number(a.distance_m))}` : ''}
                  {a.fc_moy ? ` · FC ${Math.round(a.fc_moy)} bpm (max ${Math.round(a.fc_max)})` : ''}
                </Texte>
              </View>
            ))}
            {pour === 'adherent' ? (
              <>
                <Pressable onPress={() => partager(!d.cx.partage_coach)} style={{ flexDirection: 'row', alignItems: 'center', gap: espace.s, marginTop: espace.m }}>
                  <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center',
                    borderColor: d.cx.partage_coach ? couleurs.vert : couleurs.bordure, backgroundColor: d.cx.partage_coach ? couleurs.vert : 'transparent' }}>
                    {d.cx.partage_coach ? <Text style={{ color: couleurs.surPrimaire, fontWeight: '700' }}>✓</Text> : null}
                  </View>
                  <Texte style={{ flex: 1 }}>J'accepte que Patrice et Christophe voient ces activités pour adapter mon suivi</Texte>
                </Pressable>
                <View style={{ flexDirection: 'row', gap: espace.s, marginTop: espace.m }}>
                  <Bouton titre={occupe ? '…' : 'Actualiser'} variante="contour" onPress={actualiser} desactive={occupe} style={{ flex: 1 }} />
                  <Bouton titre="Déconnecter Strava" variante="contour" onPress={deconnecter} desactive={occupe} style={{ flex: 1 }} />
                </View>
              </>
            ) : null}
          </>
        )}
        {msg?.t ? <Texte petit style={{ color: msg.ok ? couleurs.vert : couleurs.rouge, marginTop: espace.s }}>{msg.t}</Texte> : null}
        <Text style={{ color: ORANGE_STRAVA, fontFamily: polices.gras, fontSize: 11, marginTop: espace.m, textAlign: 'right' }}>Compatible avec Strava</Text>
      </Carte>
    </>
  );
}
