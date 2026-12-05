import { View } from 'react-native';

import { Carte, Ecran, Pastille, SousTitre, Texte } from '@/components/ui';
import { useChargement, verifier } from '@/lib/donnees';
import { euros } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { couleurs, espace } from '@/theme';

/** Boutique (lot 1 : catalogue en lecture). Panier et paiement Stripe test : lot 6. */
export default function Boutique() {
  const { donnees: d, erreur, chargement, recharger } = useChargement(async () => {
    const [offres, produits] = await Promise.all([
      supabase.from('packages').select('*').eq('actif', true).order('ordre').then(verifier),
      supabase.from('products').select('*').eq('actif', true).order('nom').then(verifier),
    ]);
    return { offres: offres as any[], produits: produits as any[] };
  }, []);

  const groupe = (type: string) => d?.offres.filter((o) => o.type === type) ?? [];

  return (
    <Ecran titre="Boutique" chargement={chargement && !d} erreur={erreur} recharger={recharger}>
      {d ? (
        <>
          <SousTitre>Carnets de séances</SousTitre>
          {groupe('carnet').map((o) => (
            <Carte key={o.id}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <View style={{ flex: 1 }}>
                  <Texte gras>{o.nom}</Texte>
                  <Texte doux petit>
                    {euros(Math.round(o.prix_cents / o.nb_seances))} la séance{o.avantages ? ` · ${o.avantages}` : ''}
                  </Texte>
                  {o.reserve_nouveaux ? <View style={{ marginTop: 4 }}><Pastille texte="Nouveaux adhérents" couleur={couleurs.primaireFonce} /></View> : null}
                </View>
                <Texte gras style={{ fontSize: 18 }}>{euros(o.prix_cents)}</Texte>
              </View>
            </Carte>
          ))}

          <SousTitre>Tests et cartes cadeaux</SousTitre>
          {[...groupe('test'), ...groupe('carte_cadeau')].map((o) => (
            <Carte key={o.id}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <View style={{ flex: 1 }}>
                  <Texte gras>{o.nom}</Texte>
                  {o.avantages ? <Texte doux petit>{o.avantages}</Texte> : null}
                </View>
                <Texte gras style={{ fontSize: 18 }}>{euros(o.prix_cents)}</Texte>
              </View>
            </Carte>
          ))}

          <SousTitre>Produits</SousTitre>
          {d.produits.map((p) => (
            <Carte key={p.id}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <View style={{ flex: 1 }}>
                  <Texte gras>{p.nom}</Texte>
                  {p.description ? <Texte doux petit>{p.description}</Texte> : null}
                </View>
                <Texte gras style={{ fontSize: 18 }}>{euros(p.prix_cents)}</Texte>
              </View>
            </Carte>
          ))}
          <Texte doux petit style={{ marginTop: espace.m }}>Achat et paiement (Stripe en mode test) : lot 6.</Texte>
        </>
      ) : null}
    </Ecran>
  );
}
