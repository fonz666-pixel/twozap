import { router } from 'expo-router';
import { View } from 'react-native';

import { Bouton, Carte, Chiffre, Ecran, Pastille, SousTitre, Texte } from '@/components/ui';
import { useChargement } from '@/lib/donnees';
import { dateLongue, heure, joursEntre } from '@/lib/format';
import { chargerResumeAdherent } from '@/lib/requetes';
import { useSession } from '@/lib/session';
import { dateFinCarnet } from '@/metier/carnet';
import { promoVisible, type Promo } from '@/metier/promos';
import { couleurs, espace } from '@/theme';

export default function Accueil() {
  const { adherentId, profil, deconnexion } = useSession();
  const { donnees: d, erreur, chargement, recharger } = useChargement(
    () => chargerResumeAdherent(adherentId!),
    [adherentId],
  );

  if (!adherentId) {
    return (
      <Ecran titre="Bienvenue">
        <Texte>Votre fiche adhérent n'est pas encore créée. Votre coach s'en occupe.</Texte>
        <Bouton titre="Se déconnecter" variante="contour" onPress={deconnexion} style={{ marginTop: espace.l }} />
      </Ecran>
    );
  }

  const aujourdHui = new Date();
  const promos = d
    ? (d.promos as Promo[]).filter((p) =>
        promoVisible(p, {
          public: d.adherent.public_cible,
          carnetBientotVide: d.carnetBientotVide,
          nouveau: joursEntre(new Date(d.adherent.date_entree), aujourdHui) < 30,
          inactif: d.derniereSeance
            ? joursEntre(new Date(d.derniereSeance), aujourdHui) > Number(d.reglages.alerte_inactif_jours ?? 14)
            : true,
        }),
      )
    : [];
  const video = d?.contenus.find((c) => c.type === 'video' && c.mis_en_avant) ?? d?.contenus.find((c) => c.type === 'video');
  const fin = d ? dateFinCarnet(d.solde, Number(d.adherent.frequence_cible)) : null;

  return (
    <Ecran
      titre={`Bonjour ${profil?.prenom ?? ''}`}
      sousTitre="Votre espace Twozap"
      chargement={chargement && !d}
      erreur={erreur}
      recharger={recharger}>
      {d ? (
        <>
          {promos.map((p) => (
            <Carte key={p.id} style={{ backgroundColor: couleurs.primaire, borderColor: couleurs.primaireFonce }}>
              <Texte gras style={{ fontSize: 17 }}>{p.titre}</Texte>
              {p.texte ? <Texte style={{ marginTop: 4 }}>{p.texte}</Texte> : null}
              {p.code ? <Texte gras petit style={{ marginTop: espace.s }}>Code : {p.code}</Texte> : null}
            </Carte>
          ))}

          <Carte accent={d.carnetBientotVide ? couleurs.rouge : couleurs.primaire} onPress={() => router.push('/seances')}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
              <Chiffre
                valeur={d.solde}
                legende={d.solde > 1 ? 'séances restantes' : 'séance restante'}
                couleur={d.carnetBientotVide ? couleurs.rouge : undefined}
              />
              {d.carnetBientotVide ? <Pastille texte="Bientôt vide" couleur={couleurs.rouge} /> : null}
            </View>
            {fin ? (
              <Texte doux petit style={{ marginTop: espace.s }}>
                Au rythme de {String(d.adherent.frequence_cible).replace('.', ',')} séance(s) par semaine : jusqu'au {dateLongue(fin)}.
              </Texte>
            ) : null}
            {d.carnetBientotVide ? (
              <Bouton titre="Renouveler mon carnet" onPress={() => router.push('/boutique')} style={{ marginTop: espace.m }} />
            ) : null}
          </Carte>

          <SousTitre>Prochaine séance</SousTitre>
          {d.prochaineReservation ? (
            <Carte>
              <Texte gras>{d.prochaineReservation.slot.activity?.nom ?? 'Séance'}</Texte>
              <Texte doux>
                {dateLongue(d.prochaineReservation.slot.debut)} à {heure(d.prochaineReservation.slot.debut)}
              </Texte>
            </Carte>
          ) : (
            <Carte onPress={() => router.push('/seances')}>
              <Texte doux>Aucune séance réservée. Touchez ici pour réserver.</Texte>
            </Carte>
          )}

          {video ? (
            <>
              <SousTitre>La vidéo du moment</SousTitre>
              <Carte>
                <View style={{ height: 150, borderRadius: 8, backgroundColor: couleurs.marron, justifyContent: 'center', alignItems: 'center', marginBottom: espace.m }}>
                  <Texte style={{ color: couleurs.primaire, fontSize: 40 }}>▶</Texte>
                </View>
                <Texte gras>{video.titre}</Texte>
                {video.resume ? <Texte doux>{video.resume}</Texte> : null}
                <Texte doux petit style={{ marginTop: espace.s }}>Lecteur vidéo au lot 5.</Texte>
              </Carte>
            </>
          ) : null}

          <Bouton titre="Se déconnecter" variante="contour" onPress={deconnexion} style={{ marginTop: espace.xl }} />
        </>
      ) : null}
    </Ecran>
  );
}
