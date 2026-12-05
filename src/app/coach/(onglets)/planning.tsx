import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Bouton, Carte, Champ, Choix, Ecran, Pastille, Texte, Vide } from '@/components/ui';
import { useChargement, verifier } from '@/lib/donnees';
import { dateLongue, heure } from '@/lib/format';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { couleurs, espace } from '@/theme';

const STATUT: Record<string, [string, string]> = {
  reservee: ['Réservé', couleurs.marronClair],
  honoree: ['Présent', couleurs.vert],
  absente: ['Absent', couleurs.rouge],
  annulee_tardive: ['Annulé tard', couleurs.orange],
};

/** Date « JJ/MM » ou « JJ/MM/AAAA » + heure « HH:MM » (heure de Paris) -> Date. */
function lireDateHeure(j: string, h: string): Date | null {
  const m = j.trim().match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/);
  const t = h.trim().match(/^(\d{1,2})[:h](\d{2})$/);
  if (!m || !t) return null;
  const an = m[3] ? Number(m[3]) : new Date().getFullYear();
  // Décalage de Paris ce jour-là (hiver +1, été +2).
  const essai = new Date(Date.UTC(an, Number(m[2]) - 1, Number(m[1]), Number(t[1]), Number(t[2])));
  const paris = new Date(essai.toLocaleString('en-US', { timeZone: 'Europe/Paris' }));
  const utc = new Date(essai.toLocaleString('en-US', { timeZone: 'UTC' }));
  return new Date(essai.getTime() - (paris.getTime() - utc.getTime()));
}

