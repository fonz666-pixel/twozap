import { router, usePathname } from 'expo-router';
import { Compass, X } from 'lucide-react-native';
import { Pressable, Text, View } from 'react-native';

import { setVisite, useVisite } from '@/lib/visite';
import { couleurs, polices } from '@/theme';

/** Pastille flottante « Visite » : retour à la liste des étapes de la démonstration. */
export function PastilleVisite() {
  const actif = useVisite();
  const chemin = usePathname();
  if (!actif || chemin === '/visite' || chemin === '/connexion' || chemin === '/coach/borne') return null;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', right: 14, bottom: 96, flexDirection: 'row', alignItems: 'center',
      backgroundColor: couleurs.primaire, borderRadius: 999, shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 10, elevation: 8 }}>
      <Pressable onPress={() => router.navigate('/visite')} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 14, paddingRight: 6, paddingVertical: 10 }}>
        <Compass size={18} color={couleurs.surPrimaire} />
        <Text style={{ fontFamily: polices.gras, color: couleurs.surPrimaire }}>Visite</Text>
      </Pressable>
      <Pressable onPress={() => setVisite(false)} hitSlop={8} style={{ paddingRight: 12, paddingLeft: 4, paddingVertical: 10 }}>
        <X size={16} color={couleurs.surPrimaire} />
      </Pressable>
    </View>
  );
}
