import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';

import { AccesQr } from '@/components/acces-qr';
import { CarnetCoach } from '@/components/carnet-coach';
import { QuestionnaireCoach } from '@/components/questionnaire-coach';
import { MontreEtRecords } from '@/components/montre-records';
import { CarteParcoursCoach } from '@/components/parcours';
import { CarteStrava } from '@/components/strava';
import { ProgrammeAdherent } from '@/components/programme-adherent';
import { StatutMembre } from '@/components/statut-membre';
import { SyntheseBilans } from '@/components/synthese-bilans';
import { TableauSuivi } from '@/components/tableau-suivi';
import { Suivi, useSuivi } from '@/components/suivi';
import { Bouton, Carte, Chiffre, Ecran, Ligne, Pastille, SousTitre, Texte } from '@/components/ui';
import { lireReglages, useChargement, verifier } from '@/lib/donnees';
import { dateCourte, dateLongueAn, LIBELLES_CATEGORIE, LIBELLES_MESURE, nombre } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { dateFinCarnet, solde } from '@/metier/carnet';
import { couleurFeu, feuForme, MENTION_FORME } from '@/metier/forme';
import { couleurs, espace } from '@/theme';

const MESURES_FICHE = ['score_inbody', 'poids', 'masse_grasse_pct', 'masse_musculaire', 'graisse_viscerale', 'niveau_graisse_viscerale'];

/** Ouvre le PDF d'un bilan (lien temporaire de 10 minutes : les PDF ne sont pas publics). */
async function ouvrirPdf(chemin: string) {
  const { data } = await supabase.storage.from('bilans').createSignedUrl(chemin, 600);
  if (data?.signedUrl) Linking.openURL(data.signedUrl);
}