/** Planning des coachs : créneaux, réservations, pointage des présences, invités. */
export default function Planning() {
  const { profil } = useSession();
  const [jours, setJours] = useState(7);
  const { donnees: d, erreur, chargement, recharger } = useChargement(async () => {
    const debut = new Date(); debut.setHours(0, 0, 0, 0);
    const fin = new Date(debut.getTime() + jours * 86400000);
    const [creneaux, activites] = await Promise.all([
      supabase
        .from('slots')
        .select('id, debut, fin, capacite, activity:activities(nom), coach:profiles(prenom), '
          + 'bookings(id, statut, avantage_id, adherent:adherents(id, profile:profiles!adherents_profile_id_fkey(prenom, nom))), '
          + 'invites(id, prenom, statut, adherent:adherents(profile:profiles!adherents_profile_id_fkey(prenom)))')
        .gte('debut', debut.toISOString()).lt('debut', fin.toISOString()).order('debut').then(verifier),
      supabase.from('activities').select('id, nom, duree_min').eq('actif', true).order('ordre').then(verifier),
    ]);
    const parJour = new Map<string, any[]>();
    for (const c of creneaux as any[]) {
      const j = new Date(c.debut).toLocaleDateString('fr-CA', { timeZone: 'Europe/Paris' });
      parJour.set(j, [...(parJour.get(j) ?? []), c]);
    }
    return { jours: [...parJour.entries()], activites: activites as any[] };
  }, [jours]);

  const [form, setForm] = useState<{ activite: string; date: string; heure: string; capacite: string; semaines: string } | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);
  const [envoi, setEnvoi] = useState(false);

  async function creer() {
    if (!form) return;
    const act = d!.activites.find((a) => a.id === form.activite);
    const debut = lireDateHeure(form.date, form.heure);
    if (!act || !debut) return setMessage({ ok: false, texte: 'Activité, date (JJ/MM) et heure (HH:MM) obligatoires.' });
    const n = Math.max(1, Math.min(Number(form.semaines) || 1, 26));
    const lignes = Array.from({ length: n }, (_, k) => {
      const deb = new Date(debut.getTime() + k * 7 * 86400000);
      return { activity_id: act.id, coach_id: profil!.id, debut: deb.toISOString(),
               fin: new Date(deb.getTime() + act.duree_min * 60000).toISOString(), capacite: Number(form.capacite) || 1 };
    });
    setEnvoi(true);
    const { error } = await supabase.from('slots').insert(lignes);
    setEnvoi(false);
    if (error) return setMessage({ ok: false, texte: error.message });
    setMessage({ ok: true, texte: `${n} créneau${n > 1 ? 'x' : ''} ${act.nom} créé${n > 1 ? 's' : ''}.` });
    setForm(null);
    recharger();
  }

  async function faire(p: PromiseLike<{ error: any }>) {
    setEnvoi(true);
    const { error } = await p;
    setEnvoi(false);
    if (error) setMessage({ ok: false, texte: error.message });
    recharger();
  }

  return (
    <Ecran titre="Planning" sousTitre={`Les ${jours} prochains jours`} chargement={chargement && !d} erreur={erreur} recharger={recharger}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espace.s, marginBottom: espace.m }}>
        <Bouton titre="+ Créneau" onPress={() => setForm({ activite: '', date: '', heure: '', capacite: '1', semaines: '1' })} style={{ flexGrow: 1 }} />
        <Bouton titre="QR code de l'accueil" variante="contour" onPress={() => router.push('/coach/qr-accueil')} style={{ flexGrow: 1 }} />
      </View>

      {message ? <Carte accent={message.ok ? couleurs.vert : couleurs.rouge}><Texte>{message.texte}</Texte></Carte> : null}

      {form && d ? (
        <Carte accent={couleurs.primaire}>
          <Choix libelle="Activité" valeur={form.activite} onChange={(v) => setForm({ ...form, activite: v })}
            options={d.activites.map((a) => [a.id, a.nom] as [string, string])} />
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
      ) : null}

      {d && d.jours.length === 0 ? <Vide>Aucun créneau sur la période.</Vide> : null}
      {(d?.jours ?? []).map(([jour, creneaux]) => (
        <Carte key={jour}>
          <Texte gras style={{ fontSize: 17, color: couleurs.marron, marginBottom: espace.xs }}>{dateLongue(creneaux[0].debut)}</Texte>
          {creneaux.map((c: any) => {
            const resas = (c.bookings as any[]).filter((b) => b.statut !== 'annulee');
            const invites = (c.invites as any[]).filter((i) => i.statut !== 'annule');
            const commence = new Date(c.debut).getTime() - Date.now() < 2 * 3600000;   // pointage possible 2 h avant
            return (
              <View key={c.id} style={{ paddingVertical: espace.s, borderTopWidth: 1, borderTopColor: couleurs.bordure }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Texte gras>{heure(c.debut)} · {c.activity?.nom}</Texte>
                  <Texte doux petit>{resas.filter((b) => b.statut !== 'annulee_tardive').length + invites.length} / {c.capacite} · {c.coach?.prenom ?? ''}</Texte>
                </View>
                {resas.map((b) => (
                  <View key={b.id} style={{ flexDirection: 'row', alignItems: 'center', gap: espace.s, marginTop: 6 }}>
                    <Pressable style={{ flex: 1 }} onPress={() => router.push({ pathname: '/coach/adherent/[id]', params: { id: b.adherent.id } })}>
                      <Texte>{b.adherent?.profile?.prenom} {b.adherent?.profile?.nom}{b.avantage_id ? ' · offerte' : ''}</Texte>
                    </Pressable>
                    {b.statut === 'reservee' && commence ? (
                      <>
                        <Bouton titre="Présent" onPress={() => faire(supabase.rpc('pointer_coach', { p_booking: b.id, p_present: true }))} desactive={envoi} style={{ paddingVertical: 4, paddingHorizontal: espace.s }} />
                        <Bouton titre="Absent" variante="contour" onPress={() => faire(supabase.rpc('pointer_coach', { p_booking: b.id, p_present: false }))} desactive={envoi} style={{ paddingVertical: 4, paddingHorizontal: espace.s }} />
                      </>
                    ) : (
                      <Pastille texte={STATUT[b.statut]?.[0] ?? b.statut} couleur={STATUT[b.statut]?.[1] ?? couleurs.texteDoux} />
                    )}
                  </View>
                ))}
                {invites.map((i) => (
                  <View key={i.id} style={{ flexDirection: 'row', alignItems: 'center', gap: espace.s, marginTop: 6 }}>
                    <Texte style={{ flex: 1 }}>{i.prenom} <Texte doux petit>(invité de {i.adherent?.profile?.prenom})</Texte></Texte>
                    {i.statut === 'prevu' && commence ? (
                      <>
                        <Bouton titre="Venu" onPress={() => faire(supabase.from('invites').update({ statut: 'venu' }).eq('id', i.id))} desactive={envoi} style={{ paddingVertical: 4, paddingHorizontal: espace.s }} />
                        <Bouton titre="Absent" variante="contour" onPress={() => faire(supabase.from('invites').update({ statut: 'absent' }).eq('id', i.id))} desactive={envoi} style={{ paddingVertical: 4, paddingHorizontal: espace.s }} />
                      </>
                    ) : (
                      <Pastille texte={i.statut === 'venu' ? 'Venu' : i.statut === 'absent' ? 'Absent' : 'Invité'} couleur={i.statut === 'venu' ? couleurs.vert : couleurs.jaune} />
                    )}
                  </View>
                ))}
                {resas.length === 0 && invites.length === 0 ? (
                  <Pressable onPress={() => faire(supabase.from('slots').delete().eq('id', c.id))} style={{ marginTop: 4 }}>
                    <Texte doux petit>Aucun inscrit · <Texte petit style={{ color: couleurs.primaireFonce }}>supprimer le créneau</Texte></Texte>
                  </Pressable>
                ) : null}
              </View>
            );
          })}
        </Carte>
      ))}
      {jours < 28 ? <Bouton titre="Voir plus loin" variante="contour" onPress={() => setJours(jours + 7)} style={{ marginTop: espace.s }} /> : null}
    </Ecran>
  );
}
