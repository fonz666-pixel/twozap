import { router } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { Carte, Ecran, SousTitre, Texte } from '@/components/ui';
import { DEMO } from '@/config';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { setVisite } from '@/lib/visite';
import { arrondi, couleurs, espace, polices } from '@/theme';

/**
 * Visite guidée de la démonstration : les usages de l'appli dans l'ordre de la présentation.
 * Un toucher ouvre l'étape avec le bon compte (coach Patrice ou adhérente Sophie) ;
 * la pastille « Visite » ramène ici depuis n'importe quel écran.
 */
const COACH = 'patrice.demo@example.com';
const ADHERENTE = 'sophie.demo@example.com';

type Etape = { titre: string; texte: string; compte: string; chemin: string | 'fiche-sophie' | 'messages-sophie'; conseil?: string };

const PARTIES: { titre: string; sous: string; etapes: Etape[] }[] = [
  { titre: 'Côté coach', sous: 'Connecté en coach Patrice', etapes: [
    { titre: 'Tableau « À traiter »', texte: 'Messages non lus, bilans en retard, inactifs, séances manquées, records : tout ce qui demande une action.', compte: COACH, chemin: '/coach' },
    { titre: 'Fiche d’une adhérente', texte: 'Programme de la semaine, records, données de la montre, mesures InBody, statut de membre, QR d’accès.', compte: COACH, chemin: 'fiche-sophie' },
    { titre: 'Créer un programme', texte: 'Sur la fiche : choisir une séance type par jour, en quelques touchers.', compte: COACH, chemin: 'fiche-sophie', conseil: 'Descendez jusqu’au bloc « Programme ».' },
    { titre: 'Messagerie', texte: 'Le fil de discussion avec l’adhérente, bilans hebdo inclus.', compte: COACH, chemin: 'messages-sophie' },
    { titre: 'Bibliothèque', texte: 'Séances types et exercices (consignes, vidéo), réutilisés dans tous les programmes.', compte: COACH, chemin: '/coach/bibliotheque' },
    { titre: 'Planning et pointage', texte: 'Créneaux (répétés chaque semaine), réservations, présent / absent, invités.', compte: COACH, chemin: '/coach/planning' },
    { titre: 'QR code de l’accueil', texte: 'À afficher sur la tablette (bouton « Mode borne ») : l’adhérent le scanne en arrivant, sa présence est pointée.', compte: COACH, chemin: '/coach/qr-accueil' },
    { titre: 'Publications', texte: 'Actualités, promotions et vidéos visibles par les adhérents.', compte: COACH, chemin: '/coach/publications' },
    { titre: 'Projet Mérignac', texte: 'La future salle : versions, plan des zones, surfaces. Réservé aux coachs.', compte: COACH, chemin: '/coach/projet' },
    { titre: 'Fichier clients', texte: 'Les clients 2025 à compléter, création des fiches. Réservé aux coachs.', compte: COACH, chemin: '/coach/fichier-clients' },
    { titre: 'Réglages', texte: 'Seuils, étapes de la méthode, activités et tarifs, sans toucher au code.', compte: COACH, chemin: '/coach/reglages' },
  ] },
  { titre: 'Côté adhérent', sous: 'Connectée en Sophie (adhérente fondatrice)', etapes: [
    { titre: 'Ma journée', texte: 'Séance du jour, habitudes à cocher, message du coach, montre, ma semaine.', compte: ADHERENTE, chemin: '/accueil' },
    { titre: 'Séance guidée', texte: 'Séries à cocher, minuteur de repos, ressenti, records battus annoncés.', compte: ADHERENTE, chemin: '/accueil', conseil: 'Touchez « Démarrer » (ou « Revoir ») sur la carte orange.' },
    { titre: 'Mon parcours', texte: 'Les étapes de la méthode Zapata et où en est l’adhérente.', compte: ADHERENTE, chemin: '/parcours' },
    { titre: 'Progression', texte: 'Courbes de la montre, records, composition corporelle.', compte: ADHERENTE, chemin: '/progression' },
    { titre: 'Réserver une séance', texte: 'Créneaux, réservation, annulation avec délai, carnet et avantages.', compte: ADHERENTE, chemin: '/seances' },
    { titre: 'Bilan de la semaine', texte: 'Poids, énergie, sommeil, photo : envoyé au coach en 2 minutes.', compte: ADHERENTE, chemin: '/bilan-hebdo' },
    { titre: 'Messages', texte: 'Écrire à son coach.', compte: ADHERENTE, chemin: '/messages' },
    { titre: 'Boutique', texte: 'Carnets et offres.', compte: ADHERENTE, chemin: '/boutique' },
  ] },
];

