import * as DocumentPicker from 'expo-document-picker';

import { supabase } from '@/lib/supabase';

export type Media = { uri: string; nom: string; type: string };

/** Choix d'une photo ou d'une vidéo sur l'appareil. */
export async function choisirMedia(genre: 'image' | 'video' | 'tous' = 'tous'): Promise<Media | null> {
  const type = genre === 'image' ? ['image/*'] : genre === 'video' ? ['video/*'] : ['image/*', 'video/*'];
  const r = await DocumentPicker.getDocumentAsync({ type, copyToCacheDirectory: true });
  if (r.canceled || !r.assets?.length) return null;
  const f = r.assets[0];
  return { uri: f.uri, nom: f.name, type: f.mimeType ?? (/\.(mp4|mov|webm|m4v)$/i.test(f.name) ? 'video/mp4' : 'image/jpeg') };
}

/** Envoie le média dans le stockage public « publications » et renvoie son adresse. */
export async function envoyerMedia(m: Media, dossier: string): Promise<string> {
  const corps = await (await fetch(m.uri)).blob();
  const ext = (m.nom.split('.').pop() || (m.type.startsWith('video') ? 'mp4' : 'jpg')).toLowerCase().replace(/[^a-z0-9]/g, '');
  const chemin = `${dossier}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await supabase.storage.from('publications').upload(chemin, corps, { contentType: m.type, upsert: false });
  if (error) throw new Error(error.message);
  return supabase.storage.from('publications').getPublicUrl(chemin).data.publicUrl;
}

/** Vidéo hébergée (fichier) ou YouTube / Vimeo. */
export const estVideo = (url?: string | null) => !!url && /\.(mp4|mov|webm|m4v)(\?|$)/i.test(url);
export function lienIntegre(url?: string | null): string | null {
  if (!url) return null;
  const yt = url.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{6,})/);
  if (yt) return `https://www.youtube.com/embed/${yt[1]}`;
  const vi = url.match(/vimeo\.com\/(\d+)/);
  if (vi) return `https://player.vimeo.com/video/${vi[1]}`;
  return null;
}