/** Fiche adhérent : informations, carnet, forme, bilans (saisie, courbes, comparaison), zones FC, séances. */
export default function FicheAdherent() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { donnees: d, erreur, chargement, recharger } = useChargement(async () => {
    const [reglages, adherent, achats, bilans, mesures, seances, formes, screening, zones, privees, aVenir] = await Promise.all([
      lireReglages(),
      supabase
        .from('adherents')
        .select('*, profile:profiles!adherents_profile_id_fkey(*), coach:profiles!adherents_coach_id_fkey(prenom), etape:methode_etapes(nom)')
        .eq('id', id)
        .single()
        .then(verifier),
      supabase.from('package_purchases').select('seances_restantes, achete_le').eq('adherent_id', id).then(verifier),
      supabase.from('assessments').select('id, date, type, notes, document_path, categorie').eq('adherent_id', id).order('date').then(verifier),
      supabase.from('measurements').select('assessment_id, type, valeur, unite').eq('adherent_id', id).then(verifier),
      supabase.from('sessions').select('id, date, intensite, ressenti, note_coach, activity:activities(nom)').eq('adherent_id', id).order('date', { ascending: false }).limit(60).then(verifier),
      supabase.from('readiness_checks').select('date, score, commentaire').eq('adherent_id', id).order('date', { ascending: false }).limit(1).then(verifier),
      supabase.from('health_screening').select('id, rempli_le, reponses, precisions, valide_le, consentement_signe').eq('adherent_id', id).order('rempli_le', { ascending: false }).limit(1).then(verifier),
      supabase.from('hr_zones').select('*').eq('adherent_id', id).order('date', { ascending: false }).limit(1).then(verifier),
      supabase.from('adherent_infos_privees').select('*').eq('adherent_id', id).maybeSingle().then(verifier),
      supabase.from('bookings').select('id, debut, statut, activity:activities(nom)').eq('adherent_id', id).gte('debut', new Date().toISOString())
        .neq('statut', 'annulee').order('debut').limit(10).then(verifier),
    ]);
    return {
      reglages,
      a: adherent as any,
      solde: solde(achats as any[]),
      bilans: bilans as any[],
      mesures: mesures as any[],
      seances: seances as any[],
      forme: (formes as any[])[0] ?? null,
      screening: (screening as any[])[0] ?? null,
      zones: (zones as any[])[0] ?? null,
      privees: (privees ?? null) as any,
      aVenir: aVenir as any[],
    };
  }, [id]);
  const suivi = useSuivi(id);
  const [historique, setHistorique] = useState(false);
  const [toutesSeances, setToutesSeances] = useState(false);

  const p = d?.a.profile;
  const age = p?.date_naissance ? Math.floor((Date.now() - new Date(p.date_naissance).getTime()) / 31557600000) : null;
  const fin = d ? dateFinCarnet(d.solde, Number(d.a.frequence_cible)) : null;
  const val = (bilanId: string, type: string) => d?.mesures.find((m) => m.assessment_id === bilanId && m.type === type);

  return (
    <Ecran
      titre={p ? `${p.prenom} ${p.nom}` : 'Fiche adhérent'}
      sousTitre={d ? `${d.a.public_cible === 'performance' ? 'Performance' : 'Bien-être'}${age ? ` · ${age} ans` : ''} · coach ${d.a.coach?.prenom ?? '—'}` : undefined}
      chargement={chargement && !d}
      erreur={erreur}
      recharger={recharger}>
      <Bouton titre="← Retour" variante="contour" onPress={() => router.canGoBack() ? router.back() : router.navigate('/coach')} style={{ marginBottom: espace.s }} />
      {d ? (
        <>
          <Bouton titre="✏️  Modifier la fiche client" onPress={() => router.push({ pathname: '/coach/modifier-adherent', params: { id } })}
            style={{ marginBottom: espace.l }} />
          <Carte>
            <Ligne libelle="Objectif" valeur={d.a.objectif_principal} />
            <Ligne libelle="Étape de la méthode" valeur={d.a.etape?.nom ?? '—'} />
            <Ligne libelle="Fréquence cible" valeur={`${String(d.a.frequence_cible).replace('.', ',')} / semaine`} />
            <Ligne libelle="Entré le" valeur={dateCourte(d.a.date_entree)} />
            <Ligne libelle="Téléphone" valeur={p.telephone ?? '—'} />
            <Ligne libelle="E-mail" valeur={p.email ?? '—'} />
            <Ligne libelle="Adresse" valeur={[p.adresse, [p.code_postal, p.ville].filter(Boolean).join(' ')].filter(Boolean).join(', ') || '—'} />
            {p.contact_urgence ? <Ligne libelle="Urgence" valeur={p.contact_urgence} /> : null}
            <Ligne libelle="Né(e) le" valeur={p.date_naissance ? `${new Date(p.date_naissance).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}${age ? ` (${age} ans)` : ''}` : '—'} />
            {d.a.email_contact && d.a.email_contact !== p.email ? <Ligne libelle="E-mail de contact" valeur={d.a.email_contact} /> : null}
            <Ligne libelle="Profession" valeur={[d.a.profession, d.a.entreprise].filter(Boolean).join(' · ') || '—'} />
            <Ligne libelle="Sports" valeur={(d.a.sports ?? []).join(', ') || '—'} />
            {d.a.niveau_sportif ? <Ligne libelle="Niveau" valeur={NIVEAUX[d.a.niveau_sportif] ?? d.a.niveau_sportif} /> : null}
            {d.a.disponibilites ? <Ligne libelle="Disponibilités" valeur={d.a.disponibilites} /> : null}
            <Ligne libelle="Paiement" valeur={d.privees?.mode_paiement ? `${PAIEMENTS[d.privees.mode_paiement] ?? d.privees.mode_paiement}${d.privees.iban ? ` · IBAN …${d.privees.iban.slice(-4)}` : ''}` : '—'} />
            <Ligne libelle="Identifiant InBody" valeur={d.a.inbody_id ?? '—'} />
            <Ligne
              libelle="Contre-indications"
              valeur={
                d.screening?.valide_le ? (
                  <Pastille texte="Questionnaire validé" couleur={couleurs.vert} />
                ) : (
                  <Pastille texte="À valider" couleur={couleurs.rouge} />
                )
              }
            />
            {d.privees?.notes_coach ? <Texte doux petit style={{ marginTop: espace.s }}>📝 {d.privees.notes_coach}</Texte> : null}
          </Carte>

          <StatutMembre adherentId={id} statut={d.a.statut_membre ?? 'membre'} />

          <Bouton titre={`Écrire à ${p.prenom}`} onPress={() => router.push({ pathname: '/coach/messages/[id]', params: { id } })} style={{ marginBottom: espace.m }} />

          <ProgrammeAdherent adherentId={id} />

          <AccesQr adherentId={id} prenom={p.prenom} />

          <View style={{ flexDirection: 'row', gap: espace.m }}>
            <Carte style={{ flex: 1 }}>
              <Chiffre valeur={d.solde} legende="séances restantes" couleur={d.solde <= 2 ? couleurs.rouge : undefined} />
              {d.solde > 0 && fin ? <Texte doux petit>vide vers le {dateCourte(fin)}</Texte> : null}
            </Carte>
            <Carte style={{ flex: 1 }}>
              {d.forme ? (
                <>
                  <Chiffre
                    valeur={d.forme.score}
                    legende={`forme du ${dateCourte(d.forme.date)}`}
                    couleur={couleurFeu(feuForme(d.forme.score, d.reglages.score_forme_seuils))}
                  />
                </>
              ) : (
                <Texte doux>Pas de questionnaire</Texte>
              )}
            </Carte>
          </View>
          <CarnetCoach adherentId={id} prenom={p.prenom} onFait={recharger} />
          <QuestionnaireCoach q={d.screening} onFait={recharger} />
          {d.forme?.commentaire ? (
            <Carte accent={couleurs.orange}>
              <Texte>« {d.forme.commentaire} »</Texte>
            </Carte>
          ) : null}
          <Texte doux petit style={{ marginBottom: espace.s }}>{MENTION_FORME}</Texte>

          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <SousTitre>Bilans ({d.bilans.length})</SousTitre>
            <Bouton titre="+ Nouveau bilan" onPress={() => router.push({ pathname: '/coach/bilan/[id]', params: { id } })} style={{ paddingVertical: espace.s }} />
          </View>
          <View style={{ flexDirection: 'row', gap: espace.s, marginBottom: espace.m }}>
            <Bouton titre="Importer un InBody" variante="contour" onPress={() => router.push({ pathname: '/coach/import-inbody', params: { adherent: id } })}
              style={{ flex: 1 }} />
            <Bouton titre="Importer un test (VO2, force…)" variante="contour" onPress={() => router.push({ pathname: '/coach/import-test', params: { adherent: id } })}
              style={{ flex: 1 }} />
          </View>
          {suivi.donnees ? <TableauSuivi donnees={suivi.donnees} /> : null}
          {suivi.donnees ? (
            <SyntheseBilans adherentId={id} prenom={p.prenom} sexe={p.sexe} coach
              bilans={[...suivi.donnees.bilans, ...suivi.donnees.autresBilans]} mesures={suivi.donnees.toutesMesures} />
          ) : null}
          {suivi.donnees && suivi.donnees.bilans.length ? <Suivi donnees={suivi.donnees} /> : null}
          <Pressable onPress={() => setHistorique(!historique)} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <SousTitre>Historique ({d.bilans.length})</SousTitre>
            <Texte petit gras style={{ color: couleurs.primaire }}>{historique ? 'Replier' : 'Tout voir'}</Texte>
          </Pressable>
          {historique ? d.bilans.slice().reverse().map((b) => {
            const compo = (b.categorie ?? 'composition') === 'composition';
            const lignes = compo
              ? MESURES_FICHE.map((t) => ({ t, m: val(b.id, t) })).filter((x) => x.m)
              : d.mesures.filter((m) => m.assessment_id === b.id).map((m) => ({ t: m.type, m }));
            return (
              <Carte key={b.id} style={{ paddingVertical: espace.m }}>
                <Texte gras>{dateLongueAn(b.date)}</Texte>
                <Texte doux petit style={{ color: couleurs.primaire }}>{LIBELLES_CATEGORIE[b.categorie ?? 'composition']}</Texte>
                <Texte doux petit>
                  {lignes.map(({ t, m }) => `${LIBELLES_MESURE[t] ?? t} ${nombre(Number(m!.valeur))} ${m!.unite ?? ''}`.trim()).join(' · ')}
                </Texte>
                {b.notes ? <Texte doux petit style={{ fontStyle: 'italic' }}>{b.notes}</Texte> : null}
                {b.document_path ? (
                  <Pressable onPress={() => ouvrirPdf(b.document_path)} style={{ marginTop: 4 }}>
                    <Texte petit gras style={{ color: couleurs.primaire }}>Voir le compte rendu (PDF)</Texte>
                  </Pressable>
                ) : null}
              </Carte>
            );
          }) : null}

          {d.zones ? (
            <>
              <SousTitre>Zones de fréquence cardiaque (test VO2 max)</SousTitre>
              <Carte>
                {(d.zones.zones as any[]).map((z) => (
                  <Ligne key={z.zone} libelle={`Zone ${z.zone} · ${z.nom}`} valeur={`${z.min} – ${z.max} bpm`} />
                ))}
              </Carte>
            </>
          ) : null}

          <SousTitre>Séances à venir ({d.aVenir.length})</SousTitre>
          {d.aVenir.length === 0 ? <Texte doux petit style={{ marginBottom: espace.s }}>Aucune séance réservée.</Texte> : null}
          {d.aVenir.map((b) => (
            <Carte key={b.id} style={{ paddingVertical: espace.m }}>
              <Ligne libelle={`${dateCourte(b.debut)} · ${new Date(b.debut).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`}
                valeur={b.activity?.nom ?? ''} />
            </Carte>
          ))}
          <SousTitre>Séances faites ({d.seances.length}{d.seances.length >= 60 ? '+' : ''})</SousTitre>
          {(toutesSeances ? d.seances : d.seances.slice(0, 5)).map((s) => (
            <Carte key={s.id} style={{ paddingVertical: espace.m }}>
              <Ligne libelle={`${dateCourte(s.date)} · ${s.activity?.nom ?? ''}`} valeur={s.intensite ? `${s.intensite}/10` : s.ressenti ?? ''} />
              {s.ressenti ? <Texte doux petit>« {s.ressenti} »{s.note_coach ? ` · ${s.note_coach}` : ''}</Texte> : null}
            </Carte>
          ))}

          {d.seances.length > 5 ? (
            <Bouton titre={toutesSeances ? 'Voir moins' : `Voir les ${d.seances.length} séances`} variante="contour" onPress={() => setToutesSeances(!toutesSeances)}
              style={{ marginBottom: espace.m }} />
          ) : null}

          <CarteParcoursCoach adherentId={id} />
          <CarteStrava adherentId={id} pour="coach" />
          <MontreEtRecords adherentId={id} />
        </>
      ) : null}
    </Ecran>
  );
}

const NIVEAUX: Record<string, string> = { debutant: 'Débutant', reprise: 'Reprise', regulier: 'Régulier', confirme: 'Confirmé', competition: 'Compétition' };
const PAIEMENTS: Record<string, string> = { carte: 'Carte', prelevement: 'Prélèvement', virement: 'Virement', cheque: 'Chèque', especes: 'Espèces' };
