import { Platform } from 'react-native';

import { supabase } from '@/lib/supabase';

/**
 * Notifications sur le téléphone (Web Push), pour l'appli web installée.
 * iPhone : seulement si l'appli est ajoutée à l'écran d'accueil (iOS 16.4 ou plus récent).
 */
export type EtatNotif = 'indisponible' | 'iphone_installer' | 'refusees' | 'actives' | 'inactives';

const web = () => Platform.OS === 'web' && typeof window !== 'undefined';
const iphone = () => web() && /iPhone|iPad|iPod/.test(navigator.userAgent);
const installee = () => web() && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true);

function versOctets(base64: string) {
  const b = (base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const brut = atob(b);
  return Uint8Array.from([...brut].map((c) => c.charCodeAt(0)));
}

export async function etatNotifications(): Promise<EtatNotif> {
  if (!web()) return 'indisponible';
  if (iphone() && !installee()) return 'iphone_installer';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'indisponible';
  if (Notification.permission === 'denied') return 'refusees';
  const reg = await navigator.serviceWorker.getRegistration('/');
  const abo = await reg?.pushManager.getSubscription();
  return abo && Notification.permission === 'granted' ? 'actives' : 'inactives';
}

/** Demande l'autorisation, abonne cet appareil et l'enregistre pour la personne connectée. */
export async function activerNotifications(): Promise<{ ok: boolean; message: string }> {
  if (!web()) return { ok: false, message: 'Disponible dans l\'appli web installée.' };
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return { ok: false, message: 'Notifications refusées. Elles se réactivent dans les réglages du navigateur.' };
  const { data: cle, error } = await supabase.rpc('push_cle_publique');
  if (error || !cle) return { ok: false, message: 'Notifications pas encore prêtes côté serveur.' };
  const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  await navigator.serviceWorker.ready;
  let abo = await reg.pushManager.getSubscription();
  if (!abo) abo = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: versOctets(cle as string) });
  const j = abo.toJSON() as any;
  const { error: e2 } = await supabase.rpc('push_abonner',
    { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_appareil: navigator.userAgent.slice(0, 200) });
  if (e2) return { ok: false, message: e2.message };
  await supabase.functions.invoke('notifier', { body: { test: true } });
  return { ok: true, message: 'Notifications activées : une notification de test arrive.' };
}

export async function desactiverNotifications() {
  if (!web()) return;
  const reg = await navigator.serviceWorker.getRegistration('/');
  const abo = await reg?.pushManager.getSubscription();
  if (abo) {
    await supabase.from('push_abonnements').delete().eq('endpoint', abo.endpoint);
    await abo.unsubscribe();
  }
}
