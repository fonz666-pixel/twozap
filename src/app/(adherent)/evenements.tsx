import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ZoneTexte } from '@/components/edition';
import { MediaVue } from '@/components/media';
import { Bouton, Carte, Champ, Ecran, Ligne, Pastille, SousTitre, Texte, Vide } from '@/components/ui';
import { useChargement, verifier } from '@/lib/donnees';
import { dateLongue, heure } from '@/lib/format';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { couleurs, espace } from '@/theme';

const CATEGORIE: Record<string, string> = { stage: 'Stage', atelier: 'Atelier', team_building: 'Team building', evenement: 'Événement' };

/** Stages, ateliers et offres entreprises : détail, inscription ou demande pour son entreprise. */
export default function Evenements() {
  const { adherentId } = useSession();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [ouvert, setOuvert] = useState<string | null>(id ?? null);
  const { donnees: d, erreur, chargement, recharger } = useChargement(async () => {
    const [evts, mes] = await Promise.all([
      supabase.from('evenements').select('*').eq('actif', true).order('debut', { ascending: true, nullsFirst: false }).then(verifier),
      supabase.from('inscriptions_evenement').select('id, evenement_id, statut, entreprise').eq('adherent_id', adherentId!).neq('statut', 'annulee').then(verifier),
    ]);
    const places = Object.fromEntries(await Promise.all((evts as any[]).filter((e) => e.places).map(async (e) =>
      [e.id, (await supabase.rpc('places_evenement', { p_evt: e.id })).data as number])));
    return { evts: (evts as any[]).filter((e) => !e.debut || new Date(e.debut) > new Date()), mes: mes as any[], places };
  }, [adherentId]);

  const pourMoi = d?.evts.filter((e) => e.public_cible !== 'entreprises') ?? [];
  const pros = d?.evts.filter((e) => e.public_cible !== 'adherents') ?? [];

  return (
    <Ecran titre="Stages et événements" sousTitre="Proposés par Patrice et Christophe" chargement={chargement && !d} erreur={erreur} recharger={recharger}>
      <Bouton titre="← Retour" variante="contour" onPress={() => (router.canGoBack() ? router.back() : router.navigate('/accueil'))} style={{ marginBottom: espace.m }} />
      {d ? (
        <>
          <SousTitre>Pour vous</SousTitre>
          {pourMoi.length === 0 ? <Vide>Pas de stage programmé pour l'instant. Les prochains apparaîtront ici.</Vide> : null}
          {pourMoi.map((e) => (
            <Offre key={e.id} e={e} ouvert={ouvert === e.id} basculer={() => setOuvert(ouvert === e.id ? null : e.id)}
              inscription={d.mes.find((m) => m.evenement_id === e.id && !m.entreprise)} prises={d.places[e.id]} recharger={recharger} pro={false} />
          ))}

          {pros.length ? (
            <>
              <SousTitre>Pour votre entreprise</SousTitre>
              <Texte doux petit style={{ marginBottom: espace.s }}>
                Votre entreprise pourrait en profiter ? Transmettez une demande : Patrice et Christophe recontactent la personne indiquée.
              </Texte>
              {pros.map((e) => (
                <Offre key={`p${e.id}`} e={e} ouvert={ouvert === `p${e.id}`} basculer={() => setOuvert(ouvert === `p${e.id}` ? null : `p${e.id}`)}
                  inscription={d.mes.find((m) => m.evenement_id === e.id && m.entreprise)} recharger={recharger} pro />
              ))}
            </>
          ) : null}
        </>
      ) : null}
    </Ecran>
  );
}

function Offre({ e, ouvert, basculer, inscription, prises, recharger, pro }: {
  e: any; ouvert: boolean; basculer: () => void; inscription?: any; prises?: number; recharger: () => void; pro: boolean;
}) {
  const [f, setF] = useState({ personnes: '1', message: '', entreprise: '', contact: '', email: '', telephone: '', date: '' });
  const [envoi, setEnvoi] = useState(false);
  const [retour, setRetour] = useState<{ ok: boolean; t: string } | null>(null);
  const maj = (k: string) => (v: string) => setF({ ...f, [k]: v });
  const restantes = e.places ? Math.max(0, e.places - (prises ?? 0)) : null;

  async function envoyer() {
    setRetour(null);
    if (pro && !f.entreprise.trim()) return setRetour({ ok: false, t: 'Indiquez le nom de l\'entreprise.' });
    if (pro && !f.email.trim() && !f.telephone.trim()) return setRetour({ ok: false, t: 'Indiquez un e-mail ou un téléphone pour le contact.' });
    setEnvoi(true);
    const { error } = await supabase.rpc('s_inscrire_evenement', {
      p_evt: e.id, p_personnes: Math.max(1, Number(f.personnes) || 1), p_message: f.message || null,
      p_entreprise: pro ? f.entreprise : null, p_contact: pro ? f.contact : null, p_email: pro ? f.email : null,
      p_telephone: pro ? f.telephone : null, p_date: pro ? f.date : null,
    });
    setEnvoi(false);
    if (error) return setRetour({ ok: false, t: error.message });
    setRetour({ ok: true, t: pro ? 'Demande transmise à Patrice et Christophe. Merci !' : 'Inscription enregistrée. Vos coachs sont prévenus.' });
    recharger();
  }
  async function annuler() {
    const { error } = await supabase.rpc('annuler_inscription_evenement', { p_id: inscription.id });
    if (error) return setRetour({ ok: false, t: error.message });
    recharger();
  }

  return (
    <Carte accent={couleurs.jaune} style={{ marginBottom: espace.m }}>
      {e.visuel_url ? <MediaVue url={e.visuel_url} hauteur={160} /> : null}
      <Ligne libelle={e.titre} valeur={<Pastille texte={CATEGORIE[e.categorie] ?? e.categorie} couleur={couleurs.jaune} />} style={{ marginTop: e.visuel_url ? espace.s : 0 }} />
      {e.accroche ? <Texte doux>{e.accroche}</Texte> : null}
      <Texte petit style={{ marginTop: 4 }}>
        {e.debut ? `📅 ${dateLongue(e.debut)}, ${heure(e.debut)}${e.fin ? ` – ${heure(e.fin)}` : ''}` : '📅 Date à convenir'}
        {e.lieu ? `  ·  📍 ${e.lieu}` : ''}{e.prix_texte ? `  ·  ${e.prix_texte}` : ''}
        {restantes != null && !pro ? `  ·  ${restantes} place${restantes > 1 ? 's' : ''} restante${restantes > 1 ? 's' : ''}` : ''}
      </Texte>
      {inscription ? (
        <Pastille texte={pro ? 'Demande transmise' : inscription.statut === 'confirmee' ? 'Inscription confirmée' : 'Vous êtes inscrit'} couleur={couleurs.vert} />
      ) : null}
      <Bouton titre={ouvert ? 'Fermer' : 'Voir le détail'} variante="contour" onPress={basculer} style={{ marginTop: espace.s }} />

      {ouvert ? (
        <View style={{ marginTop: espace.m }}>
          {e.description ? <Texte>{e.description}</Texte> : null}
          {(e.programme ?? []).length ? (
            <>
              <SousTitre>Programme</SousTitre>
              {e.programme.map((p: any, i: number) => (
                <View key={i} style={{ flexDirection: 'row', gap: espace.m, marginBottom: espace.s }}>
                  <Texte gras style={{ width: 58, color: couleurs.primaire }}>{p.heure}</Texte>
                  <View style={{ flex: 1 }}>
                    <Texte gras>{p.titre}</Texte>
                    {p.detail ? <Texte doux petit>{p.detail}</Texte> : null}
                  </View>
                </View>
              ))}
            </>
          ) : null}

          {inscription && !pro ? (
            <Bouton titre="Annuler mon inscription" variante="contour" onPress={annuler} style={{ marginTop: espace.m }} />
          ) : !inscription || pro ? (
            <View style={{ marginTop: espace.m }}>
              <SousTitre>{pro ? 'Demande pour mon entreprise' : 'Je m\'inscris'}</SousTitre>
              {pro ? (
                <>
                  <Champ libelle="Entreprise *" valeur={f.entreprise} onChange={maj('entreprise')} />
                  <Champ libelle="Personne à contacter" valeur={f.contact} onChange={maj('contact')} placeholder="Nom, fonction (RH, dirigeant…)" />
                  <View style={{ flexDirection: 'row', gap: espace.s }}>
                    <Champ libelle="E-mail" valeur={f.email} onChange={maj('email')} clavier="email-address" style={{ flex: 1 }} />
                    <Champ libelle="Téléphone" valeur={f.telephone} onChange={maj('telephone')} clavier="phone-pad" style={{ flex: 1 }} />
                  </View>
                  <View style={{ flexDirection: 'row', gap: espace.s }}>
                    <Champ libelle="Nombre de personnes" valeur={f.personnes} onChange={maj('personnes')} clavier="numeric" style={{ flex: 1 }} />
                    <Champ libelle="Période souhaitée" valeur={f.date} onChange={maj('date')} placeholder="ex. mars 2027" style={{ flex: 1 }} />
                  </View>
                </>
              ) : (
                <Champ libelle="Nombre de personnes (vous compris)" valeur={f.personnes} onChange={maj('personnes')} clavier="numeric" />
              )}
              <ZoneTexte libelle="Message (facultatif)" valeur={f.message} onChange={maj('message')} />
              <Bouton titre={pro ? 'Transmettre la demande' : 'Confirmer mon inscription'} onPress={envoyer} desactive={envoi || (restantes === 0 && !pro)} />
            </View>
          ) : null}
          {retour ? <Texte style={{ color: retour.ok ? couleurs.vert : couleurs.rouge, marginTop: espace.s }}>{retour.t}</Texte> : null}
        </View>
      ) : null}
    </Carte>
  );
}
