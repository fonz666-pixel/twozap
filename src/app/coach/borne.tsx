import { router } from 'expo-router';
import { Lock } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Logo } from '@/components/fresque';
import { QrCode } from '@/components/qr';
import { Bouton, Texte } from '@/components/ui';
import { adresseSite } from '@/config';
import { heure } from '@/lib/format';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { arrondi, couleurs, espace, polices } from '@/theme';

type Seance = { id: string; debut: string; fin: string; capacite: number; activite: string; coach: string; prevus: number; arrives: number };

/**
 * Mode « borne » pour la tablette de l'accueil : grand QR code à scanner en arrivant,
 * heure, séances du moment avec le nombre d'arrivés (aucun nom : l'écran est vu de tous).
 * Mise à jour toutes les 30 s ; l'écran reste allumé ; sortie protégée par le mot de passe du coach.
 */
export default function Borne() {
  const { profil } = useSession();
  const { width, height } = useWindowDimensions();
  const paysage = width > height;
  const [code, setCode] = useState<string | null>(null);
  const [seances, setSeances] = useState<Seance[]>([]);
  const [maintenant, setMaintenant] = useState(new Date());
  const [sortie, setSortie] = useState(false);
  const [mdp, setMdp] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);

  async function charger() {
    const depuis = new Date(Date.now() - 30 * 60000);
    const finJour = new Date(); finJour.setHours(23, 59, 59, 999);
    const [c, s] = await Promise.all([
      supabase.rpc('code_accueil', { p_nouveau: false }),
      supabase.from('slots')
        .select('id, debut, fin, capacite, activity:activities(nom), coach:profiles!slots_coach_id_fkey(prenom), bookings(statut), invites(statut)')
        .gte('fin', depuis.toISOString()).lte('debut', finJour.toISOString()).order('debut').limit(8),
    ]);
    if (!c.error) setCode(c.data as string);
    if (!s.error) {
      setSeances((s.data as any[]).map((x) => {
        const resas = (x.bookings ?? []).filter((b: any) => ['reservee', 'honoree'].includes(b.statut));
        const inv = (x.invites ?? []).filter((i: any) => i.statut !== 'annule');
        return {
          id: x.id, debut: x.debut, fin: x.fin, capacite: x.capacite, activite: x.activity?.nom ?? 'Séance', coach: x.coach?.prenom ?? '',
          prevus: resas.length + inv.length, arrives: resas.filter((b: any) => b.statut === 'honoree').length + inv.filter((i: any) => i.statut === 'venu').length,
        };
      }));
    }
  }

  useEffect(() => {
    charger();
    const donnees = setInterval(charger, 30000);
    const horloge = setInterval(() => setMaintenant(new Date()), 15000);
    return () => { clearInterval(donnees); clearInterval(horloge); };
  }, []);

  // Sur la tablette (navigateur ou appli installée) : l'écran ne se met pas en veille.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof navigator === 'undefined' || !('wakeLock' in navigator)) return;
    let verrou: any = null;
    const prendre = () => (navigator as any).wakeLock.request('screen').then((v: any) => { verrou = v; }).catch(() => {});
    prendre();
    const revenir = () => { if (document.visibilityState === 'visible') prendre(); };
    document.addEventListener('visibilitychange', revenir);
    return () => { document.removeEventListener('visibilitychange', revenir); verrou?.release?.(); };
  }, []);

  async function quitter() {
    setErreur(null);
    if (!profil?.email) return router.replace('/coach');
    const { error } = await supabase.auth.signInWithPassword({ email: profil.email, password: mdp });
    if (error) return setErreur('Mot de passe incorrect.');
    router.replace('/coach');
  }

  const tailleQr = Math.min(paysage ? height * 0.55 : width * 0.62, 420);
  const enCours = (s: Seance) => new Date(s.debut) <= maintenant && new Date(s.fin) > maintenant;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: couleurs.fond }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, padding: espace.xl, gap: espace.xl, flexDirection: paysage ? 'row' : 'column', alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ alignItems: 'center', gap: espace.l, flex: paysage ? 1 : undefined }}>
          <Logo taille={paysage ? 56 : 48} sousTitre="Bienvenue" />
          <View style={{ padding: espace.m, backgroundColor: '#FFFFFF', borderRadius: arrondi.l }}>
            {code ? <QrCode valeur={`${adresseSite()}/pointer?c=${code}`} taille={tailleQr} /> : <View style={{ width: tailleQr, height: tailleQr }} />}
          </View>
          <Text style={{ fontFamily: polices.titre, fontSize: 30, color: couleurs.titre, textAlign: 'center', textTransform: 'uppercase' }}>
            Scannez en arrivant
          </Text>
          <Texte doux style={{ textAlign: 'center', maxWidth: 420 }}>
            Ouvrez l'appareil photo de votre téléphone et visez le code : votre présence est enregistrée.
          </Texte>
        </View>

        <View style={{ flex: paysage ? 1 : undefined, alignSelf: 'stretch', gap: espace.m, maxWidth: 560 }}>
          <Text style={{ fontFamily: polices.chiffre, fontSize: 64, color: couleurs.primaire, textAlign: paysage ? 'left' : 'center' }}>
            {heure(maintenant)}
          </Text>
          <Text style={{ fontFamily: polices.titre, fontSize: 22, color: couleurs.titre, textTransform: 'uppercase' }}>Séances du jour</Text>
          {seances.length === 0 ? (
            <Texte doux>Plus de séance prévue aujourd'hui.</Texte>
          ) : seances.map((s) => (
            <View key={s.id} style={{ flexDirection: 'row', alignItems: 'center', gap: espace.m, padding: espace.m, borderRadius: arrondi.m,
              backgroundColor: enCours(s) ? couleurs.primaireClair : couleurs.carte, borderWidth: 1, borderColor: enCours(s) ? couleurs.primaire : couleurs.bordure }}>
              <Text style={{ fontFamily: polices.chiffre, fontSize: 28, color: couleurs.texte, width: 82 }}>{heure(s.debut)}</Text>
              <View style={{ flex: 1 }}>
                <Texte gras>{s.activite}</Texte>
                <Texte doux petit>{enCours(s) ? 'En cours' : 'À venir'}{s.coach ? ` · avec ${s.coach}` : ''}</Texte>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={{ fontFamily: polices.chiffre, fontSize: 24, color: s.prevus > 0 && s.arrives >= s.prevus ? couleurs.vert : couleurs.texte }}>
                  {s.arrives}/{s.prevus}
                </Text>
                <Texte doux petit>arrivés</Texte>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>

      {/* Sortie discrète, protégée : la tablette est connectée avec un compte coach. */}
      {sortie ? (
        <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: '#000000CC', alignItems: 'center', justifyContent: 'center', padding: espace.xl }}>
          <View style={{ width: '100%', maxWidth: 380, backgroundColor: couleurs.carteHaute, borderRadius: arrondi.l, padding: espace.xl, gap: espace.m }}>
            <Texte gras>Quitter le mode borne</Texte>
            <Texte doux petit>Mot de passe du compte coach ({profil?.email}) :</Texte>
            <TextInput value={mdp} onChangeText={setMdp} secureTextEntry autoFocus onSubmitEditing={quitter}
              style={{ borderWidth: 1, borderColor: couleurs.bordure, borderRadius: arrondi.m, padding: espace.m, color: couleurs.texte, fontFamily: polices.texte }} />
            {erreur ? <Texte petit style={{ color: couleurs.rouge }}>{erreur}</Texte> : null}
            <Bouton titre="Quitter" onPress={quitter} />
            <Bouton titre="Rester en mode borne" variante="contour" onPress={() => { setSortie(false); setMdp(''); setErreur(null); }} />
          </View>
        </View>
      ) : (
        <Pressable onLongPress={() => setSortie(true)} delayLongPress={1500} hitSlop={12}
          style={{ position: 'absolute', right: espace.m, bottom: espace.m, padding: espace.s, opacity: 0.35 }}>
          <Lock size={18} color={couleurs.texteDoux} />
        </Pressable>
      )}
    </SafeAreaView>
  );
}
