import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { Camera, ChevronLeft } from 'lucide-react-native';
import { useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';

import { Bouton, Carte, Champ, Ecran, Texte, lireNombre } from '@/components/ui';
import { useChargement, verifier } from '@/lib/donnees';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { lundiIso } from '@/metier/programme';
import { arrondi, couleurs, espace, polices } from '@/theme';

/** Échelle de 1 à 5 en pastilles. */
function Echelle({ libelle, valeur, onChange, bas, haut }: { libelle: string; valeur: number; onChange: (n: number) => void; bas: string; haut: string }) {
  return (
    <View style={{ marginBottom: espace.l }}>
      <Texte gras>{libelle}</Texte>
      <View style={{ flexDirection: 'row', gap: espace.s, marginTop: espace.s }}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable key={n} onPress={() => onChange(n)} style={{ flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: arrondi.s,
            backgroundColor: valeur === n ? couleurs.primaire : couleurs.carteHaute }}>
            <Text style={{ fontFamily: polices.chiffre, fontSize: 22, color: valeur === n ? couleurs.surPrimaire : couleurs.titre }}>{n}</Text>
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
        <Texte doux petit>{bas}</Texte><Texte doux petit>{haut}</Texte>
      </View>
    </View>
  );
}

/**
 * Bilan hebdomadaire (cahier des charges, écran 4) : poids, énergie, sommeil, difficultés, photo facultative.
 * Le coach le reçoit aussi dans la messagerie et y répond.
 */
export default function BilanHebdo() {
  const { adherentId, profil } = useSession();
  const semaine = lundiIso();
  const { donnees: deja } = useChargement(async () =>
    ((await supabase.from('bilans_hebdo').select('*').eq('adherent_id', adherentId!).eq('semaine', semaine).then(verifier)) as any[])[0] ?? null,
  [adherentId, semaine]);
  const [poids, setPoids] = useState('');
  const [energie, setEnergie] = useState(0);
  const [sommeil, setSommeil] = useState(0);
  const [difficultes, setDifficultes] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);

  async function choisirPhoto() {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.6 });
    if (!r.canceled) setPhoto(r.assets[0].uri);
  }

  async function envoyer() {
    if (!energie || !sommeil) return setMessage({ ok: false, texte: 'Indiquez votre énergie et votre sommeil.' });
    setEnvoi(true);
    let photo_path: string | null = null;
    if (photo) {
      // Photo dans l'espace privé de l'adhérent (visible de lui et de ses coachs seulement).
      const corps = await (await fetch(photo)).blob();
      photo_path = `${adherentId}/bilan-${semaine}.jpg`;
      const { error } = await supabase.storage.from('photos').upload(photo_path, corps, { upsert: true, contentType: 'image/jpeg' });
      if (error) { setEnvoi(false); return setMessage({ ok: false, texte: `Photo non envoyée : ${error.message}` }); }
    }
    const kg = lireNombre(poids);
    const { error } = await supabase.from('bilans_hebdo').upsert({
      adherent_id: adherentId, semaine, poids: kg, energie, sommeil, difficultes: difficultes.trim() || null, photo_path,
    }, { onConflict: 'adherent_id,semaine' });
    if (!error) {
      await supabase.from('messages').insert({ adherent_id: adherentId, auteur_id: profil!.id,
        texte: `Bilan de la semaine : ${kg ? `${String(kg).replace('.', ',')} kg · ` : ''}énergie ${energie}/5 · sommeil ${sommeil}/5${difficultes.trim() ? ` · ${difficultes.trim()}` : ''}${photo_path ? ' · photo jointe' : ''}` });
    }
    setEnvoi(false);
    if (error) return setMessage({ ok: false, texte: error.message });
    router.replace('/messages');
  }

  return (
    <Ecran titre="Bilan de la semaine" sousTitre="2 minutes, votre coach vous répond">
      <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/accueil'))} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: espace.m, marginTop: -espace.s }}>
        <ChevronLeft size={18} color={couleurs.texteDoux} /><Texte doux>Retour</Texte>
      </Pressable>
      {deja ? <Carte accent={couleurs.vert}><Texte>Bilan déjà envoyé cette semaine. Vous pouvez le compléter.</Texte></Carte> : null}
      <Carte>
        <Champ libelle="Poids ce matin" unite="kg" valeur={poids} onChange={setPoids} clavier="decimal-pad" placeholder={deja?.poids ? String(deja.poids).replace('.', ',') : 'facultatif'} />
        <Echelle libelle="Mon énergie" valeur={energie} onChange={setEnergie} bas="À plat" haut="En pleine forme" />
        <Echelle libelle="Mon sommeil" valeur={sommeil} onChange={setSommeil} bas="Très mauvais" haut="Excellent" />
        <Champ libelle="Difficultés, questions" valeur={difficultes} onChange={setDifficultes} placeholder="Facultatif" />
        <Pressable onPress={choisirPhoto} style={{ flexDirection: 'row', alignItems: 'center', gap: espace.m, padding: espace.m, borderRadius: arrondi.m, borderWidth: 1, borderStyle: 'dashed', borderColor: couleurs.bordure }}>
          {photo ? <Image source={{ uri: photo }} style={{ width: 56, height: 56, borderRadius: arrondi.s }} /> : <Camera size={24} color={couleurs.texteDoux} />}
          <View style={{ flex: 1 }}>
            <Texte>{photo ? 'Photo ajoutée' : "Photo d'évolution (facultatif)"}</Texte>
            <Texte doux petit>Visible par vos coachs uniquement</Texte>
          </View>
        </Pressable>
      </Carte>
      {message ? <Carte accent={message.ok ? couleurs.vert : couleurs.rouge}><Texte>{message.texte}</Texte></Carte> : null}
      <Bouton titre={envoi ? 'Envoi…' : 'Envoyer à mon coach'} onPress={envoyer} desactive={envoi} />
    </Ecran>
  );
}
