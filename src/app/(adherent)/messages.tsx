import { router } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Conversation } from '@/components/conversation';
import { Texte } from '@/components/ui';
import { useSession } from '@/lib/session';
import { couleurs, espace, largeurMax, polices } from '@/theme';

/** Messagerie de l'adhérent avec ses coachs. */
export default function Messages() {
  const { adherentId } = useSession();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: couleurs.fond }} edges={['top']}>
      <View style={{ flex: 1, width: '100%', maxWidth: largeurMax, alignSelf: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: espace.s, padding: espace.l, borderBottomWidth: 1, borderBottomColor: couleurs.bordure }}>
          <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/accueil'))}><ChevronLeft size={24} color={couleurs.texte} /></Pressable>
          <View>
            <Text style={{ fontFamily: polices.titre, fontSize: 24, color: couleurs.titre, textTransform: 'uppercase' }}>Mes coachs</Text>
            <Texte doux petit>Patrice et Christophe vous répondent ici</Texte>
          </View>
        </View>
        {adherentId ? <Conversation adherentId={adherentId} /> : null}
      </View>
    </SafeAreaView>
  );
}
