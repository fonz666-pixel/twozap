import { router, useLocalSearchParams } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Conversation } from '@/components/conversation';
import { useChargement, verifier } from '@/lib/donnees';
import { supabase } from '@/lib/supabase';
import { couleurs, espace, largeurMax, polices } from '@/theme';

/** Conversation du coach avec un adhérent. */
export default function MessagesCoach() {
  const { id, texte } = useLocalSearchParams<{ id: string; texte?: string }>();
  const { donnees: a } = useChargement(async () =>
    supabase.from('adherents').select('profile:profiles!adherents_profile_id_fkey(prenom, nom)').eq('id', id).single().then(verifier), [id]);
  const p = (a as any)?.profile;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: couleurs.fond }} edges={['top']}>
      <View style={{ flex: 1, width: '100%', maxWidth: largeurMax, alignSelf: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: espace.s, padding: espace.l, borderBottomWidth: 1, borderBottomColor: couleurs.bordure }}>
          <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/coach'))}><ChevronLeft size={24} color={couleurs.texte} /></Pressable>
          <Text style={{ fontFamily: polices.titre, fontSize: 24, color: couleurs.titre, textTransform: 'uppercase' }}>{p ? `${p.prenom} ${p.nom}` : 'Messages'}</Text>
        </View>
        <Conversation adherentId={id} brouillon={texte} />
      </View>
    </SafeAreaView>
  );
}
