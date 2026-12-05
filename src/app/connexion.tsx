import { Redirect } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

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
        <Text style={styles.logo}>TWOZAP</Text>
        <Texte doux>Coaching sportif personnalisé · Bordeaux</Texte>
      </View>

      <Carte>
        <Texte gras style={{ marginBottom: espace.s }}>Se connecter</Texte>
        <TextInput
          style={styles.champ}
          placeholder="E-mail"
          autoCapitalize="none"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
        />
        <TextInput
          style={styles.champ}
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
        <Carte style={{ backgroundColor: couleurs.primaireClair }}>
          <Texte gras>Démonstration</Texte>
          <Texte doux petit style={{ marginBottom: espace.m }}>
            Données entièrement fictives. Choisissez un compte :
          </Texte>
          {DEMO.comptes.map((c) => (
            <Bouton
              key={c.email}
              titre={c.libelle}
              variante="contour"
              style={{ marginBottom: espace.s, backgroundColor: couleurs.carte }}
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
  entete: { alignItems: 'center', marginVertical: espace.xxl },
  logo: { fontSize: 44, fontWeight: '900', color: couleurs.primaire, letterSpacing: 4 },
  champ: {
    borderWidth: 1,
    borderColor: couleurs.bordure,
    borderRadius: arrondi.s,
    padding: espace.m,
    fontSize: texte.normal,
    marginBottom: espace.s,
    backgroundColor: couleurs.fond,
  },
});
