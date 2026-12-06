import { router } from 'expo-router';
import { View } from 'react-native';

import { Bouton, Carte, Ecran, SousTitre, Texte } from '@/components/ui';
import { estStaff, useSession } from '@/lib/session';
import { couleurs, espace } from '@/theme';

/** Guide de l'appli : où se trouve chaque bouton, selon qu'on est coach ou adhérent. */
type Rubrique = { ou: string; quoi: string[] };

const COACH: Rubrique[] = [
  { ou: 'Onglet Adhérents (accueil coach)', quoi: [
    'Raccourcis en haut : Nouvel adhérent, Import InBody (PDF ou CSV), Projet Mérignac, Fichier clients.',
    '« À traiter » : messages non lus, bilans en retard, inactifs, séances manquées, records.',
    'La liste de tous les adhérents (filtres) : toucher un nom ouvre sa fiche.',
  ] },
  { ou: "Fiche d'un adhérent", quoi: [
    '« Modifier la fiche » : coordonnées, adresse, contact d\'urgence, coach référent, objectif, étape, fréquence, InBody, statut.',
    'Écrire à l\'adhérent, programme de la semaine, QR d\'accès, carnet de séances, questionnaire de santé.',
    '« + Nouveau bilan » (saisie à la main) ou « Importer un InBody » ; chaque bilan importé garde son PDF.',
  ] },
  { ou: 'Fichier clients (raccourci de l\'accueil)', quoi: [
    '« Modifier » sur chaque ligne : nom, initiales, montant, note. « + Ajouter un client ».',
    '« Créer la fiche » transforme le client en adhérent ; « Voir la fiche » ouvre ensuite sa fiche (modifiable).',
  ] },
  { ou: 'Onglet Bibliothèque', quoi: ['Séances types et exercices (consignes, vidéo), réutilisés dans les programmes.'] },
  { ou: 'Onglet Planning', quoi: [
    'Toucher une case vide pour créer une séance, toucher une séance pour la modifier, la déplacer ou pointer les présents.',
    '« Semaine type » : les séances habituelles, publiées sur plusieurs semaines. « QR de l\'accueil » : pointage à l\'arrivée.',
  ] },
  { ou: 'Onglet Publications', quoi: ['Actualités, offres et vidéos montrées aux adhérents.'] },
  { ou: 'Onglet Réglages', quoi: ['Notifications sur ce téléphone, « À apporter » par activité, seuils et paramètres du club.'] },
];

const ADHERENT: Rubrique[] = [
  { ou: 'Onglet Accueil', quoi: [
    'Ma journée (séance du jour, habitudes), ma semaine, prochaine réservation.',
    'Tout en haut de l\'Accueil : « Mon profil » et « Guide ».',
  ] },
  { ou: 'Mon profil', quoi: [
    'Modifier ses coordonnées : téléphone, adresse, date de naissance, personne à prévenir.',
    'Activer les notifications, se déconnecter. Le reste (objectif, coach, bilans) est tenu par le coach.',
  ] },
  { ou: 'Onglet Parcours', quoi: ['Les 4 étapes de la méthode et où on en est.'] },
  { ou: 'Onglet Progression', quoi: ['Bilans InBody, courbes, records, données de la montre.'] },
  { ou: 'Onglet Séances', quoi: ['Réserver, annuler, liste d\'attente, inviter un proche ; « À apporter » sous chaque réservation.'] },
  { ou: 'Onglet Boutique', quoi: ['Carnets de séances et offres du moment.'] },
  { ou: 'Autres écrans', quoi: ['Messages au coach, bilan de la semaine (2 minutes), questionnaire de santé.'] },
];

function Bloc({ titre, liste, couleur }: { titre: string; liste: Rubrique[]; couleur: string }) {
  return (
    <>
      <SousTitre>{titre}</SousTitre>
      {liste.map((r) => (
        <Carte key={r.ou} accent={couleur}>
          <Texte gras style={{ marginBottom: 4 }}>{r.ou}</Texte>
          {r.quoi.map((q) => (
            <View key={q} style={{ flexDirection: 'row', gap: 6, marginTop: 2 }}>
              <Texte doux>•</Texte><Texte doux style={{ flex: 1 }}>{q}</Texte>
            </View>
          ))}
        </Carte>
      ))}
    </>
  );
}

export default function Guide() {
  const { profil } = useSession();
  const coach = estStaff(profil?.role);
  return (
    <Ecran titre="Guide de l'appli" sousTitre={coach ? 'Vous êtes connecté en coach' : 'Vous êtes connecté en adhérent'}>
      <Bouton titre="← Retour" variante="contour" onPress={() => router.canGoBack() ? router.back() : router.replace('/')} style={{ marginBottom: espace.l }} />
      <Carte>
        <Texte>
          Deux espaces, selon le compte : l'espace <Texte gras>coach</Texte> (Patrice, Christophe) gère les adhérents, le planning et le club ;
          l'espace <Texte gras>adhérent</Texte> sert à suivre sa progression et à réserver. Un coach qui veut voir l'appli « comme un adhérent » se connecte avec un compte adhérent.
        </Texte>
      </Carte>
      {coach ? (
        <>
          <Bloc titre="Espace coach" liste={COACH} couleur={couleurs.primaire} />
          <Bloc titre="Ce que voient les adhérents" liste={ADHERENT} couleur={couleurs.jaune} />
        </>
      ) : (
        <Bloc titre="Votre espace" liste={ADHERENT} couleur={couleurs.primaire} />
      )}
    </Ecran>
  );
}
