import { Send } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { Texte } from '@/components/ui';
import { useChargement, verifier } from '@/lib/donnees';
import { dateCourte, heure } from '@/lib/format';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { arrondi, couleurs, espace, polices } from '@/theme';

/**
 * Fil de messages entre un adhérent et ses coachs (un fil par adhérent).
 * Les messages reçus sont marqués comme lus à l'ouverture. Actualisé toutes les 10 s.
 */
export function Conversation({ adherentId, brouillon }: { adherentId: string; brouillon?: string }) {
  const { profil } = useSession();
  const [texte, setTexte] = useState(brouillon ?? '');
  const [envoi, setEnvoi] = useState(false);
  const defile = useRef<any>(null);   // ScrollView (type de ref différent selon la plateforme)
  const { donnees: messages, recharger } = useChargement(async () => {
    const l = await supabase.from('messages').select('id, texte, created_at, lu, auteur_id, auteur:profiles(prenom, role)')
      .eq('adherent_id', adherentId).order('created_at').then(verifier);
    const aLire = (l as any[]).filter((m) => !m.lu && m.auteur_id !== profil?.id).map((m) => m.id);
    if (aLire.length) await supabase.from('messages').update({ lu: true }).in('id', aLire);
    return l as any[];
  }, [adherentId]);

  useEffect(() => { const t = setInterval(recharger, 10000); return () => clearInterval(t); }, [recharger]);
  useEffect(() => { setTimeout(() => defile.current?.scrollToEnd({ animated: false }), 50); }, [messages]);

  async function envoyer() {
    const t = texte.trim();
    if (!t || !profil) return;
    setEnvoi(true);
    const { error } = await supabase.from('messages').insert({ adherent_id: adherentId, auteur_id: profil.id, texte: t });
    setEnvoi(false);
    if (!error) { setTexte(''); recharger(); }
  }

  let jour = '';
  return (
    <View style={{ flex: 1 }}>
      <ScrollView ref={defile} contentContainerStyle={{ padding: espace.l, gap: 6 }}>
        {(messages ?? []).length === 0 ? <Texte doux style={{ textAlign: 'center', marginTop: espace.xl }}>Aucun message pour l'instant.</Texte> : null}
        {(messages ?? []).map((m) => {
          const moi = m.auteur_id === profil?.id;
          const j = dateCourte(m.created_at);
          const separateur = j !== jour ? (jour = j) : null;
          return (
            <View key={m.id}>
              {separateur ? <Texte doux petit style={{ textAlign: 'center', marginVertical: espace.s }}>{separateur}</Texte> : null}
              <View style={{ alignSelf: moi ? 'flex-end' : 'flex-start', maxWidth: '82%', backgroundColor: moi ? couleurs.primaire : couleurs.carteHaute,
                borderRadius: arrondi.m, borderBottomRightRadius: moi ? 4 : arrondi.m, borderBottomLeftRadius: moi ? arrondi.m : 4, paddingHorizontal: espace.m, paddingVertical: espace.s }}>
                {!moi ? <Text style={{ fontFamily: polices.gras, fontSize: 12, color: couleurs.primaire, marginBottom: 2 }}>{m.auteur?.prenom}</Text> : null}
                <Text style={{ fontFamily: polices.texte, fontSize: 15, lineHeight: 21, color: moi ? couleurs.surPrimaire : couleurs.texte }}>{m.texte}</Text>
                <Text style={{ fontFamily: polices.texte, fontSize: 11, color: moi ? couleurs.surPrimaire : couleurs.texteDoux, opacity: 0.7, alignSelf: 'flex-end', marginTop: 2 }}>{heure(m.created_at)}</Text>
              </View>
            </View>
          );
        })}
      </ScrollView>
      <View style={{ flexDirection: 'row', gap: espace.s, padding: espace.m, borderTopWidth: 1, borderTopColor: couleurs.bordure, backgroundColor: couleurs.barre }}>
        <TextInput value={texte} onChangeText={setTexte} placeholder="Votre message…" placeholderTextColor={couleurs.texteDoux} multiline
          onSubmitEditing={envoyer}
          style={{ flex: 1, backgroundColor: couleurs.carteHaute, color: couleurs.texte, borderRadius: 22, paddingHorizontal: espace.l, paddingVertical: 10, fontFamily: polices.texte, maxHeight: 120 }} />
        <Pressable onPress={envoyer} disabled={envoi || !texte.trim()} accessibilityLabel="Envoyer"
          style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: texte.trim() ? couleurs.primaire : couleurs.carteHaute, alignItems: 'center', justifyContent: 'center' }}>
          <Send size={20} color={texte.trim() ? couleurs.surPrimaire : couleurs.texteDoux} />
        </Pressable>
      </View>
    </View>
  );
}
