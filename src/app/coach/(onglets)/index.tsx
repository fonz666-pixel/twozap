import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Bouton, Carte, Ecran, Pastille, Texte } from '@/components/ui';
import { lireReglages, useChargement, verifier } from '@/lib/donnees';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { calculerAlertes, type Alerte } from '@/metier/alertes';
import { solde } from '@/metier/carnet';
import { couleurs, espace } from '@/theme';

type Filtre = 'tous' | 'alertes' | 'performance' | 'bien_etre';

/** Liste des adhérents avec alertes (les plus urgents en premier). */
export default function Adherents() {
  const { profil, deconnexion } = useSession();
  const [filtre, setFiltre] = useState<Filtre>('tous');

  const { donnees, erreur, chargement, recharger } = useChargement(async () => {
    const [reglages, adherents, achats, seances, bilans, formes] = await Promise.all([
      lireReglages(),
      supabase
        .from('adherents')
        .select('id, public_cible, objectif_principal, frequence_cible, periodicite_bilan_j, statut, coach_id, profile:profiles!adherents_profile_id_fkey(prenom, nom), etape:methode_etapes(nom)')
        .then(verifier),
      supabase.from('package_purchases').select('adherent_id, seances_restantes, achete_le').then(verifier),
      // Dernière séance, dernier bilan, dernier questionnaire : lus en ordre décroissant, on garde le premier par adhérent.
      supabase.from('sessions').select('adherent_id, date').order('date', { ascending: false }).then(verifier),
      supabase.from('assessments').select('adherent_id, date').order('date', { ascending: false }).then(verifier),
      supabase.from('readiness_checks').select('adherent_id, date, score').order('date', { ascending: false }).then(verifier),
    ]);
    const premier = <T extends { adherent_id: string }>(l: T[], id: string) => l.find((x) => x.adherent_id === id) ?? null;

    return (adherents as any[]).map((a) => {
      const s = solde((achats as any[]).filter((x) => x.adherent_id === a.id));
      const forme = premier(formes as any[], a.id);
      const alertes = calculerAlertes(
        {
          solde: s,
          frequenceCible: Number(a.frequence_cible),
          periodiciteBilanJ: a.periodicite_bilan_j,
          dernierBilan: premier(bilans as any[], a.id)?.date ?? null,
          derniereSeance: premier(seances as any[], a.id)?.date ?? null,
          dernierScoreForme: forme ? { score: forme.score, date: forme.date } : null,
        },
        reglages,
      );
      return { ...a, solde: s, alertes };
    });
  }, []);

  const poids = (al: Alerte[]) => al.reduce((n, x) => n + (x.gravite === 'rouge' ? 10 : 1), 0);
  const liste = (donnees ?? [])
    .filter((a) =>
      filtre === 'tous' ? true : filtre === 'alertes' ? a.alertes.length > 0 : a.public_cible === filtre,
    )
    .sort((x, y) => poids(y.alertes) - poids(x.alertes) || x.profile.prenom.localeCompare(y.profile.prenom));

  const FILTRES: [Filtre, string][] = [
    ['tous', 'Tous'],
    ['alertes', 'Alertes'],
    ['performance', 'Performance'],
    ['bien_etre', 'Bien-être'],
  ];

  return (
    <Ecran
      titre={`Bonjour ${profil?.prenom ?? ''}`}
      sousTitre={donnees ? `${donnees.length} adhérents · ${donnees.filter((a) => a.alertes.length).length} avec une alerte` : undefined}
      chargement={chargement && !donnees}
      erreur={erreur}
      recharger={recharger}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espace.s, marginBottom: espace.l }}>
        <Bouton titre="+ Nouvel adhérent" onPress={() => router.push('/coach/nouvel-adherent')} style={{ flexGrow: 1 }} />
        <Bouton titre="Importer InBody" variante="contour" onPress={() => router.push('/coach/import-inbody')} style={{ flexGrow: 1 }} />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espace.s, marginBottom: espace.l }}>
        {FILTRES.map(([f, libelle]) => (
          <Pressable
            key={f}
            onPress={() => setFiltre(f)}
            style={{
              paddingHorizontal: espace.m,
              paddingVertical: 6,
              borderRadius: 999,
              backgroundColor: filtre === f ? couleurs.primaire : couleurs.carte,
              borderWidth: 1,
              borderColor: couleurs.bordure,
            }}>
            <Texte petit gras style={{ color: filtre === f ? couleurs.fond : couleurs.texte }}>{libelle}</Texte>
          </Pressable>
        ))}
      </View>

      {liste.map((a) => (
        <Carte
          key={a.id}
          accent={a.alertes.some((x: Alerte) => x.gravite === 'rouge') ? couleurs.rouge : a.alertes.length ? couleurs.orange : couleurs.vert}
          onPress={() => router.push({ pathname: '/coach/adherent/[id]', params: { id: a.id } })}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Texte gras style={{ fontSize: 17 }}>
              {a.profile.prenom} {a.profile.nom}
            </Texte>
            <Texte doux petit>{a.public_cible === 'performance' ? 'Performance' : 'Bien-être'}</Texte>
          </View>
          <Texte doux petit>
            {a.objectif_principal} · {a.etape?.nom ?? '—'} · {a.solde} séance{a.solde > 1 ? 's' : ''}
          </Texte>
          {a.alertes.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: espace.s }}>
              {a.alertes.map((x: Alerte) => (
                <Pastille key={x.code} texte={x.libelle} couleur={couleurs[x.gravite]} />
              ))}
            </View>
          ) : null}
        </Carte>
      ))}

      <Bouton titre="Se déconnecter" variante="contour" onPress={deconnexion} style={{ marginTop: espace.xl }} />
    </Ecran>
  );
}
