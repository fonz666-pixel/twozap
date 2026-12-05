import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Bouton, Carte, Champ, Pastille, SousTitre, Texte } from '@/components/ui';
import { useChargement, verifier } from '@/lib/donnees';
import { dateCourte, heure } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { couleurs, espace } from '@/theme';

const STATUT: Record<string, [string, string]> = {
  envoye: ['Envoyé', couleurs.vert],
  en_attente: ['En attente', couleurs.orange],
  erreur: ['Erreur', couleurs.rouge],
  ignore: ['Compte démo', couleurs.texteDoux],
};

/**
 * E-mails automatiques (réservation, annulation, rappel, carnet, questionnaire) :
 * expéditeur, derniers envois et leur statut. Envoi par Brevo, chaque minute.
 */
export function JournalEmails() {
  const [voir, setVoir] = useState<string | null>(null);
  const [exp, setExp] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const { donnees: d, recharger } = useChargement(async () => {
    const [liste, reglage] = await Promise.all([
      supabase.from('emails').select('id, type, destinataire, sujet, corps, statut, erreur, cree_le, envoye_le').order('cree_le', { ascending: false }).limit(25).then(verifier),
      supabase.from('reglages').select('valeur').eq('cle', 'email_expediteur').maybeSingle().then(verifier),
    ]);
    return { liste: liste as any[], expediteur: ((reglage as any)?.valeur ?? {}) as { nom?: string; email?: string } };
  }, []);

  async function enregistrer() {
    const { error } = await supabase.from('reglages').update({ valeur: { nom: d?.expediteur.nom || 'Twozap', email: (exp ?? '').trim() }, modifie_le: new Date().toISOString() }).eq('cle', 'email_expediteur');
    setInfo(error ? error.message : 'Adresse d’expédition enregistrée.');
    setExp(null); recharger();
  }

  async function envoyerMaintenant() {
    const { data, error } = await supabase.functions.invoke('courriel', { body: {} });
    setInfo(error ? error.message : data?.attente ? `Rien n’est parti : ${data.attente}.` : `${data?.envoyes ?? 0} e-mail(s) envoyé(s).`);
    recharger();
  }

  const attente = d?.liste.filter((e) => e.statut === 'en_attente').length ?? 0;
  return (
    <>
      <SousTitre>E-mails automatiques</SousTitre>
      <Carte accent={d?.expediteur.email ? couleurs.vert : couleurs.orange}>
        <Texte doux petit>Réservation, annulation, rappel la veille, carnet rechargé, questionnaire de santé.</Texte>
        <Texte style={{ marginTop: espace.s }}>
          Expéditeur : <Texte gras>{d?.expediteur.email || 'à configurer'}</Texte>
        </Texte>
        {exp === null ? (
          <Pressable onPress={() => setExp(d?.expediteur.email ?? '')}><Texte petit style={{ color: couleurs.primaire, marginTop: 4 }}>Modifier l’adresse d’expédition</Texte></Pressable>
        ) : (
          <View style={{ marginTop: espace.s }}>
            <Champ libelle="Adresse validée chez Brevo" valeur={exp} onChange={setExp} clavier="email-address" placeholder="contact@twozap.fr" />
            <Bouton titre="Enregistrer" onPress={enregistrer} />
          </View>
        )}
        {attente ? <Texte petit style={{ color: couleurs.orange, marginTop: espace.s }}>{attente} e-mail(s) en attente d’envoi.</Texte> : null}
        {info ? <Texte petit style={{ marginTop: espace.s }}>{info}</Texte> : null}
        <Bouton titre="Envoyer maintenant" variante="contour" onPress={envoyerMaintenant} style={{ marginTop: espace.m }} />
      </Carte>
      {(d?.liste ?? []).map((e) => (
        <Carte key={e.id} onPress={() => setVoir(voir === e.id ? null : e.id)} style={{ paddingVertical: espace.m }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: espace.s }}>
            <Texte gras numberOfLines={voir === e.id ? undefined : 1} style={{ flex: 1 }}>{e.sujet}</Texte>
            <Pastille texte={STATUT[e.statut]?.[0] ?? e.statut} couleur={STATUT[e.statut]?.[1] ?? couleurs.texteDoux} />
          </View>
          <Texte doux petit>{e.destinataire ?? 'sans adresse'} · {dateCourte(e.cree_le)} {heure(e.cree_le)}</Texte>
          {voir === e.id && e.erreur ? <Texte petit style={{ color: couleurs.rouge }}>{e.erreur}</Texte> : null}
        </Carte>
      ))}
    </>
  );
}
