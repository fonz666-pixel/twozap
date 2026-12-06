import { Bell, BellOff } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Bouton, Carte, Texte } from '@/components/ui';
import { activerNotifications, desactiverNotifications, etatNotifications, type EtatNotif } from '@/lib/notifications';
import { couleurs, espace } from '@/theme';

/**
 * Activer les notifications sur cet appareil (rappel la veille, place libérée, séance déplacée, messages).
 * `discret` : n'affiche rien si elles sont déjà actives ou impossibles (accueil adhérent).
 */
export function CarteNotifications({ discret = false, pour = 'adherent' }: { discret?: boolean; pour?: 'adherent' | 'coach' }) {
  const [etat, setEtat] = useState<EtatNotif | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);
  const [envoi, setEnvoi] = useState(false);

  useEffect(() => { etatNotifications().then(setEtat).catch(() => setEtat('indisponible')); }, []);
  if (!etat || (discret && ['actives', 'indisponible', 'refusees'].includes(etat))) return null;

  const usages = pour === 'coach'
    ? 'Messages des adhérents, directement sur ce téléphone.'
    : 'Rappel la veille de vos séances (avec ce qu\'il faut apporter), place libérée, séance déplacée, messages de votre coach.';

  return (
    <Carte accent={etat === 'actives' ? couleurs.vert : couleurs.primaire}>
      <View style={{ flexDirection: 'row', gap: espace.m, alignItems: 'flex-start' }}>
        {etat === 'actives' ? <Bell size={22} color={couleurs.vert} /> : <BellOff size={22} color={couleurs.primaire} />}
        <View style={{ flex: 1, gap: 4 }}>
          <Texte gras>{etat === 'actives' ? 'Notifications activées' : 'Recevoir les notifications'}</Texte>
          <Texte doux petit>{usages}</Texte>
          {etat === 'iphone_installer' ? (
            <Texte petit style={{ marginTop: 4 }}>
              Sur iPhone : touchez le bouton Partager de Safari, puis « Sur l'écran d'accueil ». Ouvrez ensuite Twozap depuis son icône pour activer les notifications.
            </Texte>
          ) : null}
          {etat === 'refusees' ? <Texte petit style={{ color: couleurs.orange }}>Refusées sur ce navigateur : à réautoriser dans ses réglages (site twozap).</Texte> : null}
          {etat === 'indisponible' ? <Texte petit doux>Ce navigateur ne gère pas les notifications.</Texte> : null}
          {message ? <Texte petit style={{ color: message.ok ? couleurs.vert : couleurs.rouge }}>{message.texte}</Texte> : null}
        </View>
      </View>
      {etat === 'inactives' ? (
        <Bouton titre="Activer sur ce téléphone" desactive={envoi} style={{ marginTop: espace.m }} onPress={async () => {
          setEnvoi(true);
          const r = await activerNotifications().catch((e) => ({ ok: false, message: String(e?.message ?? e) }));
          setMessage({ ok: r.ok, texte: r.message }); setEnvoi(false);
          setEtat(await etatNotifications());
        }} />
      ) : null}
      {etat === 'actives' && !discret ? (
        <Bouton titre="Désactiver sur ce téléphone" variante="contour" desactive={envoi} style={{ marginTop: espace.m }} onPress={async () => {
          setEnvoi(true); await desactiverNotifications(); setEnvoi(false); setMessage(null); setEtat(await etatNotifications());
        }} />
      ) : null}
    </Carte>
  );
}
