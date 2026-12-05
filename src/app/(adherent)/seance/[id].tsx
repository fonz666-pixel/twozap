import { router, useLocalSearchParams } from 'expo-router';
import { Check, ChevronLeft, PlayCircle, Timer, Trophy } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Linking, Pressable, Text, TextInput, View } from 'react-native';

import { Bouton, Carte, Ecran, Texte } from '@/components/ui';
import { useChargement, verifier } from '@/lib/donnees';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { arrondi, couleurs, espace, polices } from '@/theme';

type Saisie = { charge: string; reps: string; fait: boolean };
const RESSENTIS = ['', 'Très dur', 'Dur', 'Correct', 'Bien', 'Excellent'];

/**
 * Séance guidée (cahier des charges, écran 2) : exercices du programme Zapata,
 * saisie charge et répétitions série par série, minuteur de repos, ressenti, records.
 * L'id est celui de la séance du programme (programme_seances).
 */
export default function SeanceGuidee() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { adherentId } = useSession();
  const [saisies, setSaisies] = useState<Record<string, Saisie>>({});
  const [entrainement, setEntrainement] = useState<string | null>(null);
  const [repos, setRepos] = useState<{ fin: number; total: number } | null>(null);
  const [maintenant, setMaintenant] = useState(Date.now());
  const [ressenti, setRessenti] = useState(0);
  const [resultat, setResultat] = useState<{ records: { exercice: string; charge: number; ancien: number }[] } | null>(null);
  const [erreurAction, setErreurAction] = useState<string | null>(null);

  const { donnees: d, erreur, chargement } = useChargement(async () => {
    const ps = await supabase.from('programme_seances')
      .select('id, semaine, jour, seance_type:seances_types(id, nom, description, duree_min, seance_exercices(id, ordre, series, repetitions, charge_kg, repos_s, consigne, exercice:exercices(id, nom, consigne, video_url, materiel)))')
      .eq('id', id).single().then(verifier);
    const deja = await supabase.from('entrainements').select('id, statut, ressenti, series_realisees(exercice_id, numero, charge_kg, repetitions)')
      .eq('programme_seance_id', id).eq('adherent_id', adherentId!).order('debut', { ascending: false }).limit(1).then(verifier);
    return { ps: ps as any, deja: (deja as any[])[0] ?? null };
  }, [id, adherentId]);

  // Reprise d'une séance commencée (ou relecture d'une séance validée).
  useEffect(() => {
    if (!d?.deja) return;
    setEntrainement(d.deja.id);
    const s: Record<string, Saisie> = {};
    for (const r of d.deja.series_realisees) s[`${r.exercice_id}-${r.numero}`] = { charge: r.charge_kg?.toString() ?? '', reps: r.repetitions?.toString() ?? '', fait: true };
    setSaisies((avant) => ({ ...s, ...avant }));
  }, [d]);

  // Minuteur de repos.
  useEffect(() => {
    if (!repos) return;
    const t = setInterval(() => { setMaintenant(Date.now()); if (Date.now() >= repos.fin) setRepos(null); }, 250);
    return () => clearInterval(t);
  }, [repos]);

  const exercices = ((d?.ps.seance_type.seance_exercices ?? []) as any[]).sort((a, b) => a.ordre - b.ordre);
  const termine = d?.deja?.statut === 'termine' || !!resultat;
  const total = exercices.reduce((n, e) => n + e.series, 0);
  const faites = Object.values(saisies).filter((s) => s.fait).length;

  const valeur = (e: any, n: number): Saisie =>
    saisies[`${e.exercice.id}-${n}`] ?? { charge: e.charge_kg?.toString().replace('.', ',') ?? '', reps: /^\d+$/.test(e.repetitions) ? e.repetitions : '', fait: false };

  async function validerSerie(e: any, n: number) {
    setErreurAction(null);
    const v = valeur(e, n);
    let ent = entrainement;
    if (!ent) {
      const { data, error } = await supabase.from('entrainements')
        .insert({ adherent_id: adherentId, seance_type_id: d!.ps.seance_type.id, programme_seance_id: id }).select('id').single();
      if (error) return setErreurAction(error.message);
      ent = data.id; setEntrainement(ent);
    }
    const charge = v.charge ? Number(v.charge.replace(',', '.')) : null;
    const { error } = await supabase.from('series_realisees').upsert({
      entrainement_id: ent, adherent_id: adherentId, exercice_id: e.exercice.id, numero: n,
      charge_kg: Number.isFinite(charge) ? charge : null, repetitions: v.reps ? parseInt(v.reps, 10) : null,
    }, { onConflict: 'entrainement_id,exercice_id,numero' });
    if (error) return setErreurAction(error.message);
    setSaisies({ ...saisies, [`${e.exercice.id}-${n}`]: { ...v, fait: true } });
    setRepos({ fin: Date.now() + e.repos_s * 1000, total: e.repos_s });
    setMaintenant(Date.now());
  }

  async function terminer() {
    if (!entrainement || !ressenti) return;
    const { data, error } = await supabase.rpc('valider_entrainement', { p_entrainement: entrainement, p_ressenti: ressenti });
    if (error) return setErreurAction(error.message);
    setResultat(data as any);
    setRepos(null);
  }

  const reste = repos ? Math.max(0, Math.ceil((repos.fin - maintenant) / 1000)) : 0;

  return (
    <View style={{ flex: 1, backgroundColor: couleurs.fond }}>
      <Ecran titre={d?.ps.seance_type.nom ?? 'Séance'} sousTitre={d ? `${exercices.length} exercices · ${d.ps.seance_type.duree_min} min · ${faites}/${total} séries` : undefined}
        chargement={chargement && !d} erreur={erreur}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/accueil'))} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: espace.m, marginTop: -espace.s }}>
          <ChevronLeft size={18} color={couleurs.texteDoux} /><Texte doux>Retour</Texte>
        </Pressable>

        {/* Barre de progression */}
        <View style={{ height: 6, borderRadius: 3, backgroundColor: couleurs.piste, marginBottom: espace.l, overflow: 'hidden' }}>
          <View style={{ height: 6, width: `${total ? (faites / total) * 100 : 0}%`, backgroundColor: couleurs.primaire }} />
        </View>

        {resultat ? (
          <Carte style={{ alignItems: 'center', paddingVertical: espace.xl }}>
            <Trophy size={44} color={couleurs.jaune} />
            <Text style={{ fontFamily: polices.titre, fontSize: 30, color: couleurs.titre, textTransform: 'uppercase', marginTop: espace.s }}>Séance validée</Text>
            {resultat.records.length ? (
              <>
                <Texte gras style={{ color: couleurs.jaune, marginTop: espace.m }}>
                  {resultat.records.length > 1 ? `${resultat.records.length} records personnels !` : 'Nouveau record personnel !'}
                </Texte>
                {resultat.records.map((r) => (
                  <Texte key={r.exercice}>{r.exercice} : {String(r.charge).replace('.', ',')} kg <Texte doux petit>(avant {String(r.ancien).replace('.', ',')} kg)</Texte></Texte>
                ))}
              </>
            ) : <Texte doux style={{ marginTop: espace.s }}>Bravo, votre coach la voit dans votre suivi.</Texte>}
            <Bouton titre="Terminer" onPress={() => router.replace('/accueil')} style={{ marginTop: espace.l, alignSelf: 'stretch' }} />
          </Carte>
        ) : null}

        {exercices.map((e, i) => (
          <Carte key={e.id}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: espace.m }}>
              <Text style={{ fontFamily: polices.chiffre, fontSize: 26, color: couleurs.primaire, width: 26 }}>{i + 1}</Text>
              <View style={{ flex: 1 }}>
                <Texte gras style={{ fontSize: 17 }}>{e.exercice.nom}</Texte>
                <Texte doux petit>{e.series} × {e.repetitions}{e.charge_kg ? ` · ${String(e.charge_kg).replace('.', ',')} kg conseillés` : ''} · repos {e.repos_s} s</Texte>
                {e.consigne || e.exercice.consigne ? <Texte petit style={{ marginTop: 4 }}>{e.consigne ?? e.exercice.consigne}</Texte> : null}
              </View>
              {e.exercice.video_url ? (
                <Pressable onPress={() => Linking.openURL(e.exercice.video_url)}><PlayCircle size={30} color={couleurs.primaire} /></Pressable>
              ) : null}
            </View>
            {/* Séries */}
            <View style={{ marginTop: espace.m, gap: espace.s }}>
              <View style={{ flexDirection: 'row', gap: espace.s, paddingHorizontal: 2 }}>
                <Texte doux petit style={{ width: 44 }}>Série</Texte>
                <Texte doux petit style={{ flex: 1 }}>Charge (kg)</Texte>
                <Texte doux petit style={{ flex: 1 }}>Répétitions</Texte>
                <View style={{ width: 44 }} />
              </View>
              {Array.from({ length: e.series }, (_, k) => k + 1).map((n) => {
                const v = valeur(e, n);
                const maj = (champ: 'charge' | 'reps', t: string) => setSaisies({ ...saisies, [`${e.exercice.id}-${n}`]: { ...v, [champ]: t } });
                return (
                  <View key={n} style={{ flexDirection: 'row', gap: espace.s, alignItems: 'center', opacity: v.fait && !termine ? 0.75 : 1 }}>
                    <Text style={{ width: 44, fontFamily: polices.chiffre, fontSize: 20, color: couleurs.texteDoux, textAlign: 'center' }}>{n}</Text>
                    <TextInput value={v.charge} onChangeText={(t) => maj('charge', t)} keyboardType="decimal-pad" editable={!termine}
                      placeholder="–" placeholderTextColor={couleurs.texteDoux}
                      style={{ flex: 1, backgroundColor: couleurs.carteHaute, color: couleurs.texte, borderRadius: arrondi.s, padding: 10, fontFamily: polices.gras, textAlign: 'center' }} />
                    <TextInput value={v.reps} onChangeText={(t) => maj('reps', t)} keyboardType="number-pad" editable={!termine}
                      placeholder={e.repetitions} placeholderTextColor={couleurs.texteDoux}
                      style={{ flex: 1, backgroundColor: couleurs.carteHaute, color: couleurs.texte, borderRadius: arrondi.s, padding: 10, fontFamily: polices.gras, textAlign: 'center' }} />
                    <Pressable disabled={termine} onPress={() => validerSerie(e, n)} accessibilityLabel={`Valider la série ${n}`}
                      style={{ width: 44, height: 40, borderRadius: arrondi.s, alignItems: 'center', justifyContent: 'center',
                               backgroundColor: v.fait ? couleurs.vert : couleurs.carteHaute, borderWidth: 1, borderColor: v.fait ? couleurs.vert : couleurs.bordure }}>
                      <Check size={20} color={v.fait ? couleurs.surPrimaire : couleurs.texteDoux} />
                    </Pressable>
                  </View>
                );
              })}
            </View>
          </Carte>
        ))}

        {erreurAction ? <Carte accent={couleurs.rouge}><Texte>{erreurAction}</Texte></Carte> : null}

        {/* Fin de séance : ressenti puis validation */}
        {d && !termine ? (
          <Carte>
            <Texte gras>Mon ressenti</Texte>
            <View style={{ flexDirection: 'row', gap: espace.s, marginTop: espace.s }}>
              {[1, 2, 3, 4, 5].map((n) => (
                <Pressable key={n} onPress={() => setRessenti(n)} style={{ flex: 1, alignItems: 'center', paddingVertical: espace.s, borderRadius: arrondi.s,
                  backgroundColor: ressenti === n ? couleurs.primaire : couleurs.carteHaute }}>
                  <Text style={{ fontFamily: polices.chiffre, fontSize: 22, color: ressenti === n ? couleurs.surPrimaire : couleurs.titre }}>{n}</Text>
                </Pressable>
              ))}
            </View>
            <Texte doux petit style={{ textAlign: 'center', marginTop: 6 }}>{ressenti ? RESSENTIS[ressenti] : '1 = très dur · 5 = excellent'}</Texte>
            <Bouton titre={faites ? 'Valider la séance' : 'Validez au moins une série'} onPress={terminer} desactive={!faites || !ressenti || !entrainement} style={{ marginTop: espace.m }} />
          </Carte>
        ) : null}
        {d?.deja?.statut === 'termine' && !resultat ? (
          <Carte accent={couleurs.vert}><Texte>Séance validée{d.deja.ressenti ? ` · ressenti ${d.deja.ressenti}/5` : ''}.</Texte></Carte>
        ) : null}
        <View style={{ height: repos ? 90 : 0 }} />
      </Ecran>

      {/* Minuteur de repos, flottant en bas */}
      {repos ? (
        <View style={{ position: 'absolute', left: espace.l, right: espace.l, bottom: espace.xl, borderRadius: arrondi.l, backgroundColor: couleurs.carteHaute,
          borderWidth: 1, borderColor: couleurs.primaire, padding: espace.l, flexDirection: 'row', alignItems: 'center', gap: espace.m, maxWidth: 688, alignSelf: 'center' }}>
          <Timer size={26} color={couleurs.primaire} />
          <View style={{ flex: 1 }}>
            <Texte doux petit>Repos</Texte>
            <View style={{ height: 4, borderRadius: 2, backgroundColor: couleurs.piste, marginTop: 4, overflow: 'hidden' }}>
              <View style={{ height: 4, width: `${(reste / repos.total) * 100}%`, backgroundColor: couleurs.primaire }} />
            </View>
          </View>
          <Text style={{ fontFamily: polices.chiffre, fontSize: 34, color: couleurs.titre, minWidth: 70, textAlign: 'right' }}>
            {Math.floor(reste / 60)}:{String(reste % 60).padStart(2, '0')}
          </Text>
          <Pressable onPress={() => setRepos(null)}><Texte gras style={{ color: couleurs.primaire }}>Passer</Texte></Pressable>
        </View>
      ) : null}
    </View>
  );
}
