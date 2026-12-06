import { createElement } from 'react';
import { Image, Linking, Platform, Pressable, View } from 'react-native';
import { Play } from 'lucide-react-native';

import { Texte } from '@/components/ui';
import { estVideo, lienIntegre } from '@/lib/medias';
import { arrondi, couleurs, espace } from '@/theme';

/**
 * Affiche une photo, une vidéo envoyée dans l'appli, ou une vidéo YouTube / Vimeo (intégrée).
 * Sur téléphone natif, une vidéo s'ouvre dans le navigateur.
 */
export function MediaVue({ url, hauteur = 200, rond = true }: { url: string; hauteur?: number; rond?: boolean }) {
  const style = { width: '100%' as const, height: hauteur, borderRadius: rond ? arrondi.l : 0, overflow: 'hidden' as const, backgroundColor: couleurs.carteHaute };
  const integre = lienIntegre(url);
  if (Platform.OS === 'web' && integre) {
    return (
      <View style={style}>
        {createElement('iframe', { src: integre, style: { width: '100%', height: '100%', border: 0 }, allow: 'autoplay; encrypted-media; picture-in-picture', allowFullScreen: true })}
      </View>
    );
  }
  if (Platform.OS === 'web' && estVideo(url)) {
    return (
      <View style={style}>
        {createElement('video', { src: url, controls: true, playsInline: true, preload: 'metadata', style: { width: '100%', height: '100%', objectFit: 'cover', background: '#000' } })}
      </View>
    );
  }
  if (integre || estVideo(url)) {
    return (
      <Pressable onPress={() => Linking.openURL(url)} style={[style, { alignItems: 'center', justifyContent: 'center' }]}>
        <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: couleurs.primaire, alignItems: 'center', justifyContent: 'center' }}>
          <Play size={24} color={couleurs.surPrimaire} fill={couleurs.surPrimaire} />
        </View>
        <Texte doux petit style={{ marginTop: espace.s }}>Lire la vidéo</Texte>
      </Pressable>
    );
  }
  return <Image source={{ uri: url }} style={style} resizeMode="cover" />;
}
