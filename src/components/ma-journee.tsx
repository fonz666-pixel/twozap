import { router } from 'expo-router';
import { Droplets, Footprints, HeartPulse, MessageCircle, Moon, Play, Check, ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Carte, SousTitre, Texte } from '@/components/ui';
import { useChargement, verifier } from '@/lib/donnees';
import { heure } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { aujourdhui, chargerSemaine, jourIso, JOURS, lundiIso } from '@/metier/programme';
import { arrondi, couleurs, espace, polices } from '@/theme';

type Habitudes = { eau: boolean; sommeil: boolean; pas: boolean };

/**
 * « Ma journée » (cahier des charges, écran 1) : séance du jour à démarrer,
 * habitudes à cocher, résumé de la montre, dernier message du coach.
 */
export function MaJournee({ adherentId }: { adherentId: string }) {
  const { donnees: d, recharger } = useChargement(async () => {
    const [semaine, habitudes, montre, message, bilan] = await Promise.all([
      chargerSemaine(adherentId),
      supabase.from('habitudes').select('eau, sommeil, pas').eq('adherent_id', adherentId).eq('date', aujourdhui()).then(verifier),
      supabase.from('device_data').select('type, date, valeur').eq('adherent_id', adherentId)
        .gte('date', new Date(Date.now() - 3 * 86400000).toISOString().slice(0, 10)).order('date', { ascending: false }).then(verifier),
      supabase.from('messages').select('texte, created_at, lu, auteur:profiles(prenom, role)').eq('adherent_id', adherentId)
        .order('created_at', { ascending: false }).limit(10).then(verifier),
      supabase.from('bilans_hebdo').select('id').eq('adherent_id', adherentId).eq('semaine', lundiIso()).then(verifier),
    ]);
    const dernier = (t: string) => (montre as any[]).find((m) => m.type === t)?.valeur ?? null;
    const duCoach = (message as any[]).filter((m) => m.auteur?.role !== 'adherent');
    return {
      semaine,
      habitudes: ((habitudes as any[])[0] ?? { eau: false, sommeil: false, pas: false }) as Habitudes,
      montre: { pas: dernier('pas'), sommeil: dernier('sommeil_h'), fc: dernier('fc_repos') },
      message: duCoach[0] ?? null,
      nonLus: duCoach.filter((m) => !m.lu).length,
      bilanFait: (bilan as any[]).length > 0,
    };
  }, [adherentId]);
  const [hab, setHab] = useState<Habitudes | null>(null);
  const habitudes = hab ?? d?.habitudes;

  async function cocher(k: keyof Habitudes) {
    if (!habitudes) return;
    const nouv = { ...habitudes, [k]: !habitudes[k] };
    setHab(nouv);
    const { error } = await supabase.from('habitudes').upsert({ adherent_id: adherentId, date: aujourdhui(), ...nouv });
    if (error) { setHab(habitudes); }
  }

  if (!d) return null;
  const s = d.semaine?.duJour;
  const fait = s?.fait?.statut === 'termine';
  return (
    <>
      {/* Séance du jour */}
      {s ? (
        <Pressable onPress={() => router.push({ pathname: '/seance/[id]', params: { id: s.id } })}
          style={({ pressed }) => [{ borderRadius: arrondi.l, padding: espace.xl, marginBottom: espace.m, backgroundColor: fait ? couleurs.carte : couleurs.primaire,
                   borderWidth: 1, borderColor: fait ? couleurs.bordure : couleurs.primaire }, pressed && { opacity: 0.85 }]}>
          <Text style={{ fontFamily: polices.moyen, fontSize: 12, letterSpacing: 1.5, textTransform: 'uppercase', color: fait ? couleurs.texteDoux : couleurs.surPrimaire }}>
            Séance du jour · semaine {d.semaine!.semaine}
          </Text>
          <Text style={{ fontFamily: polices.titre, fontSize: 30, textTransform: 'uppercase', color: fait ? couleurs.titre : couleurs.surPrimaire, marginTop: 4 }}>
            {s.seance_type.nom}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: espace.m }}>
            <Text style={{ fontFamily: polices.moyen, color: fait ? couleurs.texteDoux : couleurs.surPrimaire }}>
              {fait ? 'Validée, bravo !' : `${s.seance_type.duree_min} min · ${d.semaine!.programme.nom}`}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: fait ? couleurs.vert : couleurs.surPrimaire, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 }}>
              {fait ? <Check size={16} color={couleurs.surPrimaire} /> : <Play size={14} color={couleurs.primaire} fill={couleurs.primaire} />}
              <Text style={{ fontFamily: polices.gras, color: fait ? couleurs.surPrimaire : couleurs.primaire }}>{fait ? 'Revoir' : s.fait ? 'Reprendre' : 'Démarrer'}</Text>
            </View>
          </View>
        </Pressable>
      ) : d.semaine ? (
        <Carte>
          <Texte gras>Jour de repos</Texte>
          <Texte doux petit>
            Prochaine séance : {d.semaine.seances.find((x) => x.jour > jourIso())
              ? `${JOURS[d.semaine.seances.find((x) => x.jour > jourIso())!.jour]}`
              : 'la semaine prochaine'}
          </Texte>
        </Carte>
      ) : null}
      {d.semaine?.enRetard.length ? (
        <Carte onPress={() => router.push({ pathname: '/seance/[id]', params: { id: d.semaine!.enRetard[0].id } })} accent={couleurs.orange}>
          <Texte>Séance de {JOURS[d.semaine.enRetard[0].jour].toLowerCase()} à rattraper : <Texte gras>{d.semaine.enRetard[0].seance_type.nom}</Texte></Texte>
        </Carte>
      ) : null}

      {/* Bilan hebdomadaire : proposé du vendredi au dimanche */}
      {!d.bilanFait && jourIso() >= 5 ? (
        <Carte onPress={() => router.push('/bilan-hebdo')} accent={couleurs.jaune} style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <Texte gras>Mon bilan de la semaine</Texte>
            <Texte doux petit>Poids, énergie, sommeil : 2 minutes pour votre coach</Texte>
          </View>
          <ChevronRight size={20} color={couleurs.texteDoux} />
        </Carte>
      ) : null}

      {/* Message du coach */}
      {d.message ? (
        <Carte onPress={() => router.push('/messages')} style={{ flexDirection: 'row', gap: espace.m, alignItems: 'center' }}>
          <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: couleurs.primaire, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontFamily: polices.titre, fontSize: 20, color: couleurs.surPrimaire }}>{(d.message.auteur?.prenom ?? 'C')[0]}</Text>
            {d.nonLus ? <View style={{ position: 'absolute', top: -2, right: -2, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: couleurs.rouge, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: '#fff', fontSize: 11, fontFamily: polices.gras }}>{d.nonLus}</Text></View> : null}
          </View>
          <View style={{ flex: 1 }}>
            <Texte gras>{d.message.auteur?.prenom ?? 'Votre coach'} <Texte doux petit>· {heure(d.message.created_at)}</Texte></Texte>
            <Texte numberOfLines={2}>{d.message.texte}</Texte>
          </View>
          <ChevronRight size={20} color={couleurs.texteDoux} />
        </Carte>
      ) : (
        <Carte onPress={() => router.push('/messages')} style={{ flexDirection: 'row', gap: espace.m, alignItems: 'center' }}>
          <MessageCircle size={22} color={couleurs.primaire} />
          <Texte style={{ flex: 1 }}>Écrire à mon coach</Texte>
          <ChevronRight size={20} color={couleurs.texteDoux} />
        </Carte>
      )}

      {/* Habitudes du jour */}
      <SousTitre>Mes habitudes du jour</SousTitre>
      <View style={{ flexDirection: 'row', gap: espace.s, marginBottom: espace.m }}>
        {([['eau', 'Eau 1,5 L', Droplets], ['sommeil', 'Sommeil 7 h', Moon], ['pas', '8 000 pas', Footprints]] as const).map(([k, l, Icone]) => {
          const ok = habitudes?.[k];
          return (
            <Pressable key={k} onPress={() => cocher(k)} style={{ flex: 1, alignItems: 'center', gap: 6, paddingVertical: espace.m, borderRadius: arrondi.m,
              backgroundColor: ok ? couleurs.primaireClair : couleurs.carte, borderWidth: 1, borderColor: ok ? couleurs.primaire : couleurs.bordure }}>
              <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: ok ? couleurs.primaire : couleurs.carteHaute }}>
                {ok ? <Check size={18} color={couleurs.surPrimaire} /> : <Icone size={18} color={couleurs.texteDoux} />}
              </View>
              <Text style={{ fontFamily: polices.moyen, fontSize: 12, color: ok ? couleurs.primaire : couleurs.texte }}>{l}</Text>
            </Pressable>
          );
        })}
      </View>

      {/* Montre */}
      {d.montre.pas !== null || d.montre.sommeil !== null || d.montre.fc !== null ? (
        <Carte onPress={() => router.push('/progression')}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: espace.s }}>
            <Texte doux petit>MA MONTRE</Texte>
            <Texte doux petit>Apple Santé / Health Connect</Texte>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            {([[Footprints, d.montre.pas ? Number(d.montre.pas).toLocaleString('fr-FR') : '–', 'pas', couleurs.bleu],
               [Moon, d.montre.sommeil ? `${String(d.montre.sommeil).replace('.', ',')} h` : '–', 'sommeil', '#B48CFF'],
               [HeartPulse, d.montre.fc ? `${d.montre.fc}` : '–', 'FC repos', couleurs.rouge]] as const).map(([Icone, v, l, c]) => (
              <View key={l} style={{ alignItems: 'center', flex: 1 }}>
                <Icone size={20} color={c} />
                <Text style={{ fontFamily: polices.chiffre, fontSize: 26, color: couleurs.titre, marginTop: 4 }}>{v}</Text>
                <Texte doux petit>{l}</Texte>
              </View>
            ))}
          </View>
        </Carte>
      ) : null}
    </>
  );
}
