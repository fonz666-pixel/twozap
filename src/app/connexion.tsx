import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Fresque, Logo } from '@/components/fresque';
import { Bouton, Carte, Ecran, Texte } from '@/components/ui';
import { DEMO } from '@/config';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { arrondi, couleurs, espace, texte } from '@/theme';

export default function Connexion() {
  const { session, profil } = useSession();
  const [email, setEmail] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  if (session && profil) return <Redirect href="/" />;

  async function seConnecter(e = email, m = motDePasse) {
    setEnvoi(true);
    setErreur(null);
    const { error } = await supabase.auth.signInWithPassword({ email: e.trim(), password: m });
    if (error) setErreur(error.message === 'Invalid login credentials' ? 'E-mail ou mot de passe incorrect.' : error.message);
    setEnvoi(false);
  }

  return (
    <Ecran>
      <View style={styles.entete}>
        <Fresque hauteur={210} />
        <View style={styles.bulle}>
          <Logo taille={50} sousTitre="Coaching sportif" />
        </View>
      </View>
      <Texte doux style={{ textAlign: 'center', marginBottom: espace.l }}>Coaching personnalisé · Bordeaux</Texte>

      <Carte>
        <Texte gras style={{ marginBottom: espace.s }}>Se connecter</Texte>
        <TextInput
          style={styles.champ}
          placeholderTextColor={couleurs.texteDoux}
          placeholder="E-mail"
          autoCapitalize="none"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
        />
        <TextInput
          style={styles.champ}
          placeholderTextColor={couleurs.texteDoux}
          placeholder="Mot de passe"
          secureTextEntry
          value={motDePasse}
          onChangeText={setMotDePasse}
          onSubmitEditing={() => seConnecter()}
        />
        {erreur ? <Texte style={{ color: couleurs.rouge, marginBottom: espace.s }}>{erreur}</Texte> : null}
        <Bouton titre={envoi ? 'Connexion…' : 'Se connecter'} onPress={() => seConnecter()} desactive={envoi} />
      </Carte>

      {DEMO.actif ? (
        <Carte accent={couleurs.primaire}>
          <Texte gras>Démonstration</Texte>
          <Bouton titre="Visite guidée de l'appli" onPress={() => router.push('/visite')} style={{ marginTop: espace.s, marginBottom: espace.m }} />
          <Texte doux petit style={{ marginBottom: espace.m }}>
            Accès coach pour la démonstration :
          </Texte>
          {DEMO.comptes.map((c) => (
            <Bouton
              key={c.email}
              titre={c.libelle}
              variante="contour"
              style={{ marginBottom: espace.s }}
              onPress={() => seConnecter(c.email, DEMO.motDePasse)}
              desactive={envoi}
            />
          ))}
        </Carte>
      ) : null}
    </Ecran>
  );
}

const styles = StyleSheet.create({
  // Fresque en bandeau (bords arrondis), logo posé dessus dans une « bulle » crème.
  entete: { borderRadius: arrondi.l, overflow: 'hidden', marginBottom: espace.m, justifyContent: 'center', alignItems: 'center' },
  bulle: {
    position: 'absolute',
    backgroundColor: couleurs.carte + 'EE',
    borderRadius: arrondi.l,
    paddingHorizontal: espace.xl,
    paddingTop: espace.m,
    paddingBottom: espace.m,
  },
  champ: {
    borderWidth: 1,
    borderColor: couleurs.bordure,
    borderRadius: arrondi.s,
    padding: espace.m,
    fontSize: texte.normal,
    marginBottom: espace.s,
    backgroundColor: couleurs.carteHaute,
    color: couleurs.texte,
  },
});
