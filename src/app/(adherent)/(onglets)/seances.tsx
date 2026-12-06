import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Avantages, type Avantage } from '@/components/avantages';
import { ReserverHoraire } from '@/components/reserver-horaire';
import { Bouton, Carte, Champ, Chiffre, Ecran, Ligne, Pastille, SousTitre, Texte, Vide } from '@/components/ui';
import { adresseSite } from '@/config';
import { useChargement, verifier } from '@/lib/donnees';
import { dateCourte, dateLongue, heure } from '@/lib/format';
import { chargerResumeAdherent } from '@/lib/requetes';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { couleurs, espace } from '@/theme';

type Creneau = {
  id: string; debut: string; fin: string; activity_id: string; activite: string; coach: string | null;
  capacite: number; places_restantes: number; inscrit: boolean; ouvert: boolean;
  rang_attente: number; en_attente: number;
};

/**
 * « Mes séances » : solde, avantages, réservations (avec annulation), réservation de créneaux,
 * invitations, historique. Les règles (délai d'annulation, carnet, avantages) sont dans la base.
 */
export default function Seances() {
  const { adherentId } = useSession();
  const { donnees: d, erreur, chargement, recharger } = useChargement(async () => {
    const [resume, historique, creneaux, avantages, statut, invites, sante, activites] = await Promise.all([
      chargerResumeAdherent(adherentId!),
      supabase.from('sessions').select('id, date, duree_min, intensite, ressenti, activity:activities(nom)')
        .eq('adherent_id', adherentId!).order('date', { ascending: false }).limit(15).then(verifier),
      supabase.rpc('creneaux_disponibles', { p_jours: 28 }).then(verifier),
      supabase.rpc('mes_avantages').then(verifier),
      supabase.from('adherents').select('statut:statuts_membre(libelle, couleur)').eq('id', adherentId!).single().then(verifier),
      supabase.from('invites').select('id, prenom, code, statut, slot:slots!inner(debut, activity:activities(nom))')
        .eq('adherent_id', adherentId!).eq('statut', 'prevu').gte('slot.debut', new Date().toISOString()).then(verifier),
      supabase.from('health_screening').select('valide_le').eq('adherent_id', adherentId!).order('rempli_le', { ascending: false }).limit(1).then(verifier),
      supabase.from('activities').select('id, nom, duree_min, compte_place, categorie').eq('actif', true).order('ordre').then(verifier),
    ]);
    const creneau = (activites as any[]).find((a) => a.categorie === 'Créneau')?.id;
    return {
      ...resume,
      historique: historique as any[],
      // Créneaux ouverts (réservation à l'heure) et, à part, les cours à horaire fixe s'il y en a.
      ouverts: (creneaux as Creneau[]).filter((c) => c.activity_id === creneau),
      creneaux: (creneaux as Creneau[]).filter((c) => c.activity_id !== creneau),
      seancesChoix: (activites as any[]).filter((a) => a.categorie !== 'Créneau'),
      avantages: avantages as Avantage[],
      statut: (statut as any).statut,
      invites: invites as any[],
      sante: ((sante as any[])[0] ?? null) as { valide_le: string | null } | null,
    };
  }, [adherentId]);

  const [activite, setActivite] = useState<string | null>(null);
  const [message, setMessage] = useState<{ texte: string; ok: boolean } | null>(null);
  const [tardive, setTardive] = useState<{ id: string; delai: number } | null>(null);
  const [invitation, setInvitation] = useState<{ slot: Creneau; prenom: string; tel: string } | null>(null);
  const [lienInvite, setLienInvite] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [coursFixes, setCoursFixes] = useState(false);

  const invitationDispo = d?.avantages.some((a) => a.type === 'invite' && a.utilises < a.quantite);
  const activites = d ? [...new Map(d.creneaux.map((c) => [c.activity_id, c.activite])).entries()] : [];
  const creneaux = (d?.creneaux ?? []).filter((c) => !activite || c.activity_id === activite);
  const parJour = new Map<string, Creneau[]>();
  for (const c of creneaux) {
    const j = new Date(c.debut).toLocaleDateString('fr-CA', { timeZone: 'Europe/Paris' });
    parJour.set(j, [...(parJour.get(j) ?? []), c]);
  }

  async function action(fn: () => PromiseLike<{ data: any; error: any }>, succes: (data: any) => string | null) {
    setEnvoi(true); setMessage(null);
    const { data, error } = await fn();
    setEnvoi(false);
    if (error) return setMessage({ texte: error.message, ok: false });
    const t = succes(data);
    if (t) setMessage({ texte: t, ok: true });
    recharger();
  }

  const reserver = (c: Creneau) =>
    action(() => supabase.rpc('reserver', { p_slot: c.id }),
      (r) => `${c.activite} réservé le ${dateLongue(c.debut)} à ${heure(c.debut)}${r.offerte ? ' : séance offerte par vos avantages.' : '.'}`);

  async function annuler(id: string, confirmer = false) {
    setEnvoi(true); setMessage(null);
    const { data, error } = await supabase.rpc('annuler', { p_booking: id, p_confirmer_tardive: confirmer });
    setEnvoi(false);
    if (error) return setMessage({ texte: error.message, ok: false });
    if (data.tardive && !data.annulee) return setTardive({ id, delai: data.delai_h });   // demande de confirmation
    setTardive(null);
    setMessage({ texte: data.tardive ? 'Séance annulée : elle reste due (annulation tardive).' : 'Séance annulée, rien ne vous est décompté.', ok: true });
    recharger();
  }

  async function inviter() {
    if (!invitation) return;
    setEnvoi(true); setMessage(null);
    const { data, error } = await supabase.rpc('inviter', { p_slot: invitation.slot.id, p_prenom: invitation.prenom, p_telephone: invitation.tel });
    setEnvoi(false);
    if (error) return setMessage({ texte: error.message, ok: false });
    setLienInvite(`${adresseSite()}/invitation?c=${data.code}`);
    setInvitation(null);
    recharger();
  }

  return (
    <Ecran titre="Mes séances" chargement={chargement && !d} erreur={erreur} recharger={recharger}>
      {d ? (
        <>
          <Carte accent={d.carnetBientotVide ? couleurs.rouge : couleurs.primaire}>
            <Chiffre valeur={d.solde} legende="séances restantes sur mes carnets" couleur={d.carnetBientotVide ? couleurs.rouge : undefined} />
            {d.achats.filter((a) => a.seances_restantes > 0).map((a, i) => (
              <Ligne key={i} libelle={a.package?.nom ?? 'Carnet'} valeur={`${a.seances_restantes} / ${a.seances_total}`} />
            ))}
          </Carte>

          {d.solde === 0 ? (
            <Carte accent={couleurs.rouge}>
              <Texte gras>Votre carnet est vide</Texte>
              <Texte doux petit>Votre coach le recharge à la salle : vous recevez un e-mail et pouvez réserver aussitôt.</Texte>
            </Carte>
          ) : null}
          {!d.sante?.valide_le ? (
            <Carte accent={couleurs.orange} onPress={d.sante ? undefined : () => router.push('/questionnaire-sante')}>
              <Texte gras>Questionnaire de santé</Texte>
              <Texte doux petit>
                {d.sante ? 'Envoyé : en attente de validation par votre coach. Vous recevrez un e-mail.'
                  : 'Obligatoire avant une séance EMS ou cryothérapie : 1 minute. Toucher pour le remplir.'}
              </Texte>
            </Carte>
          ) : null}

          <Avantages liste={d.avantages} statut={d.statut?.libelle !== 'Membre' ? d.statut : undefined} />

          {message ? (
            <Carte accent={message.ok ? couleurs.vert : couleurs.rouge}>
              <Texte>{message.texte}</Texte>
              {message.ok ? <Texte doux petit style={{ marginTop: 4 }}>Un e-mail de confirmation vous est envoyé.</Texte> : null}
              {!message.ok && /questionnaire/i.test(message.texte) && !d.sante ? (
                <Bouton titre="Remplir le questionnaire" onPress={() => router.push('/questionnaire-sante')} style={{ marginTop: espace.s }} />
              ) : null}
            </Carte>
          ) : null}
          {lienInvite ? (
            <Carte accent={couleurs.vert}>
              <Texte gras>Invitation prête</Texte>
              <Texte doux petit>Envoyez ce lien à votre invité (SMS, WhatsApp…) : il y trouvera le jour et l'heure.</Texte>
              <Texte style={{ marginVertical: espace.s, color: couleurs.primaireFonce }}>{lienInvite}</Texte>
              <Bouton titre="Partager" onPress={() => {
                const n = typeof navigator !== 'undefined' ? (navigator as any) : null;
                if (n?.share) n.share({ title: 'Invitation Twozap', url: lienInvite }).catch(() => {});
                else n?.clipboard?.writeText(lienInvite);
              }} />
              <Bouton titre="Fermer" variante="contour" onPress={() => setLienInvite(null)} style={{ marginTop: espace.s }} />
            </Carte>
          ) : null}

          <SousTitre>Mes réservations</SousTitre>
          {d.reservations.length === 0 && d.invites.length === 0 ? <Vide>Aucune réservation.</Vide> : null}
          {d.reservations.map((r) => (
            <Carte key={r.id}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <View style={{ flex: 1 }}>
                  <Texte gras>{r.slot.activity?.nom}</Texte>
                  <Texte doux>{dateLongue(r.slot.debut)} à {heure(r.slot.debut)}</Texte>
                  {r.slot.activity?.a_apporter ? <Texte petit style={{ marginTop: 4 }}><Texte petit gras>À apporter : </Texte>{r.slot.activity.a_apporter}</Texte> : null}
                </View>
                {r.avantage_id ? <Pastille texte="Offerte" couleur={couleurs.primaireFonce} /> : null}
              </View>
              {tardive && tardive.id === r.id ? (
                <View style={{ marginTop: espace.m }}>
                  <Texte style={{ color: couleurs.orange }}>
                    Moins de {tardive.delai} h avant la séance : si vous annulez, elle reste due{r.avantage_id ? ' (avantage utilisé)' : ' (décomptée du carnet)'}.
                  </Texte>
                  <View style={{ flexDirection: 'row', gap: espace.s, marginTop: espace.s }}>
                    <Bouton titre="Annuler quand même" onPress={() => annuler(r.id, true)} desactive={envoi} style={{ flex: 1 }} />
                    <Bouton titre="Garder" variante="contour" onPress={() => setTardive(null)} style={{ flex: 1 }} />
                  </View>
                </View>
              ) : (
                <Pressable onPress={() => annuler(r.id)} disabled={envoi} style={{ marginTop: espace.s }}>
                  <Texte petit gras style={{ color: couleurs.primaireFonce }}>Annuler</Texte>
                </Pressable>
              )}
            </Carte>
          ))}
          {d.invites.map((i) => (
            <Carte key={i.id} accent={couleurs.jaune}>
              <Texte gras>Invité : {i.prenom}</Texte>
              <Texte doux>{i.slot.activity?.nom} · {dateLongue(i.slot.debut)} à {heure(i.slot.debut)}</Texte>
              <Pressable onPress={() => action(() => supabase.rpc('annuler_invitation', { p_invite: i.id }), () => 'Invitation annulée.')} style={{ marginTop: espace.s }}>
                <Texte petit gras style={{ color: couleurs.primaireFonce }}>Annuler l'invitation</Texte>
              </Pressable>
            </Carte>
          ))}
          <Texte doux petit style={{ marginBottom: espace.s }}>
            Annulation gratuite jusqu'à {String(d.reglages.delai_annulation_h ?? 24)} h avant la séance.
          </Texte>

          <ReserverHoraire creneaux={d.ouverts} seances={d.seancesChoix}
            durees={(Array.isArray(d.reglages.durees_reservation) ? d.reglages.durees_reservation : [30, 45, 60, 90, 120]) as number[]}
            onFait={(t) => { setMessage({ texte: t, ok: true }); recharger(); }} />

          {d.creneaux.length ? (
            <Pressable onPress={() => setCoursFixes(!coursFixes)} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <SousTitre>Cours à horaire fixe</SousTitre>
              <Texte petit gras style={{ color: couleurs.primaire }}>{coursFixes ? 'Replier' : 'Voir'}</Texte>
            </Pressable>
          ) : null}
          {coursFixes ? (
            <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espace.s, marginBottom: espace.m }}>
            {[[null, 'Toutes'] as [string | null, string], ...activites].map(([id, nom]) => (
              <Pressable key={id ?? 'toutes'} onPress={() => setActivite(id)}
                style={{ paddingHorizontal: espace.m, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: couleurs.bordure,
                         backgroundColor: activite === id ? couleurs.primaire : couleurs.carte }}>
                <Texte petit gras style={{ color: activite === id ? couleurs.fond : couleurs.texte }}>{nom}</Texte>
              </Pressable>
            ))}
          </View>
          {[...parJour.entries()].slice(0, 10).map(([jour, liste]) => (
            <Carte key={jour}>
              <Texte gras style={{ marginBottom: espace.xs }}>{dateLongue(liste[0].debut)}</Texte>
              {liste.map((c) => (
                <View key={c.id} style={{ paddingVertical: espace.s, borderTopWidth: 1, borderTopColor: couleurs.bordure }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: espace.s }}>
                    <View style={{ flex: 1 }}>
                      <Texte>{heure(c.debut)} · {c.activite}</Texte>
                      <Texte doux petit>
                        {c.coach ? `avec ${c.coach} · ` : ''}{c.places_restantes > 0 ? `${c.places_restantes} place${c.places_restantes > 1 ? 's' : ''}` : `complet${c.en_attente ? ` · ${c.en_attente} en attente` : ''}`}
                      </Texte>
                    </View>
                    {c.inscrit ? (
                      <Pastille texte="Inscrit" couleur={couleurs.vert} />
                    ) : !c.ouvert ? (
                      <Texte doux petit>bientôt</Texte>
                    ) : c.places_restantes > 0 ? (
                      <Bouton titre="Réserver" onPress={() => reserver(c)} desactive={envoi} style={{ paddingVertical: 6 }} />
                    ) : c.rang_attente > 0 ? (
                      <Pressable onPress={() => action(() => supabase.rpc('quitter_attente', { p_slot: c.id }), () => 'Vous avez quitté la liste d\'attente.')}>
                        <Pastille texte={`En attente · ${c.rang_attente}${c.rang_attente === 1 ? 'er' : 'e'}`} couleur={couleurs.orange} />
                        <Texte doux petit style={{ textAlign: 'right', marginTop: 2 }}>quitter</Texte>
                      </Pressable>
                    ) : (
                      <Bouton titre="Liste d'attente" variante="contour" desactive={envoi} style={{ paddingVertical: 6 }}
                        onPress={() => action(() => supabase.rpc('rejoindre_attente', { p_slot: c.id }),
                          (rang) => `Vous êtes ${rang === 1 ? '1er' : `${rang}e`} sur la liste d'attente. Si une place se libère, vous serez inscrit automatiquement et prévenu par e-mail.`)} />
                    )}
                  </View>
                  {invitationDispo && c.ouvert && c.places_restantes > 0 ? (
                    invitation?.slot.id === c.id ? (
                      <View style={{ marginTop: espace.s }}>
                        <Champ libelle="Prénom de votre invité" valeur={invitation.prenom} onChange={(v) => setInvitation({ ...invitation, prenom: v })} />
                        <Champ libelle="Son téléphone (facultatif)" valeur={invitation.tel} onChange={(v) => setInvitation({ ...invitation, tel: v })} clavier="phone-pad" />
                        <View style={{ flexDirection: 'row', gap: espace.s }}>
                          <Bouton titre="Inviter" onPress={inviter} desactive={envoi} style={{ flex: 1 }} />
                          <Bouton titre="Annuler" variante="contour" onPress={() => setInvitation(null)} style={{ flex: 1 }} />
                        </View>
                      </View>
                    ) : (
                      <Pressable onPress={() => setInvitation({ slot: c, prenom: '', tel: '' })} style={{ marginTop: 4 }}>
                        <Texte petit style={{ color: couleurs.primaireFonce }}>+ Inviter quelqu'un sur ce créneau</Texte>
                      </Pressable>
                    )
                  ) : null}
                </View>
              ))}
            </Carte>
          ))}

            </>
          ) : null}

          <SousTitre>Historique</SousTitre>
          {d.historique.length === 0 ? <Vide>Pas encore de séance.</Vide> : null}
          {d.historique.map((s) => (
            <Carte key={s.id} style={{ paddingVertical: espace.m }}>
              <Ligne libelle={`${dateCourte(s.date)} · ${s.activity?.nom ?? ''}`} valeur={s.duree_min ? `${s.duree_min} min` : ''} />
              {s.ressenti ? <Texte doux petit>« {s.ressenti} »{s.intensite ? ` · intensité ${s.intensite}/10` : ''}</Texte> : null}
            </Carte>
          ))}
        </>
      ) : null}
    </Ecran>
  );
}