export default function Visite() {
  const { session, profil, chargement } = useSession();
  const [attente, setAttente] = useState<Etape | null>(null);
  const [conseil, setConseil] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => { setVisite(true); }, []);

  // Une fois le bon compte chargé, on ouvre l'écran de l'étape.
  useEffect(() => {
    if (!attente || chargement || !session || session.user.email !== attente.compte || profil?.id !== session.user.id) return;
    const e = attente;
    setAttente(null);
    (async () => {
      let chemin = e.chemin;
      if (chemin === 'fiche-sophie' || chemin === 'messages-sophie') {
        const { data } = await supabase.from('adherents').select('id, profile:profiles!adherents_profile_id_fkey(prenom)');
        const id = (data as any[] | null)?.find((a) => a.profile?.prenom === 'Sophie')?.id;
        if (!id) return setErreur('Fiche de démonstration introuvable.');
        chemin = (e.chemin === 'fiche-sophie' ? '/coach/adherent/' : '/coach/messages/') + id;
      }
      router.push(chemin as any);
    })();
  }, [attente, chargement, session, profil]);

  async function ouvrir(e: Etape) {
    setErreur(null);
    setConseil(e.conseil ?? null);
    if (session?.user.email !== e.compte) {
      const { error } = await supabase.auth.signInWithPassword({ email: e.compte, password: DEMO.motDePasse });
      if (error) return setErreur(error.message);
    }
    setAttente(e);
  }

  let n = 0;
  return (
    <Ecran titre="Visite guidée" sousTitre="Les usages de l’appli, étape par étape">
      <Carte accent={couleurs.primaire}>
        <Texte>Touchez une étape : l’écran s’ouvre avec le bon compte. La pastille <Texte gras>Visite</Texte> en bas à droite ramène ici.</Texte>
      </Carte>
      {conseil ? <Carte accent={couleurs.jaune}><Texte>{conseil}</Texte></Carte> : null}
      {erreur ? <Carte accent={couleurs.rouge}><Texte>{erreur}</Texte></Carte> : null}
      {PARTIES.map((p) => (
        <View key={p.titre}>
          <SousTitre>{p.titre}</SousTitre>
          <Texte doux petit style={{ marginTop: -espace.s, marginBottom: espace.s }}>{p.sous}</Texte>
          {p.etapes.map((e) => {
            n += 1;
            const enCours = attente === e;
            return (
              <Pressable key={e.titre} onPress={() => ouvrir(e)} disabled={!!attente}
                style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: espace.m, backgroundColor: couleurs.carte, borderRadius: arrondi.m,
                  borderWidth: 1, borderColor: couleurs.bordure, padding: espace.m, marginBottom: espace.s }, pressed && { opacity: 0.8 }]}>
                <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: couleurs.primaireClair, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ fontFamily: polices.chiffre, fontSize: 17, color: couleurs.primaire }}>{n}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Texte gras>{e.titre}</Texte>
                  <Texte doux petit>{e.texte}</Texte>
                </View>
                {enCours ? <ActivityIndicator color={couleurs.primaire} /> : <ChevronRight size={20} color={couleurs.texteDoux} />}
              </Pressable>
            );
          })}
        </View>
      ))}
      <Pressable onPress={() => { setVisite(false); router.replace('/'); }} style={{ alignItems: 'center', padding: espace.m }}>
        <Texte doux petit>Quitter la visite</Texte>
      </Pressable>
    </Ecran>
  );
}
