import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Bouton, Carte, Champ, Pastille, SousTitre, Texte } from '@/components/ui';
import { useChargement, verifier } from '@/lib/donnees';
import { supabase } from '@/lib/supabase';
import { aujourdhui, jourIso, JOURS, lundiIso, semaineProgramme } from '@/metier/programme';
import { arrondi, couleurs, espace, polices } from '@/theme';

/**
 * Programme Zapata d'un adhérent, vu par le coach : semaine en cours (faite / à faire / manquée)
 * et création d'un nouveau programme (une séance type par jour choisi, répétée N semaines).
 */
export function ProgrammeAdherent({ adherentId }: { adherentId: string }) {
  const { donnees: d, recharger } = useChargement(async () => {
    const [prog, types, faits] = await Promise.all([
      supabase.from('programs').select('id, nom, debut, fin, programme_seances(id, semaine, jour, seance_type:seances_types(nom))')
        .eq('adherent_id', adherentId).eq('actif', true).order('debut', { ascending: false }).limit(5).then(verifier),
      supabase.from('seances_types').select('id, nom').eq('actif', true).order('nom').then(verifier),
      supabase.from('entrainements').select('programme_seance_id, statut').eq('adherent_id', adherentId).gte('debut', lundiIso()).then(verifier),
    ]);
    return { prog: (prog as any[]).find((p) => p.programme_seances?.length) ?? null, types: types as any[], faits: faits as any[] };
  }, [adherentId]);
  const [form, setForm] = useState<{ nom: string; semaines: string; jours: Record<number, string> } | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  async function creer() {
    if (!form) return;
    const jours = Object.entries(form.jours).filter(([, t]) => t);
    const n = Math.max(1, Math.min(Number(form.semaines) || 4, 52));
    if (!jours.length) return setErreur('Choisissez au moins une séance.');
    // L'ancien programme est désactivé, le nouveau commence ce lundi.
    await supabase.from('programs').update({ actif: false }).eq('adherent_id', adherentId).eq('actif', true);
    const debut = lundiIso();
    const { data, error } = await supabase.from('programs').insert({
      adherent_id: adherentId, nom: form.nom.trim() || `Programme Zapata · ${n} semaines`, debut,
      fin: new Date(Date.parse(debut) + (n * 7 - 1) * 86400000).toISOString().slice(0, 10), actif: true,
    }).select('id').single();
    if (error) return setErreur(error.message);
    const lignes = [];
    for (let s = 1; s <= n; s++) for (const [j, t] of jours) lignes.push({ program_id: data.id, semaine: s, jour: Number(j), seance_type_id: t });
    const r = await supabase.from('programme_seances').insert(lignes);
    if (r.error) return setErreur(r.error.message);
    setForm(null); setErreur(null); recharger();
  }

  if (!d) return null;
  const semaine = d.prog ? semaineProgramme(d.prog.debut, aujourdhui()) : 0;
  const cetteSemaine = d.prog ? (d.prog.programme_seances as any[]).filter((s) => s.semaine === semaine).sort((a, b) => a.jour - b.jour) : [];
  return (
    <>
      <SousTitre>Programme</SousTitre>
      <Carte>
        {d.prog ? (
          <>
            <Texte gras>{d.prog.nom ?? 'Programme'}</Texte>
            <Texte doux petit>Semaine {semaine} · jusqu'au {new Date(d.prog.fin).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}</Texte>
            {cetteSemaine.map((s) => {
              const f = d.faits.find((x) => x.programme_seance_id === s.id);
              const etat = f?.statut === 'termine' ? ['Faite', couleurs.vert] : s.jour < jourIso() ? ['Manquée', couleurs.rouge] : s.jour === jourIso() ? ["Aujourd'hui", couleurs.primaire] : ['À venir', couleurs.texteDoux];
              return (
                <View key={s.id} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 6, gap: espace.s }}>
                  <Texte doux style={{ width: 80 }}>{JOURS[s.jour]}</Texte>
                  <Texte style={{ flex: 1 }}>{s.seance_type?.nom}</Texte>
                  <Pastille texte={etat[0]} couleur={etat[1]} />
                </View>
              );
            })}
          </>
        ) : <Texte doux>Aucun programme en cours.</Texte>}
        {!form ? <Bouton titre={d.prog ? 'Nouveau programme' : 'Créer un programme'} variante="contour" style={{ marginTop: espace.m }}
          onPress={() => setForm({ nom: '', semaines: '4', jours: {} })} /> : null}
      </Carte>

      {form ? (
        <Carte accent={couleurs.primaire}>
          <Champ libelle="Nom" valeur={form.nom} onChange={(v) => setForm({ ...form, nom: v })} placeholder="Programme Zapata · 4 semaines" />
          <Champ libelle="Durée" unite="semaines" valeur={form.semaines} onChange={(v) => setForm({ ...form, semaines: v })} clavier="numeric" />
          <Texte doux petit style={{ marginBottom: espace.s }}>Séance de chaque jour (touchez pour changer) :</Texte>
          {[1, 2, 3, 4, 5, 6, 7].map((j) => {
            const choix = form.jours[j] ?? '';
            const suivant = () => {
              const ids = ['', ...d.types.map((t) => t.id)];
              setForm({ ...form, jours: { ...form.jours, [j]: ids[(ids.indexOf(choix) + 1) % ids.length] } });
            };
            return (
              <Pressable key={j} onPress={suivant} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8, paddingHorizontal: espace.m, marginBottom: 6,
                borderRadius: arrondi.s, backgroundColor: choix ? couleurs.primaireClair : couleurs.carteHaute, borderWidth: 1, borderColor: choix ? couleurs.primaire : couleurs.bordure }}>
                <Text style={{ width: 90, fontFamily: polices.moyen, color: couleurs.texteDoux }}>{JOURS[j]}</Text>
                <Text style={{ flex: 1, fontFamily: choix ? polices.gras : polices.texte, color: choix ? couleurs.primaire : couleurs.texteDoux }}>
                  {d.types.find((t) => t.id === choix)?.nom ?? 'Repos'}
                </Text>
              </Pressable>
            );
          })}
          {erreur ? <Texte style={{ color: couleurs.rouge }}>{erreur}</Texte> : null}
          <View style={{ flexDirection: 'row', gap: espace.s, marginTop: espace.s }}>
            <Bouton titre="Attribuer" onPress={creer} style={{ flex: 1 }} />
            <Bouton titre="Annuler" variante="contour" onPress={() => setForm(null)} style={{ flex: 1 }} />
          </View>
        </Carte>
      ) : null}
    </>
  );
}
