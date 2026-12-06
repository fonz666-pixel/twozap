import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { HorairesOuverture } from '@/components/horaires-ouverture';
import { Bouton, Carte, Champ, Choix, Ecran, SousTitre, Texte, Vide } from '@/components/ui';
import { useChargement, verifier } from '@/lib/donnees';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { couleurs, espace } from '@/theme';

const JOURS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

/**
 * Semaine type : les séances habituelles (jour, heure, activité, coach, places),
 * saisies une fois puis publiées sur les semaines à venir en un clic.
 */
export default function SemaineType() {
  const { profil } = useSession();
  const { donnees: d, erreur, chargement, recharger } = useChargement(async () => {
    const [lignes, activites, coachs] = await Promise.all([
      supabase.from('semaine_type').select('id, jour, heure, capacite, actif, coach_id, activity:activities(id, nom, duree_min), coach:profiles(prenom)')
        .order('jour').order('heure').then(verifier),
      supabase.from('activities').select('id, nom, duree_min').eq('actif', true).order('ordre').then(verifier),
      supabase.from('profiles').select('id, prenom').in('role', ['coach', 'admin']).order('prenom').then(verifier),
    ]);
    return { lignes: lignes as any[], activites: activites as any[], coachs: coachs as any[] };
  }, []);

  const [form, setForm] = useState<{ jour: string; heure: string; activite: string; coach: string; capacite: string } | null>(null);
  const [publier, setPublier] = useState({ depart: 'prochaine', semaines: '8' });
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [fixes, setFixes] = useState(false);

  async function ajouter() {
    if (!form) return;
    const t = form.heure.trim().match(/^(\d{1,2})\s?[:h]\s?(\d{2})$/);
    if (!form.activite || !t) return setMessage({ ok: false, texte: 'Activité et heure (HH:MM) obligatoires.' });
    setEnvoi(true);
    const { error } = await supabase.from('semaine_type').insert({
      jour: Number(form.jour), heure: `${t[1].padStart(2, '0')}:${t[2]}`, activity_id: form.activite,
      coach_id: form.coach || null, capacite: Math.max(1, Number(form.capacite) || 1),
    });
    setEnvoi(false);
    if (error) return setMessage({ ok: false, texte: error.message });
    setMessage(null);
    setForm({ ...form, heure: '' });   // on garde le jour et l'activité pour enchaîner
    recharger();
  }

  async function action(p: PromiseLike<{ error: any }>) {
    setEnvoi(true);
    const { error } = await p;
    setEnvoi(false);
    if (error) setMessage({ ok: false, texte: error.message });
    recharger();
  }

  async function lancer() {
    const n = Math.max(1, Math.min(Number(publier.semaines) || 1, 26));
    // « La semaine prochaine » = lundi qui suit (même un dimanche) ; « cette semaine » = à partir de maintenant.
    const depart = new Date(); depart.setHours(12, 0, 0, 0);
    if (publier.depart === 'prochaine') depart.setDate(depart.getDate() - ((depart.getDay() + 6) % 7) + 7);
    setEnvoi(true); setMessage(null);
    const { data, error } = await supabase.rpc('publier_semaine_type', { p_debut: depart.toLocaleDateString('fr-CA', { timeZone: 'Europe/Paris' }), p_semaines: n });
    setEnvoi(false);
    if (error) return setMessage({ ok: false, texte: error.message });
    setMessage({ ok: true, texte: `${data.crees} séance${data.crees > 1 ? 's' : ''} créée${data.crees > 1 ? 's' : ''} sur ${n} semaine${n > 1 ? 's' : ''}`
      + (data.existants ? ` (${data.existants} existaient déjà, laissée${data.existants > 1 ? 's' : ''} telles quelles).` : '.') });
  }

  const actives = (d?.lignes ?? []).filter((l) => l.actif);
  const places = actives.reduce((s, l) => s + l.capacite, 0);

  return (
    <Ecran titre="Semaine type" sousTitre="Vos horaires : la réservation s'ouvre toute seule" chargement={chargement && !d} erreur={erreur} recharger={recharger}>
      <Bouton titre="← Retour au planning" variante="contour" onPress={() => (router.canGoBack() ? router.back() : router.navigate('/coach/planning'))} style={{ marginBottom: espace.m }} />
      {d ? <HorairesOuverture coachs={d.coachs} /> : null}

      <Pressable onPress={() => setFixes(!fixes)} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: espace.l }}>
        <SousTitre>Cours à horaire fixe (facultatif)</SousTitre>
        <Texte petit style={{ color: couleurs.primaire }}>{fixes ? 'Masquer' : `Voir (${actives.length})`}</Texte>
      </Pressable>
      {fixes ? (<>
      {message ? <Carte accent={message.ok ? couleurs.vert : couleurs.rouge}><Texte>{message.texte}</Texte></Carte> : null}
      <Texte doux petit style={{ marginBottom: espace.s }}>
        Seulement pour un cours collectif à heure précise (ex. Pilates le mardi à 18 h). Le reste du temps, les adhérents réservent librement dans les horaires d'ouverture.
      </Texte>

      <Carte>
        <Texte gras>{actives.length} séance{actives.length > 1 ? 's' : ''} par semaine · {places} places</Texte>
        <Texte doux petit style={{ marginTop: 4 }}>
          Publier crée les séances dans le planning. Une séance déjà présente (même activité, même heure) n'est jamais créée deux fois : on peut republier sans risque.
        </Texte>
        <View style={{ marginTop: espace.m }}>
          <Choix libelle="À partir de" valeur={publier.depart} onChange={(v) => setPublier({ ...publier, depart: v })}
            options={[['cette', 'Cette semaine'], ['prochaine', 'La semaine prochaine']]} />
          <Champ libelle="Sur" unite="semaines" valeur={publier.semaines} onChange={(v) => setPublier({ ...publier, semaines: v })} clavier="numeric" />
          <Bouton titre="Publier dans le planning" onPress={lancer} desactive={envoi || actives.length === 0} />
        </View>
      </Carte>

      <View style={{ flexDirection: 'row', gap: espace.s, marginVertical: espace.s }}>
        <Bouton titre="+ Ajouter une séance" onPress={() => setForm({ jour: '1', heure: '', activite: d?.activites[0]?.id ?? '', coach: profil?.id ?? '', capacite: '4' })} style={{ flex: 1 }} />
      </View>

      {form && d ? (
        <Carte accent={couleurs.primaire}>
          <Choix libelle="Jour" valeur={form.jour} onChange={(v) => setForm({ ...form, jour: v })}
            options={JOURS.map((j, k) => [String(k + 1), j.slice(0, 3)] as [string, string])} />
          <Choix libelle="Activité" valeur={form.activite} onChange={(v) => setForm({ ...form, activite: v })}
            options={d.activites.map((a) => [a.id, a.nom] as [string, string])} />
          <Choix libelle="Coach" valeur={form.coach} onChange={(v) => setForm({ ...form, coach: v })}
            options={d.coachs.map((c) => [c.id, c.prenom] as [string, string])} />
          <View style={{ flexDirection: 'row', gap: espace.m }}>
            <Champ libelle="Heure" placeholder="HH:MM" valeur={form.heure} onChange={(v) => setForm({ ...form, heure: v })} style={{ flex: 1 }} />
            <Champ libelle="Places" valeur={form.capacite} onChange={(v) => setForm({ ...form, capacite: v })} clavier="numeric" style={{ flex: 1 }} />
          </View>
          <View style={{ flexDirection: 'row', gap: espace.s }}>
            <Bouton titre="Ajouter" onPress={ajouter} desactive={envoi} style={{ flex: 1 }} />
            <Bouton titre="Fermer" variante="contour" onPress={() => setForm(null)} style={{ flex: 1 }} />
          </View>
        </Carte>
      ) : null}

      {d && d.lignes.length === 0 ? <Vide>Aucune séance type. Ajoutez par exemple « Lundi 07:00, EMS, 4 places ».</Vide> : null}
      {JOURS.map((j, k) => {
        const liste = (d?.lignes ?? []).filter((l) => l.jour === k + 1);
        if (!liste.length) return null;
        return (
          <View key={j}>
            <SousTitre>{j}</SousTitre>
            {liste.map((l) => (
              <Carte key={l.id} style={{ opacity: l.actif ? 1 : 0.5 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: espace.s }}>
                  <View style={{ flex: 1 }}>
                    <Texte gras>{l.heure.slice(0, 5).replace(':', ' h ')} · {l.activity?.nom}</Texte>
                    <Texte doux petit>{l.capacite} place{l.capacite > 1 ? 's' : ''} · {l.coach?.prenom ?? 'coach à définir'} · {l.activity?.duree_min} min</Texte>
                  </View>
                  <Pressable onPress={() => action(supabase.from('semaine_type').update({ actif: !l.actif }).eq('id', l.id))}>
                    <Texte petit style={{ color: couleurs.primaire }}>{l.actif ? 'Suspendre' : 'Réactiver'}</Texte>
                  </Pressable>
                  <Pressable onPress={() => action(supabase.from('semaine_type').delete().eq('id', l.id))}>
                    <Texte petit style={{ color: couleurs.rouge }}>Retirer</Texte>
                  </Pressable>
                </View>
              </Carte>
            ))}
          </View>
        );
      })}
      </>) : null}
    </Ecran>
  );
}
