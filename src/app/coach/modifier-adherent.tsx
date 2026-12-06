import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { ZoneTexte } from '@/components/edition';
import { ChampsCoordonnees, CHAMPS_PROFIL, Coordonnees, versBase, versFormulaire } from '@/components/coordonnees';
import { Pressable, View } from 'react-native';

import { Bouton, Carte, Champ, Choix, Ecran, lireNombre, SousTitre, Texte } from '@/components/ui';
import { useChargement, verifier } from '@/lib/donnees';
import { supabase } from '@/lib/supabase';
import { couleurs, espace } from '@/theme';

/** Le coach modifie toute la fiche d'un adhérent : coordonnées (profiles) et suivi (adherents). */
export default function ModifierAdherent() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { donnees: d, erreur, chargement, recharger } = useChargement(async () => {
    const [a, coachs, etapes, privees] = await Promise.all([
      supabase.from('adherents').select(`*, profile:profiles!adherents_profile_id_fkey(id, ${CHAMPS_PROFIL})`).eq('id', id).single().then(verifier),
      supabase.from('profiles').select('id, prenom').in('role', ['coach', 'admin']).order('prenom').then(verifier),
      supabase.from('methode_etapes').select('id, nom').order('ordre').then(verifier),
      supabase.from('adherent_infos_privees').select('*').eq('adherent_id', id).maybeSingle().then(verifier),
    ]);
    return { a: a as any, coachs: coachs as any[], etapes: etapes as any[], privees: (privees ?? {}) as any };
  }, [id]);

  const [c, setC] = useState<Coordonnees | null>(null);
  const [s, setS] = useState<Record<string, string> | null>(null);
  const [sports, setSports] = useState<string[]>([]);
  const [autreSport, setAutreSport] = useState('');
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);
  const [envoi, setEnvoi] = useState(false);

  useEffect(() => {
    if (!d) return;
    setC(versFormulaire(d.a.profile));
    const e = d.a.date_entree?.match(/^(\d{4})-(\d{2})-(\d{2})/);
    setS({
      public_cible: d.a.public_cible ?? 'bien_etre', objectif_principal: d.a.objectif_principal ?? '',
      frequence_cible: String(d.a.frequence_cible ?? '').replace('.', ','), coach_id: d.a.coach_id ?? '',
      etape_id: d.a.etape_id ? String(d.a.etape_id) : '', inbody_id: d.a.inbody_id ?? '', statut: d.a.statut ?? 'actif',
      date_entree: e ? `${e[3]}/${e[2]}/${e[1]}` : '',
      profession: d.a.profession ?? '', entreprise: d.a.entreprise ?? '', situation_familiale: d.a.situation_familiale ?? '',
      niveau_sportif: d.a.niveau_sportif ?? '', disponibilites: d.a.disponibilites ?? '', comment_connu: d.a.comment_connu ?? '',
      email_contact: d.a.email_contact ?? d.a.profile.email ?? '',
      mode_paiement: d.privees.mode_paiement ?? '', titulaire_compte: d.privees.titulaire_compte ?? '', iban: d.privees.iban ?? '',
      bic: d.privees.bic ?? '', notes_coach: d.privees.notes_coach ?? '',
    });
    setSports(d.a.sports ?? []);
  }, [d]);

  async function enregistrer() {
    if (!c || !s || !d) return;
    setMessage(null);
    const p = versBase(c);
    if (p.erreur) return setMessage({ ok: false, texte: p.erreur });
    let entree: string | null = null;
    if (s.date_entree.trim()) {
      const m = s.date_entree.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
      if (!m) return setMessage({ ok: false, texte: "Date d'entrée au format JJ/MM/AAAA." });
      entree = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    }
    const iban = s.iban.replace(/\s+/g, '').toUpperCase();
    if (iban && !ibanValide(iban)) return setMessage({ ok: false, texte: "L'IBAN n'est pas valide : vérifiez les chiffres." });
    if (s.email_contact.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.email_contact.trim())) return setMessage({ ok: false, texte: "L'e-mail n'est pas valide." });
    const t = (x: string) => x.trim() || null;
    const tousSports = [...sports, ...autreSport.split(',').map((x) => x.trim()).filter(Boolean)];
    setEnvoi(true);
    const [r1, r2, r3] = await Promise.all([
      supabase.from('profiles').update({ ...p.valeurs, coach_id: s.coach_id || null }).eq('id', d.a.profile.id),
      supabase.from('adherents').update({
        public_cible: s.public_cible, objectif_principal: s.objectif_principal.trim() || null,
        frequence_cible: lireNombre(s.frequence_cible) ?? d.a.frequence_cible, coach_id: s.coach_id || null,
        etape_id: s.etape_id || null, inbody_id: s.inbody_id.trim() || null, statut: s.statut,
        ...(entree ? { date_entree: entree } : {}),
        profession: t(s.profession), entreprise: t(s.entreprise), situation_familiale: t(s.situation_familiale),
        sports: [...new Set(tousSports)], niveau_sportif: t(s.niveau_sportif), disponibilites: t(s.disponibilites),
        comment_connu: t(s.comment_connu), email_contact: t(s.email_contact),
      }).eq('id', id),
      supabase.from('adherent_infos_privees').upsert({
        adherent_id: id, mode_paiement: t(s.mode_paiement), titulaire_compte: t(s.titulaire_compte), iban: iban || null,
        bic: t(s.bic.toUpperCase()), notes_coach: t(s.notes_coach), maj_le: new Date().toISOString(),
      }),
    ]);
    setEnvoi(false);
    const err = r1.error ?? r2.error ?? r3.error;
    if (err) return setMessage({ ok: false, texte: err.message });
    setMessage({ ok: true, texte: 'Fiche enregistrée.' });
    setAutreSport('');
    recharger();
  }

  const m = (k: string) => (v: string) => s && setS({ ...s, [k]: v });

  return (
    <Ecran titre="Modifier la fiche" sousTitre={d ? `${d.a.profile.prenom} ${d.a.profile.nom}` : undefined} chargement={chargement && !d} erreur={erreur} recharger={recharger}>
      <Bouton titre="← Retour à la fiche" variante="contour" onPress={() => router.canGoBack() ? router.back() : router.replace({ pathname: '/coach/adherent/[id]', params: { id } })}
        style={{ marginBottom: espace.l }} />
      {c && s && d ? (
        <>
          <SousTitre>Coordonnées</SousTitre>
          <Carte>
            <ChampsCoordonnees f={c} setF={setC} />
            <Texte doux petit>E-mail de connexion : {d.a.profile.email ?? '—'} (ne se change pas ici : c'est l'identifiant de son accès).</Texte>
          </Carte>

          <SousTitre>Suivi</SousTitre>
          <Carte>
            <Choix libelle="Coach référent" valeur={s.coach_id} onChange={m('coach_id')}
              options={[...d.coachs.map((x) => [x.id, x.prenom] as [string, string]), ['', 'Aucun']]} />
            <Choix libelle="Public" valeur={s.public_cible} onChange={m('public_cible')} options={[['bien_etre', 'Bien-être'], ['performance', 'Performance']]} />
            <Champ libelle="Objectif principal" valeur={s.objectif_principal} onChange={m('objectif_principal')} />
            <Choix libelle="Étape de la méthode" valeur={s.etape_id} onChange={m('etape_id')}
              options={d.etapes.map((x) => [String(x.id), x.nom] as [string, string])} />
            <Champ libelle="Fréquence cible" unite="séances / semaine" valeur={s.frequence_cible} onChange={m('frequence_cible')} clavier="decimal-pad" />
            <Champ libelle="Date d'entrée" valeur={s.date_entree} onChange={m('date_entree')} placeholder="JJ/MM/AAAA" />
            <Champ libelle="Identifiant InBody" valeur={s.inbody_id} onChange={m('inbody_id')} placeholder="celui saisi dans Lookin'Body 120" />
            <Choix libelle="Statut" valeur={s.statut} onChange={m('statut')} options={[['actif', 'Actif'], ['pause', 'En pause'], ['inactif', 'Inactif']]} />
          </Carte>

          <SousTitre>Profil et sport</SousTitre>
          <Carte>
            <Champ libelle="E-mail de contact" valeur={s.email_contact} onChange={m('email_contact')} clavier="email-address" />
            <Champ libelle="Profession" valeur={s.profession} onChange={m('profession')} placeholder="ex. infirmière, commercial…" />
            <Champ libelle="Entreprise" valeur={s.entreprise} onChange={m('entreprise')} placeholder="utile pour les offres entreprises" />
            <Choix libelle="Situation familiale" valeur={s.situation_familiale} onChange={m('situation_familiale')}
              options={[['celibataire', 'Célibataire'], ['couple', 'En couple'], ['couple_enfants', 'Couple avec enfants'], ['parent_seul', 'Parent seul'], ['', 'Non précisé']]} />
            <Texte gras style={{ marginBottom: espace.xs }}>Sports pratiqués</Texte>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espace.s, marginBottom: espace.s }}>
              {[...new Set([...SPORTS, ...sports])].map((x) => {
                const oui = sports.includes(x);
                return (
                  <Pressable key={x} onPress={() => setSports(oui ? sports.filter((y) => y !== x) : [...sports, x])}
                    style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1,
                      borderColor: oui ? couleurs.primaire : couleurs.bordure, backgroundColor: oui ? couleurs.primaireClair : 'transparent' }}>
                    <Texte petit style={{ color: oui ? couleurs.primaire : couleurs.texte }}>{oui ? '✓ ' : ''}{x}</Texte>
                  </Pressable>
                );
              })}
            </View>
            <Champ libelle="Autre sport" valeur={autreSport} onChange={setAutreSport} placeholder="ex. padel, aviron (séparés par des virgules)" />
            <Choix libelle="Niveau sportif" valeur={s.niveau_sportif} onChange={m('niveau_sportif')}
              options={[['debutant', 'Débutant'], ['reprise', 'Reprise'], ['regulier', 'Régulier'], ['confirme', 'Confirmé'], ['competition', 'Compétition']]} />
            <Champ libelle="Disponibilités" valeur={s.disponibilites} onChange={m('disponibilites')} placeholder="ex. midi en semaine, samedi matin" />
            <Choix libelle="Comment nous a-t-il connus ?" valeur={s.comment_connu} onChange={m('comment_connu')}
              options={[['bouche_a_oreille', 'Bouche-à-oreille'], ['reseaux', 'Réseaux sociaux'], ['google', 'Google'], ['entreprise', 'Entreprise'], ['passage', 'Passage'], ['autre', 'Autre']]} />
          </Carte>

          <SousTitre>Paiement (visible des coachs seulement)</SousTitre>
          <Carte>
            <Choix libelle="Mode de paiement" valeur={s.mode_paiement} onChange={m('mode_paiement')}
              options={[['carte', 'Carte'], ['prelevement', 'Prélèvement'], ['virement', 'Virement'], ['cheque', 'Chèque'], ['especes', 'Espèces']]} />
            <Champ libelle="Titulaire du compte" valeur={s.titulaire_compte} onChange={m('titulaire_compte')} />
            <Champ libelle="IBAN" valeur={s.iban} onChange={m('iban')} placeholder="FR76 …" />
            <Champ libelle="BIC" valeur={s.bic} onChange={m('bic')} />
          </Carte>

          <SousTitre>Notes des coachs (jamais montrées au client)</SousTitre>
          <Carte>
            <ZoneTexte libelle="Notes" valeur={s.notes_coach} onChange={m('notes_coach')} />
          </Carte>

          {message ? <Carte accent={message.ok ? couleurs.vert : couleurs.rouge}><Texte>{message.texte}</Texte></Carte> : null}
          <Bouton titre={envoi ? 'Enregistrement…' : 'Enregistrer'} onPress={enregistrer} desactive={envoi} />
        </>
      ) : null}
    </Ecran>
  );
}

const SPORTS = ['Course à pied', 'Vélo', 'Natation', 'Musculation', 'Fitness', 'Yoga', 'Pilates', 'Football', 'Rugby', 'Tennis', 'Padel',
  'Randonnée', 'Trail', 'Triathlon', 'Sports de combat', 'Danse', 'Ski', 'Surf', 'Golf', 'Aucun'];

/** Contrôle de l'IBAN (clé modulo 97). */
function ibanValide(iban: string) {
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(iban)) return false;
  const r = (iban.slice(4) + iban.slice(0, 4)).replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let reste = 0;
  for (const ch of r) reste = (reste * 10 + Number(ch)) % 97;
  return reste === 1;
}
