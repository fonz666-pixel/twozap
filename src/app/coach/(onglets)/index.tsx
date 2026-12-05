import { router } from 'expo-router';
import { useState } from 'react';
import { MessageCircle } from 'lucide-react-native';
import { Pressable, Text, View } from 'react-native';

import { Bouton, Carte, Ecran, Pastille, Texte } from '@/components/ui';
import { lireReglages, useChargement, verifier } from '@/lib/donnees';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { calculerAlertes, type Alerte } from '@/metier/alertes';
import { solde } from '@/metier/carnet';
import { aujourdhui, jourIso, lundiIso } from '@/metier/programme';
import { arrondi, couleurs, espace, polices } from '@/theme';

type Filtre = 'tous' | 'alertes' | 'a_traiter' | 'performance' | 'bien_etre';

/** Liste des adhérents avec alertes (les plus urgents en premier). */
export default function Adherents() {
  const { profil, deconnexion } = useSession();
  const [filtre, setFiltre] = useState<Filtre>('tous');

  const { donnees, erreur, chargement, recharger } = useChargement(async () => {
    const septJours = new Date(Date.now() - 7 * 86400000).toISOString();
    const lundiPrecedent = new Date(Date.parse(lundiIso()) - 7 * 86400000).toISOString().slice(0, 10);
    const [reglages, adherents, achats, seances, bilans, formes, programmes, entrainements, bilansHebdo, messages, series] = await Promise.all([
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
      // Cahier des charges : programmes, séances faites, bilans hebdo, messages non lus, records de la semaine.
      supabase.from('programs').select('id, adherent_id, debut, programme_seances(id, semaine, jour)').eq('actif', true).order('debut', { ascending: false }).then(verifier),
      supabase.from('entrainements').select('adherent_id, programme_seance_id, debut').eq('statut', 'termine').then(verifier),
      supabase.from('bilans_hebdo').select('adherent_id, vu_le').gte('semaine', lundiPrecedent).then(verifier),
      supabase.from('messages').select('adherent_id, auteur:profiles(role)').eq('lu', false).then(verifier),
      supabase.from('series_realisees').select('adherent_id, exercice_id, charge_kg, entrainement:entrainements!inner(debut, statut)').eq('entrainement.statut', 'termine').not('charge_kg', 'is', null).then(verifier),
    ]);
    // Records battus ces 7 derniers jours (charge supérieure à toutes les précédentes sur l'exercice).
    const meilleur = new Map<string, number>(); const records = new Map<string, number>();
    const chrono = (series as any[]).sort((a, b) => a.entrainement.debut.localeCompare(b.entrainement.debut));
    for (const x of chrono) {
      const k = `${x.adherent_id}|${x.exercice_id}`, c = Number(x.charge_kg), avant = meilleur.get(k);
      if (avant !== undefined && c > avant && new Date(x.entrainement.debut).toISOString() >= septJours) records.set(x.adherent_id, (records.get(x.adherent_id) ?? 0) + 1);
      if (avant === undefined || c > avant) meilleur.set(k, c);
    }
    const auj = aujourdhui();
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
      // Assiduité : séances du programme dont la date est passée (ou aujourd'hui) et faites.
      const prog = (programmes as any[]).find((p) => p.adherent_id === a.id && p.programme_seances.length);
      const prevues = prog ? (prog.programme_seances as any[]).filter((ps) => {
        const date = new Date(Date.parse(prog.debut) + ((ps.semaine - 1) * 7 + ps.jour - 1) * 86400000).toISOString().slice(0, 10);
        return date < auj;
      }) : [];
      const faitesIds = new Set((entrainements as any[]).filter((e) => e.adherent_id === a.id).map((e) => e.programme_seance_id));
      const faites = prevues.filter((ps) => faitesIds.has(ps.id)).length;
      const dernierEffort = [premier(seances as any[], a.id)?.date, ...(entrainements as any[]).filter((e) => e.adherent_id === a.id).map((e) => e.debut)]
        .filter(Boolean).sort().pop() ?? null;
      return {
        ...a, solde: s, alertes,
        assiduite: prevues.length ? { faites, prevues: prevues.length } : null,
        manquees: prevues.length - faites,
        inactif: !dernierEffort || dernierEffort < septJours,
        bilanEnRetard: jourIso() >= 1 && !(bilansHebdo as any[]).some((b) => b.adherent_id === a.id),
        nonLus: (messages as any[]).filter((m) => m.adherent_id === a.id && m.auteur?.role === 'adherent').length,
        records: records.get(a.id) ?? 0,
      };
    });
  }, []);

  const poids = (al: Alerte[]) => al.reduce((n, x) => n + (x.gravite === 'rouge' ? 10 : 1), 0);
  const liste = (donnees ?? [])
    .filter((a) =>
      filtre === 'tous' ? true : filtre === 'alertes' ? a.alertes.length > 0
        : filtre === 'a_traiter' ? a.inactif || a.bilanEnRetard || a.manquees > 0 || a.nonLus > 0 : a.public_cible === filtre,
    )
    .sort((x, y) => poids(y.alertes) - poids(x.alertes) || x.profile.prenom.localeCompare(y.profile.prenom));

  const FILTRES: [Filtre, string][] = [
    ['tous', 'Tous'],
    ['alertes', 'Alertes'],
    ['a_traiter', 'À traiter'],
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
        <Bouton titre="Projet Mérignac" variante="contour" onPress={() => router.push('/coach/projet')} style={{ flexGrow: 1 }} />
        <Bouton titre="Fichier clients" variante="contour" onPress={() => router.push('/coach/fichier-clients')} style={{ flexGrow: 1 }} />
      </View>
      {donnees ? (
        <>
          {/* Tableau « à traiter » : ce qui demande une action du coach, en un coup d'œil */}
          <Text style={{ fontFamily: polices.moyen, color: couleurs.texteDoux, fontSize: 12, letterSpacing: 1.5, textTransform: 'uppercase', marginBottom: espace.s }}>À traiter</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espace.s, marginBottom: espace.l }}>
            {([
              ['Messages non lus', donnees.reduce((n, a) => n + a.nonLus, 0), couleurs.primaire],
              ['Bilans hebdo en retard', donnees.filter((a) => a.bilanEnRetard).length, couleurs.orange],
              ['Inactifs depuis 7 j', donnees.filter((a) => a.inactif).length, couleurs.rouge],
              ['Séances manquées', donnees.reduce((n, a) => n + a.manquees, 0), couleurs.orange],
              ['Nouveaux records', donnees.reduce((n, a) => n + a.records, 0), couleurs.vert],
            ] as const).map(([l, n, c]) => (
              <View key={l} style={{ flexGrow: 1, flexBasis: '30%', backgroundColor: couleurs.carte, borderRadius: arrondi.m, borderWidth: 1, borderColor: couleurs.bordure, padding: espace.m }}>
                <Text style={{ fontFamily: polices.chiffre, fontSize: 34, color: n ? c : couleurs.texteDoux }}>{n}</Text>
                <Texte doux petit>{l}</Texte>
              </View>
            ))}
          </View>
        </>
      ) : null}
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
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: espace.s, marginTop: espace.s, flexWrap: 'wrap' }}>
            {a.assiduite ? (() => {
              const t = a.assiduite.faites / a.assiduite.prevues;
              const c = t >= 0.8 ? couleurs.vert : t >= 0.5 ? couleurs.orange : couleurs.rouge;
              return <Pastille texte={`Assiduité ${a.assiduite.faites}/${a.assiduite.prevues}`} couleur={c} />;
            })() : null}
            {a.inactif ? <Pastille texte="Inactif 7 j" couleur={couleurs.rouge} /> : null}
            {a.bilanEnRetard ? <Pastille texte="Bilan hebdo en retard" couleur={couleurs.orange} /> : null}
            {a.records ? <Pastille texte={`${a.records} record${a.records > 1 ? 's' : ''}`} couleur={couleurs.vert} /> : null}
            {a.nonLus ? (
              <Pressable onPress={() => router.push({ pathname: '/coach/messages/[id]', params: { id: a.id } })}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: couleurs.primaire, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }}>
                <MessageCircle size={13} color={couleurs.surPrimaire} />
                <Text style={{ fontFamily: polices.gras, fontSize: 12, color: couleurs.surPrimaire }}>{a.nonLus}</Text>
              </Pressable>
            ) : null}
          </View>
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
