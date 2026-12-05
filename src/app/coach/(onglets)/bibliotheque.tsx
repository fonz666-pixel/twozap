import { ChevronDown, ChevronUp, PlayCircle, Plus, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';

import { Bouton, Carte, Champ, Ecran, SousTitre, Texte } from '@/components/ui';
import { useChargement, verifier } from '@/lib/donnees';
import { supabase } from '@/lib/supabase';
import { arrondi, couleurs, espace, polices } from '@/theme';

type Onglet = 'seances' | 'exercices';

/**
 * Bibliothèque des coachs (cahier des charges, écran 6) : exercices (consigne, vidéo, matériel, muscle)
 * et séances types (enchaînement d'exercices avec séries, répétitions, charge, repos).
 * Les programmes s'attribuent depuis la fiche de chaque adhérent.
 */
export default function Bibliotheque() {
  const [onglet, setOnglet] = useState<Onglet>('seances');
  const [ouverte, setOuverte] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const { donnees: d, erreur, chargement, recharger } = useChargement(async () => {
    const [exercices, seances] = await Promise.all([
      supabase.from('exercices').select('*').eq('actif', true).order('groupe_musculaire').order('nom').then(verifier),
      supabase.from('seances_types').select('id, nom, description, duree_min, seance_exercices(id, ordre, series, repetitions, charge_kg, repos_s, exercice:exercices(id, nom))')
        .eq('actif', true).order('nom').then(verifier),
    ]);
    return { exercices: exercices as any[], seances: seances as any[] };
  }, []);

  // Formulaires
  const [exo, setExo] = useState<{ nom: string; consigne: string; video_url: string; materiel: string; groupe_musculaire: string } | null>(null);
  const [seance, setSeance] = useState<{ nom: string; description: string; duree_min: string } | null>(null);
  const [ajout, setAjout] = useState<{ seance: string; exercice: string; series: string; repetitions: string; charge: string; repos: string } | null>(null);

  async function faire(p: PromiseLike<{ error: any }>, ok?: () => void) {
    const { error } = await p;
    if (error) return setMessage(error.message);
    setMessage(null); ok?.(); recharger();
  }

  return (
    <Ecran titre="Bibliothèque" sousTitre={d ? `${d.seances.length} séances types · ${d.exercices.length} exercices` : undefined}
      chargement={chargement && !d} erreur={erreur} recharger={recharger}>
      <View style={{ flexDirection: 'row', backgroundColor: couleurs.carte, borderRadius: 999, padding: 4, marginBottom: espace.l, borderWidth: 1, borderColor: couleurs.bordure }}>
        {([['seances', 'Séances types'], ['exercices', 'Exercices']] as const).map(([k, l]) => (
          <Pressable key={k} onPress={() => setOnglet(k)} style={{ flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 999, backgroundColor: onglet === k ? couleurs.primaire : 'transparent' }}>
            <Text style={{ fontFamily: polices.gras, color: onglet === k ? couleurs.surPrimaire : couleurs.texteDoux }}>{l}</Text>
          </Pressable>
        ))}
      </View>
      {message ? <Carte accent={couleurs.rouge}><Texte>{message}</Texte></Carte> : null}

      {d && onglet === 'seances' ? (
        <>
          {!seance ? <Bouton titre="+ Nouvelle séance type" onPress={() => setSeance({ nom: '', description: '', duree_min: '45' })} style={{ marginBottom: espace.m }} /> : (
            <Carte accent={couleurs.primaire}>
              <Champ libelle="Nom" valeur={seance.nom} onChange={(v) => setSeance({ ...seance, nom: v })} placeholder="Zapata Bas du corps" />
              <Champ libelle="Description" valeur={seance.description} onChange={(v) => setSeance({ ...seance, description: v })} />
              <Champ libelle="Durée" unite="min" valeur={seance.duree_min} onChange={(v) => setSeance({ ...seance, duree_min: v })} clavier="numeric" />
              <View style={{ flexDirection: 'row', gap: espace.s }}>
                <Bouton titre="Créer" style={{ flex: 1 }} onPress={() => seance.nom.trim() && faire(
                  supabase.from('seances_types').insert({ nom: seance.nom.trim(), description: seance.description.trim() || null, duree_min: Number(seance.duree_min) || 45 }),
                  () => setSeance(null))} />
                <Bouton titre="Annuler" variante="contour" style={{ flex: 1 }} onPress={() => setSeance(null)} />
              </View>
            </Carte>
          )}
          {d.seances.map((s) => {
            const lignes = (s.seance_exercices as any[]).sort((a, b) => a.ordre - b.ordre);
            const ouvert = ouverte === s.id;
            const a = ajout?.seance === s.id ? ajout : null;   // formulaire d'ajout ouvert sur cette séance
            return (
              <Carte key={s.id}>
                <Pressable onPress={() => setOuverte(ouvert ? null : s.id)} style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <View style={{ flex: 1 }}>
                    <Texte gras style={{ fontSize: 17 }}>{s.nom}</Texte>
                    <Texte doux petit>{lignes.length} exercices · {s.duree_min} min{s.description ? ` · ${s.description}` : ''}</Texte>
                  </View>
                  {ouvert ? <ChevronUp size={20} color={couleurs.texteDoux} /> : <ChevronDown size={20} color={couleurs.texteDoux} />}
                </Pressable>
                {ouvert ? (
                  <View style={{ marginTop: espace.m }}>
                    {lignes.map((l, i) => (
                      <View key={l.id} style={{ flexDirection: 'row', alignItems: 'center', gap: espace.s, paddingVertical: 8, borderTopWidth: 1, borderTopColor: couleurs.bordure }}>
                        <Text style={{ fontFamily: polices.chiffre, fontSize: 20, color: couleurs.primaire, width: 22 }}>{i + 1}</Text>
                        <View style={{ flex: 1 }}>
                          <Texte>{l.exercice?.nom}</Texte>
                          <Texte doux petit>{l.series} × {l.repetitions}{l.charge_kg ? ` · ${String(l.charge_kg).replace('.', ',')} kg` : ''} · repos {l.repos_s} s</Texte>
                        </View>
                        <Pressable onPress={() => faire(supabase.from('seance_exercices').delete().eq('id', l.id))} accessibilityLabel="Retirer">
                          <Trash2 size={18} color={couleurs.texteDoux} />
                        </Pressable>
                      </View>
                    ))}
                    {a ? (
                      <View style={{ marginTop: espace.m }}>
                        <Texte doux petit style={{ marginBottom: 6 }}>Exercice :</Texte>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: espace.m }}>
                          {d.exercices.map((e) => (
                            <Pressable key={e.id} onPress={() => setAjout({ ...a, exercice: e.id })} style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999,
                              backgroundColor: a.exercice === e.id ? couleurs.primaire : couleurs.carteHaute }}>
                              <Text style={{ fontFamily: polices.moyen, fontSize: 13, color: a.exercice === e.id ? couleurs.surPrimaire : couleurs.texte }}>{e.nom}</Text>
                            </Pressable>
                          ))}
                        </View>
                        <View style={{ flexDirection: 'row', gap: espace.s }}>
                          <Champ libelle="Séries" valeur={a.series} onChange={(v) => setAjout({ ...a, series: v })} clavier="numeric" style={{ flex: 1 }} />
                          <Champ libelle="Répét." valeur={a.repetitions} onChange={(v) => setAjout({ ...a, repetitions: v })} style={{ flex: 1 }} />
                          <Champ libelle="kg" valeur={a.charge} onChange={(v) => setAjout({ ...a, charge: v })} clavier="decimal-pad" style={{ flex: 1 }} />
                          <Champ libelle="Repos s" valeur={a.repos} onChange={(v) => setAjout({ ...a, repos: v })} clavier="numeric" style={{ flex: 1 }} />
                        </View>
                        <View style={{ flexDirection: 'row', gap: espace.s }}>
                          <Bouton titre="Ajouter" style={{ flex: 1 }} onPress={() => a.exercice && faire(supabase.from('seance_exercices').insert({
                            seance_type_id: s.id, exercice_id: a.exercice, ordre: lignes.length + 1, series: Number(a.series) || 3,
                            repetitions: a.repetitions || '10', charge_kg: a.charge ? Number(a.charge.replace(',', '.')) : null, repos_s: Number(a.repos) || 60,
                          }), () => setAjout(null))} />
                          <Bouton titre="Annuler" variante="contour" style={{ flex: 1 }} onPress={() => setAjout(null)} />
                        </View>
                      </View>
                    ) : (
                      <Pressable onPress={() => setAjout({ seance: s.id, exercice: '', series: '3', repetitions: '10', charge: '', repos: '60' })}
                        style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: espace.m }}>
                        <Plus size={18} color={couleurs.primaire} /><Texte gras style={{ color: couleurs.primaire }}>Ajouter un exercice</Texte>
                      </Pressable>
                    )}
                  </View>
                ) : null}
              </Carte>
            );
          })}
        </>
      ) : null}

      {d && onglet === 'exercices' ? (
        <>
          {!exo ? <Bouton titre="+ Nouvel exercice" onPress={() => setExo({ nom: '', consigne: '', video_url: '', materiel: '', groupe_musculaire: '' })} style={{ marginBottom: espace.m }} /> : (
            <Carte accent={couleurs.primaire}>
              <Champ libelle="Nom" valeur={exo.nom} onChange={(v) => setExo({ ...exo, nom: v })} />
              <Champ libelle="Consigne" valeur={exo.consigne} onChange={(v) => setExo({ ...exo, consigne: v })} />
              <Champ libelle="Vidéo (lien YouTube non répertorié)" valeur={exo.video_url} onChange={(v) => setExo({ ...exo, video_url: v })} clavier="email-address" />
              <View style={{ flexDirection: 'row', gap: espace.s }}>
                <Champ libelle="Matériel" valeur={exo.materiel} onChange={(v) => setExo({ ...exo, materiel: v })} style={{ flex: 1 }} />
                <Champ libelle="Groupe musculaire" valeur={exo.groupe_musculaire} onChange={(v) => setExo({ ...exo, groupe_musculaire: v })} style={{ flex: 1 }} />
              </View>
              <View style={{ flexDirection: 'row', gap: espace.s }}>
                <Bouton titre="Créer" style={{ flex: 1 }} onPress={() => exo.nom.trim() && faire(supabase.from('exercices').insert({
                  nom: exo.nom.trim(), consigne: exo.consigne.trim() || null, video_url: exo.video_url.trim() || null,
                  materiel: exo.materiel.trim() || null, groupe_musculaire: exo.groupe_musculaire.trim() || null,
                }), () => setExo(null))} />
                <Bouton titre="Annuler" variante="contour" style={{ flex: 1 }} onPress={() => setExo(null)} />
              </View>
            </Carte>
          )}
          {[...new Set(d.exercices.map((e) => e.groupe_musculaire ?? 'Autres'))].map((g) => (
            <View key={g}>
              <SousTitre>{g}</SousTitre>
              {d.exercices.filter((e) => (e.groupe_musculaire ?? 'Autres') === g).map((e) => (
                <View key={e.id} style={{ flexDirection: 'row', alignItems: 'center', gap: espace.m, backgroundColor: couleurs.carte, borderRadius: arrondi.m,
                  borderWidth: 1, borderColor: couleurs.bordure, padding: espace.m, marginBottom: espace.s }}>
                  <View style={{ flex: 1 }}>
                    <Texte gras>{e.nom}</Texte>
                    <Texte doux petit>{[e.materiel, e.consigne].filter(Boolean).join(' · ')}</Texte>
                  </View>
                  {e.video_url ? <Pressable onPress={() => Linking.openURL(e.video_url)}><PlayCircle size={24} color={couleurs.primaire} /></Pressable>
                    : <Texte doux petit>sans vidéo</Texte>}
                </View>
              ))}
            </View>
          ))}
        </>
      ) : null}
    </Ecran>
  );
}
