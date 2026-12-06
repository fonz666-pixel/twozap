import { router } from 'expo-router';
import { useEffect, useState } from 'react';

import { CarteNotifications } from '@/components/carte-notifications';
import { ChampsCoordonnees, CHAMPS_PROFIL, Coordonnees, versBase, versFormulaire } from '@/components/coordonnees';
import { Bouton, Carte, Ecran, SousTitre, Texte } from '@/components/ui';
import { useChargement, verifier } from '@/lib/donnees';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { couleurs, espace } from '@/theme';

/** L'adhérent modifie ses propres coordonnées (adresse, téléphone, contact d'urgence). Le reste de la fiche est tenu par le coach. */
export default function MonProfil() {
  const { profil, deconnexion } = useSession();
  const { donnees: d, erreur, chargement, recharger } = useChargement(async () =>
    (await supabase.from('profiles').select(CHAMPS_PROFIL).eq('id', profil!.id).single().then(verifier)) as any, [profil?.id]);
  const [f, setF] = useState<Coordonnees | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);
  const [envoi, setEnvoi] = useState(false);
  useEffect(() => { if (d) setF(versFormulaire(d)); }, [d]);

  async function enregistrer() {
    if (!f) return;
    const r = versBase(f);
    if (r.erreur) return setMessage({ ok: false, texte: r.erreur });
    setEnvoi(true);
    const { error } = await supabase.from('profiles').update(r.valeurs!).eq('id', profil!.id);
    setEnvoi(false);
    setMessage(error ? { ok: false, texte: error.message } : { ok: true, texte: 'Vos coordonnées sont enregistrées.' });
    if (!error) recharger();
  }

  return (
    <Ecran titre="Mon profil" sousTitre="Vos coordonnées, vos notifications" chargement={chargement && !d} erreur={erreur} recharger={recharger}>
      <Bouton titre="← Retour" variante="contour" onPress={() => router.canGoBack() ? router.back() : router.replace('/accueil')} style={{ marginBottom: espace.l }} />
      {f && d ? (
        <>
          <SousTitre>Mes coordonnées</SousTitre>
          <Carte>
            <ChampsCoordonnees f={f} setF={setF} />
            <Texte doux petit>E-mail de connexion : {d.email ?? '—'}. Pour le changer, demandez à votre coach.</Texte>
          </Carte>
          {message ? <Carte accent={message.ok ? couleurs.vert : couleurs.rouge}><Texte>{message.texte}</Texte></Carte> : null}
          <Bouton titre={envoi ? 'Enregistrement…' : 'Enregistrer'} onPress={enregistrer} desactive={envoi} />

          <SousTitre>Notifications</SousTitre>
          <CarteNotifications />

          <Bouton titre="Guide de l'appli" variante="contour" onPress={() => router.push('/guide')} style={{ marginTop: espace.l }} />
          <Bouton titre="Se déconnecter" variante="contour" onPress={deconnexion} style={{ marginTop: espace.s }} />
        </>
      ) : null}
    </Ecran>
  );
}
