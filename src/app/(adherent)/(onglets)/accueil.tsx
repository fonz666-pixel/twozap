import { router } from 'expo-router';
import { ChevronRight, Flame, TrendingDown, TrendingUp } from 'lucide-react-native';
import { Image, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { Anneau } from '@/components/anneau';
import { CarteNotifications } from '@/components/carte-notifications';
import { MaJournee } from '@/components/ma-journee';
import { MediaVue } from '@/components/media';
import { Bouton, Carte, Ecran, Pastille, SousTitre, Texte } from '@/components/ui';
import { useChargement, verifier } from '@/lib/donnees';
import { dateCourte, dateLongue, heure, joursEntre, nombre } from '@/lib/format';
import { chargerResumeAdherent } from '@/lib/requetes';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { dateFinCarnet } from '@/metier/carnet';
import { chargerSemaine } from '@/metier/programme';
import { promoVisible, type Promo } from '@/metier/promos';
import { arrondi, couleurs, espace, polices } from '@/theme';

/** Lundi 0 h de la semaine de la date donnée (heure locale de l'appareil). */
function lundi(d: Date) {
  const l = new Date(d); l.setHours(0, 0, 0, 0);
  l.setDate(l.getDate() - ((l.getDay() + 6) % 7));
  return l;
}

/** Nombre de semaines d'affilée (avant celle-ci) où l'objectif de séances a été tenu. */
function serie(dates: string[], parSemaine: number) {
  const base = lundi(new Date());
  let n = 0;
  for (let k = 1; k <= 52; k++) {
    const debut = new Date(base.getTime() - k * 7 * 86400000), fin = new Date(debut.getTime() + 7 * 86400000);
    const faites = dates.filter((d) => { const t = new Date(d); return t >= debut && t < fin; }).length;
    if (faites >= parSemaine) n++; else break;
  }
  return n;
}

/** Fond dégradé (cartes « héros » et promos). */
export function Degrade({ de, a, id }: { de: string; a: string; id: string }) {
  return (
    <Svg style={{ position: 'absolute', top: 0, left: 0 }} width="100%" height="100%">
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={de} />
          <Stop offset="1" stopColor={a} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  );
}

/** Accueil de l'adhérent : anneaux du jour, série, mot du coach, prochaine séance, progrès, promos. */
export default function Accueil() {
  const { adherentId, profil, deconnexion } = useSession();
  const { donnees: d, erreur, chargement, recharger } = useChargement(async () => {
    const depuis = new Date(Date.now() - 60 * 7 * 86400000).toISOString();
    const [resume, seances, forme, mot, mesures, programme, evenements] = await Promise.all([
      chargerResumeAdherent(adherentId!),
      supabase.from('sessions').select('date').eq('adherent_id', adherentId!).gte('date', depuis).then(verifier),
      supabase.from('readiness_checks').select('date, score').eq('adherent_id', adherentId!).order('date', { ascending: false }).limit(1).then(verifier),
      supabase.from('sessions').select('date, note_coach, coach:profiles(prenom)').eq('adherent_id', adherentId!)
        .not('note_coach', 'is', null).order('date', { ascending: false }).limit(1).then(verifier),
      supabase.from('measurements').select('type, valeur, assessment:assessments(date)').eq('adherent_id', adherentId!)
        .in('type', ['masse_grasse', 'poids', 'masse_musculaire']).then(verifier),
      chargerSemaine(adherentId!),
      supabase.from('evenements').select('id, titre, accroche, categorie, debut, visuel_url, public_cible').eq('actif', true)
        .order('debut', { ascending: true, nullsFirst: false }).then(verifier),
    ]);
    return { ...resume, seances: (seances as any[]).map((s) => s.date as string), forme: (forme as any[])[0] ?? null,
             mot: (mot as any[])[0] ?? null, mesures: mesures as any[], programme,
             evenements: (evenements as any[]).filter((e) => !e.debut || new Date(e.debut) > new Date()) };
  }, [adherentId]);

  if (!adherentId) {
    return (
      <Ecran titre="Bienvenue">
        <Texte>Votre fiche adhérent n'est pas encore créée. Votre coach s'en occupe.</Texte>
        <Bouton titre="Se déconnecter" variante="contour" onPress={deconnexion} style={{ marginTop: espace.l }} />
      </Ecran>
    );
  }

  const maintenant = new Date();
  const promos = d
    ? (d.promos as Promo[]).filter((p) =>
        promoVisible(p, {
          public: d.adherent.public_cible,
          carnetBientotVide: d.carnetBientotVide,
          nouveau: joursEntre(new Date(d.adherent.date_entree), maintenant) < 30,
          inactif: d.derniereSeance ? joursEntre(new Date(d.derniereSeance), maintenant) > Number(d.reglages.alerte_inactif_jours ?? 14) : true,
        }),
      )
    : [];
  const video = d?.contenus.find((c) => c.mis_en_avant) ?? d?.contenus.find((c) => c.type === 'video');
  const fin = d ? dateFinCarnet(d.solde, Number(d.adherent.frequence_cible)) : null;

  // Semaine en cours : séances faites + réservées, rapportées à l'objectif hebdomadaire.
  // Avec un programme Zapata : séances du programme faites sur prévues ; sinon fréquence cible du coach.
  const prog = d?.programme;
  const cible = prog ? prog.seances.length : Math.max(1, Math.round(Number(d?.adherent.frequence_cible ?? 2)));
  const debutSemaine = lundi(maintenant), finSemaine = new Date(debutSemaine.getTime() + 7 * 86400000);
  const faites = prog ? prog.seances.filter((x) => x.fait?.statut === 'termine').length
    : d ? d.seances.filter((s) => new Date(s) >= debutSemaine).length : 0;
  const prevues = prog ? 0 : d ? d.reservations.filter((r: any) => new Date(r.slot.debut) < finSemaine).length : 0;
  const nSerie = d ? serie(d.seances, cible) : 0;
  const carnet = d?.achats.filter((a) => a.seances_restantes > 0)[0] ?? d?.achats[d.achats.length - 1];
  const formeRecente = d?.forme && joursEntre(new Date(d.forme.date), maintenant) <= 1 ? d.forme : null;

  // Progrès raconté : masse grasse (sinon poids) entre le premier et le dernier bilan.
  const evolution = (() => {
    if (!d) return null;
    for (const type of ['masse_grasse', 'poids']) {
      const l = d.mesures.filter((m) => m.type === type && m.assessment?.date).sort((x, y) => x.assessment.date.localeCompare(y.assessment.date));
      if (l.length >= 2) return { type, ecart: Number(l[l.length - 1].valeur) - Number(l[0].valeur), depuis: l[0].assessment.date };
    }
    return null;
  })();
  const prochaine = d?.prochaineReservation;
  const dansJours = prochaine ? joursEntre(new Date(new Date().setHours(0, 0, 0, 0)), new Date(new Date(prochaine.slot.debut).setHours(0, 0, 0, 0))) : 0;

  return (
    <Ecran titre={`Bonjour ${profil?.prenom ?? ''}`} chargement={chargement && !d} erreur={erreur} recharger={recharger}>
      {d ? (
        <>
          <View style={{ flexDirection: 'row', gap: espace.s, marginBottom: espace.m }}>
            <Pressable onPress={() => router.push('/mon-profil')} style={{ paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: couleurs.bordure, backgroundColor: couleurs.carte }}>
              <Texte petit gras>Mon profil</Texte>
            </Pressable>
            <Pressable onPress={() => router.push('/guide')} style={{ paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: couleurs.bordure, backgroundColor: couleurs.carte }}>
              <Texte petit gras>Guide</Texte>
            </Pressable>
          </View>
          <CarteNotifications discret />
          <MaJournee adherentId={adherentId} />

          {/* Héros : la semaine en un coup d'œil */}
          <View style={{ borderRadius: arrondi.l, overflow: 'hidden', padding: espace.xl, marginBottom: espace.m, borderWidth: 1, borderColor: couleurs.bordure }}>
            <Degrade id="heros" de="#2C1C12" a="#140D09" />
            <Text style={{ fontFamily: polices.moyen, color: couleurs.texteDoux, fontSize: 12, letterSpacing: 1.5, textTransform: 'uppercase' }}>Ma semaine</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: espace.xl, marginTop: espace.m }}>
              <Anneau id="semaine" part={(faites + prevues) / cible} taille={136} epaisseur={14}
                valeur={`${faites + prevues}/${cible}`} legende="séances" />
              <View style={{ flex: 1, gap: espace.m }}>
                <View>
                  <Texte gras style={{ fontSize: 17 }}>
                    {faites + prevues >= cible ? 'Objectif de la semaine en poche' : prog ? `Encore ${cible - faites} séance${cible - faites > 1 ? 's' : ''} au programme` : `Encore ${cible - faites - prevues} à caler`}
                  </Texte>
                  <Texte doux petit>{prog ? `Programme Zapata · semaine ${prog.semaine}` : `${faites} faite${faites > 1 ? 's' : ''} · ${prevues} réservée${prevues > 1 ? 's' : ''}`}</Texte>
                </View>
                {nSerie > 0 ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: couleurs.primaireClair, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 }}>
                    <Flame size={16} color={couleurs.primaire} />
                    <Text style={{ fontFamily: polices.gras, color: couleurs.primaire, fontSize: 13 }}>{nSerie} semaine{nSerie > 1 ? 's' : ''} d'affilée</Text>
                  </View>
                ) : null}
              </View>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-around', marginTop: espace.xl }}>
              <Pressable onPress={() => router.push('/progression')} style={{ alignItems: 'center' }}>
                <Anneau id="forme" part={formeRecente ? formeRecente.score / 100 : 0} taille={78} epaisseur={8}
                  couleur={couleurs.vert} couleur2="#9BF0C4" valeur={formeRecente ? String(formeRecente.score) : '–'} />
                <Texte doux petit style={{ marginTop: 6 }}>Forme du jour</Texte>
              </Pressable>
              <Pressable onPress={() => router.push('/seances')} style={{ alignItems: 'center' }}>
                <Anneau id="carnet" part={carnet ? carnet.seances_restantes / Math.max(carnet.seances_total ?? 1, 1) : 0} taille={78} epaisseur={8}
                  couleur={d.carnetBientotVide ? couleurs.rouge : couleurs.bleu} couleur2={d.carnetBientotVide ? '#FFA49C' : '#A8D8FF'} valeur={String(d.solde)} />
                <Texte doux petit style={{ marginTop: 6 }}>Séances au carnet</Texte>
              </Pressable>
              <Pressable onPress={() => router.push('/parcours')} style={{ alignItems: 'center' }}>
                <Anneau id="fidelite" part={Math.min(nSerie / 12, 1)} taille={78} epaisseur={8} valeur={String(nSerie)} />
                <Texte doux petit style={{ marginTop: 6 }}>Série (sem.)</Texte>
              </Pressable>
            </View>
            {d.carnetBientotVide ? (
              <Bouton titre="Renouveler mon carnet" onPress={() => router.push('/boutique')} style={{ marginTop: espace.l }} />
            ) : fin ? (
              <Texte doux petit style={{ marginTop: espace.l, textAlign: 'center' }}>Carnet suffisant jusqu'au {dateLongue(fin)} à votre rythme.</Texte>
            ) : null}
          </View>

          {/* Prochaine séance */}
          {prochaine ? (
            <Carte onPress={() => router.push('/seances')} style={{ flexDirection: 'row', alignItems: 'center', gap: espace.l }}>
              <View style={{ width: 58, paddingVertical: 8, borderRadius: arrondi.s, backgroundColor: couleurs.primaire, alignItems: 'center' }}>
                <Text style={{ fontFamily: polices.chiffre, fontSize: 28, color: couleurs.surPrimaire, lineHeight: 30 }}>
                  {new Date(prochaine.slot.debut).toLocaleDateString('fr-FR', { day: 'numeric', timeZone: 'Europe/Paris' })}
                </Text>
                <Text style={{ fontFamily: polices.gras, fontSize: 11, color: couleurs.surPrimaire, textTransform: 'uppercase' }}>
                  {new Date(prochaine.slot.debut).toLocaleDateString('fr-FR', { month: 'short', timeZone: 'Europe/Paris' }).replace('.', '')}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Texte doux petit>{dansJours === 0 ? "Aujourd'hui" : dansJours === 1 ? 'Demain' : `Dans ${dansJours} jours`} · {heure(prochaine.slot.debut)}</Texte>
                <Texte gras style={{ fontSize: 17 }}>{prochaine.slot.activity?.nom ?? 'Séance'}</Texte>
                {prochaine.avantage_id ? <Pastille texte="Offerte" couleur={couleurs.jaune} /> : null}
              </View>
              <ChevronRight size={20} color={couleurs.texteDoux} />
            </Carte>
          ) : (
            <Carte onPress={() => router.push('/seances')} style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Texte style={{ flex: 1 }}>Aucune séance réservée. <Texte gras style={{ color: couleurs.primaire }}>Réserver</Texte></Texte>
              <ChevronRight size={20} color={couleurs.texteDoux} />
            </Carte>
          )}

          {/* Le mot du coach */}
          {d.mot ? (
            <Carte>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: espace.m, marginBottom: espace.s }}>
                <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: couleurs.primaire, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ fontFamily: polices.titre, fontSize: 20, color: couleurs.surPrimaire }}>{(d.mot.coach?.prenom ?? 'C')[0]}</Text>
                </View>
                <View>
                  <Texte gras>Le mot de {d.mot.coach?.prenom ?? 'votre coach'}</Texte>
                  <Texte doux petit>après la séance du {dateCourte(d.mot.date)}</Texte>
                </View>
              </View>
              <Texte style={{ fontStyle: 'italic' }}>« {d.mot.note_coach} »</Texte>
            </Carte>
          ) : null}

          {/* Progrès raconté */}
          {evolution ? (
            <Carte onPress={() => router.push('/progression')} style={{ flexDirection: 'row', alignItems: 'center', gap: espace.m }}>
              <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: (evolution.ecart <= 0 ? couleurs.vert : couleurs.orange) + '22', alignItems: 'center', justifyContent: 'center' }}>
                {evolution.ecart <= 0 ? <TrendingDown size={22} color={couleurs.vert} /> : <TrendingUp size={22} color={couleurs.orange} />}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: polices.chiffre, fontSize: 26, color: couleurs.titre }}>
                  {evolution.ecart > 0 ? '+' : '−'}{nombre(Math.abs(evolution.ecart))} kg
                </Text>
                <Texte doux petit>{evolution.type === 'masse_grasse' ? 'de masse grasse' : 'sur la balance'} depuis le {dateLongue(evolution.depuis)}</Texte>
              </View>
              <ChevronRight size={20} color={couleurs.texteDoux} />
            </Carte>
          ) : null}

          {/* Promos en carrousel */}
          {promos.length ? (
            <>
              <SousTitre>Pour vous</SousTitre>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: espace.m, paddingBottom: espace.s }}>
                {promos.map((p) => (
                  <Pressable key={p.id} disabled={!(p as any).lien} onPress={() => Linking.openURL((p as any).lien)}
                    style={{ width: 270, minHeight: 160, borderRadius: arrondi.l, overflow: 'hidden', padding: espace.l, justifyContent: 'flex-end' }}>
                    {(p as any).visuel_url ? (
                      <>
                        <Image source={{ uri: (p as any).visuel_url }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} resizeMode="cover" />
                        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(17,11,8,0.45)' }} />
                      </>
                    ) : <Degrade id={`p${p.id}`} de={couleurs.jaune} a={couleurs.primaireFonce} />}
                    <Text style={{ fontFamily: polices.titre, fontSize: 24, color: couleurs.surPrimaire, textTransform: 'uppercase' }}>{p.titre}</Text>
                    {p.texte ? <Text style={{ fontFamily: polices.moyen, color: couleurs.surPrimaire, marginTop: 4 }}>{p.texte}</Text> : null}
                    {p.code ? (
                      <View style={{ alignSelf: 'flex-start', marginTop: espace.s, backgroundColor: couleurs.surPrimaire, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
                        <Text style={{ fontFamily: polices.gras, color: couleurs.jaune, fontSize: 12, letterSpacing: 1 }}>{p.code}</Text>
                      </View>
                    ) : null}
                  </Pressable>
                ))}
              </ScrollView>
            </>
          ) : null}

          {/* Stages et événements */}
          {d.evenements.length ? (
            <>
              <SousTitre>Stages et événements</SousTitre>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: espace.m, paddingBottom: espace.s }}>
                {d.evenements.map((e: any) => (
                  <Pressable key={e.id} onPress={() => router.push({ pathname: '/evenements', params: { id: e.id } })}
                    style={{ width: 250, minHeight: 150, borderRadius: arrondi.l, overflow: 'hidden', padding: espace.l, justifyContent: 'flex-end', backgroundColor: couleurs.carteHaute }}>
                    {e.visuel_url ? (
                      <>
                        <Image source={{ uri: e.visuel_url }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} resizeMode="cover" />
                        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(17,11,8,0.5)' }} />
                      </>
                    ) : <Degrade id={`e${e.id}`} de="#3A2416" a="#0E0907" />}
                    <Texte petit style={{ color: couleurs.jaune }}>
                      {e.public_cible === 'entreprises' ? 'Pour votre entreprise' : e.debut ? dateLongue(e.debut) : 'Sur demande'}
                    </Texte>
                    <Texte gras style={{ fontSize: 17, color: couleurs.titre }}>{e.titre}</Texte>
                    {e.accroche ? <Texte doux petit numberOfLines={2}>{e.accroche}</Texte> : null}
                  </Pressable>
                ))}
              </ScrollView>
            </>
          ) : null}

          {/* Vidéo / actu du moment */}
          {video ? (
            <>
              <SousTitre>{video.type === 'video' ? 'La vidéo du moment' : 'À la une'}</SousTitre>
              {video.visuel_url || video.url ? <MediaVue url={video.visuel_url || video.url} hauteur={200} /> : null}
              <Texte gras style={{ fontSize: 17, marginTop: espace.s }}>{video.titre}</Texte>
              {video.resume ? <Texte doux petit>{video.resume}</Texte> : null}
            </>
          ) : null}
          <Bouton titre="Toutes les actus" variante="contour" onPress={() => router.push('/actus')} style={{ marginTop: espace.m }} />

          <Bouton titre="Visite guidée de l'appli" variante="contour" onPress={() => router.push('/visite')} style={{ marginTop: espace.xl }} />
          <Pressable onPress={deconnexion} style={{ alignSelf: 'center', marginTop: espace.m, padding: espace.s }}>
            <Texte doux petit>Se déconnecter</Texte>
          </Pressable>
        </>
      ) : null}
    </Ecran>
  );
}
