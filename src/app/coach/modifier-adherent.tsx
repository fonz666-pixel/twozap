import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { ChampsCoordonnees, CHAMPS_PROFIL, Coordonnees, versBase, versFormulaire } from '@/components/coordonnees';
import { Bouton, Carte, Champ, Choix, Ecran, lireNombre, SousTitre, Texte } from '@/components/ui';
import { useChargement, verifier } from '@/lib/donnees';
import { supabase } from '@/lib/supabase';
import { couleurs, espace } from '@/theme';

/** Le coach modifie toute la fiche d'un adhérent : coordonnées (profiles) et suivi (adherents). */
export default function ModifierAdherent() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { donnees: d, erreur, chargement, recharger } = useChargement(async () => {
    const [a, coachs, etapes] = await Promise.all([
      supabase.from('adherents').select(`*, profile:profiles!adherents_profile_id_fkey(id, ${CHAMPS_PROFIL})`).eq('id', id).single().then(verifier),
      supabase.from('profiles').select('id, prenom').in('role', ['coach', 'admin']).order('prenom').then(verifier),
      supabase.from('methode_etapes').select('id, nom').order('ordre').then(verifier),
    ]);
    return { a: a as any, coachs: coachs as any[], etapes: etapes as any[] };
  }, [id]);

  const [c, setC] = useState<Coordonnees | null>(null);
  const [s, setS] = useState<Record<string, string> | null>(null);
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
    });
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
    setEnvoi(true);
    const [r1, r2] = await Promise.all([
      supabase.from('profiles').update({ ...p.valeurs, coach_id: s.coach_id || null }).eq('id', d.a.profile.id),
      supabase.from('adherents').update({
        public_cible: s.public_cible, objectif_principal: s.objectif_principal.trim() || null,
        frequence_cible: lireNombre(s.frequence_cible) ?? d.a.frequence_cible, coach_id: s.coach_id || null,
        etape_id: s.etape_id || null, inbody_id: s.inbody_id.trim() || null, statut: s.statut,
        ...(entree ? { date_entree: entree } : {}),
      }).eq('id', id),
    ]);
    setEnvoi(false);
    const err = r1.error ?? r2.error;
    if (err) return setMessage({ ok: false, texte: err.message });
    setMessage({ ok: true, texte: 'Fiche enregistrée.' });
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

          {message ? <Carte accent={message.ok ? couleurs.vert : couleurs.rouge}><Texte>{message.texte}</Texte></Carte> : null}
          <Bouton titre={envoi ? 'Enregistrement…' : 'Enregistrer'} onPress={enregistrer} desactive={envoi} />
        </>
      ) : null}
    </Ecran>
  );
}
