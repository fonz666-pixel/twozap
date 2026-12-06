import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { MediaVue } from '@/components/media';
import { Bouton, Texte } from '@/components/ui';
import { choisirMedia, envoyerMedia } from '@/lib/medias';
import { arrondi, couleurs, espace, polices } from '@/theme';

/** « 2026-12-24 » ⇄ « 24/12/2026 ». */
export const versFr = (iso?: string | null) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '');
export const versIso = (fr: string) => {
  const m = fr.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null;
};

/** Zone de texte sur plusieurs lignes. */
export function ZoneTexte({ libelle, valeur, onChange, placeholder }: { libelle: string; valeur: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <View style={{ marginBottom: espace.m }}>
      <Texte petit doux style={{ marginBottom: 4 }}>{libelle}</Texte>
      <TextInput value={valeur} onChangeText={onChange} multiline placeholder={placeholder} placeholderTextColor={couleurs.texteDoux}
        style={{ borderWidth: 1, borderColor: couleurs.bordure, borderRadius: arrondi.s, padding: espace.m, minHeight: 90, textAlignVertical: 'top',
          color: couleurs.texte, backgroundColor: couleurs.carteHaute, fontFamily: polices.texte }} />
    </View>
  );
}

/** Choix d'un visuel : envoi d'une photo ou d'une vidéo depuis l'appareil. */
export function ChoixVisuel({ url, onChange, genre = 'tous', dossier }: { url: string; onChange: (u: string) => void; genre?: 'image' | 'video' | 'tous'; dossier: string }) {
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  async function choisir() {
    setErreur(null);
    const m = await choisirMedia(genre);
    if (!m) return;
    setEnvoi(true);
    try { onChange(await envoyerMedia(m, dossier)); } catch (e: any) { setErreur(`Envoi impossible : ${e?.message ?? e}`); }
    setEnvoi(false);
  }
  return (
    <View style={{ marginBottom: espace.m }}>
      {url ? <MediaVue url={url} hauteur={180} /> : null}
      <View style={{ flexDirection: 'row', gap: espace.s, marginTop: espace.s }}>
        <Bouton titre={envoi ? 'Envoi en cours…' : url ? 'Changer' : genre === 'image' ? 'Ajouter une photo' : 'Ajouter une photo ou une vidéo'}
          variante="contour" onPress={choisir} desactive={envoi} style={{ flex: 1 }} />
        {url ? <Bouton titre="Retirer" variante="contour" onPress={() => onChange('')} /> : null}
      </View>
      {erreur ? <Texte petit style={{ color: couleurs.rouge, marginTop: 4 }}>{erreur}</Texte> : null}
    </View>
  );
}

/** Enregistrer / Annuler / Supprimer, avec le message d'erreur. */
export function ActionsEdition({ envoi, enregistrer, fermer, supprimer, message, titre = 'Enregistrer et publier' }: {
  envoi: boolean; enregistrer: () => void; fermer: () => void; supprimer?: () => void; message: string | null; titre?: string;
}) {
  const [confirme, setConfirme] = useState(false);
  return (
    <>
      {message ? <Texte style={{ color: couleurs.rouge, marginBottom: espace.s }}>{message}</Texte> : null}
      <View style={{ flexDirection: 'row', gap: espace.s }}>
        <Bouton titre={titre} onPress={enregistrer} desactive={envoi} style={{ flex: 1 }} />
        <Bouton titre="Annuler" variante="contour" onPress={fermer} />
      </View>
      {supprimer ? (
        <Pressable onPress={() => (confirme ? supprimer() : setConfirme(true))} style={{ alignSelf: 'center', marginTop: espace.l, padding: espace.s }}>
          <Texte petit style={{ color: couleurs.rouge }}>{confirme ? 'Confirmer la suppression' : 'Supprimer'}</Texte>
        </Pressable>
      ) : null}
    </>
  );
}
