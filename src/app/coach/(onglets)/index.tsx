import { router } from 'expo-router';
import { useState } from 'react';
import { BarChart3, Building2, CalendarX, ChevronRight, ClipboardList, FileSpreadsheet, MessageCircle, ScanLine, Trophy, UserPlus, UserX } from 'lucide-react-native';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { Bouton, Carte, Ecran, Pastille, SousTitre, Texte } from '@/components/ui';
import { lireReglages, useChargement, verifier } from '@/lib/donnees';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { calculerAlertes, type Alerte } from '@/metier/alertes';
import { solde } from '@/metier/carnet';
import { aujourdhui, jourIso, lundiIso } from '@/metier/programme';
import { arrondi, couleurs, espace, polices } from '@/theme';

type Filtre = 'tous' | 'alertes' | 'a_traiter' | 'performance' | 'bien_etre';

/** Liste des adhérents avec alertes (les plus urgents en premier). */
const ETAPES = ['Écoute', 'Analyse', 'Adaptation', 'Évolution'];

export default function Adherents() {
  const { profil, deconnexion } = useSession();
  const [filtre, setFiltre] = useState<Filtre>('tous');

  const { donnees, erreur, chargement, recharger } = useChargement(async () => {
    const septJours = new Date(Date.now() - 7 * 86400000).toISOString();
    const lundiPrecedent = new Date(Date.parse(lundiIso()) - 7 * 86400000).toISOString().slice(0, 10);
    const [reglages, adherents, achats, seances, bilans, formes, programmes, entrainements, bilansHebdo, messages, series, parcours] = await Promise.all([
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
      // Parcours (méthode) : étape à jour et ce qui bloque, pour chaque adhérent actif.
      supabase.rpc('parcours_resume').then((r) => (r.data ?? []) as { adherent_id: string; etape: number; bloque: string | null }[]),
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
        parcours: parcours.find((x) => x.adherent_id === a.id) ?? null,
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
    ['a_traiter', 'À traiter'],
    ['alertes', 'Alertes'],
    ['performance', 'Performance'],
    ['bien_etre', 'Bien-être'],
  ];

  // Signaux d'un adhérent, du plus grave au moins grave (sans doublon « inactif »).
  const signaux = (a: any): [string, string][] => {
    const l: [string, string][] = a.alertes
      .slice().sort((x: Alerte, y: Alerte) => (x.gravite === 'rouge' ? 0 : 1) - (y.gravite === 'rouge' ? 0 : 1))
      .map((x: Alerte) => [x.libelle, couleurs[x.gravite]]);
    if (a.inactif && !l.some(([t]) => /inactif/i.test(t))) l.push(['Inactif 7 j', couleurs.rouge]);
    if (a.bilanEnRetard) l.push(['Bilan hebdo en retard', couleurs.orange]);
    if (a.assiduite) {
      const t = a.assiduite.faites / a.assiduite.prevues;
      if (t < 0.8) l.push([`Assiduité ${a.assiduite.faites}/${a.assiduite.prevues}`, t >= 0.5 ? couleurs.orange : couleurs.rouge]);
    }
    if (a.records) l.unshift([`${a.records} record${a.records > 1 ? 's' : ''}`, couleurs.vert]);
    return l;
  };

  const RACCOURCIS = [
    [UserPlus, 'Nouvel adhérent', '/coach/nouvel-adherent'],
    [BarChart3, 'Pilotage', '/coach/pilotage'],
    [ScanLine, 'Import InBody', '/coach/import-inbody'],
    [Building2, 'Projet Mérignac', '/coach/projet'],
    [FileSpreadsheet, 'Fichier clients', '/coach/fichier-clients'],
  ] as const;

  const aTraiter = donnees ? ([
    [MessageCircle, 'Messages non lus', donnees.reduce((n, a) => n + a.nonLus, 0), couleurs.primaire],
    [ClipboardList, 'Bilans hebdo en retard', donnees.filter((a) => a.bilanEnRetard).length, couleurs.orange],
    [UserX, 'Inactifs depuis 7 jours', donnees.filter((a) => a.inactif).length, couleurs.rouge],
    [CalendarX, 'Séances manquées', donnees.reduce((n, a) => n + a.manquees, 0), couleurs.orange],
    [Trophy, 'Nouveaux records', donnees.reduce((n, a) => n + a.records, 0), couleurs.vert],
  ] as const).filter((x) => x[2] > 0) : [];

  return (
    <Ecran
      titre={`Bonjour ${profil?.prenom ?? ''}`}
      sousTitre={donnees ? `${donnees.length} adhérents suivis` : undefined}
      chargement={chargement && !donnees}
      erreur={erreur}
      recharger={recharger}>
      {/* Raccourcis */}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: espace.xl }}>
        {RACCOURCIS.map(([Icone, libelle, chemin], i) => (
          <Pressable key={chemin} onPress={() => router.push(chemin)} style={({ pressed }) => [{ alignItems: 'center', width: '19%', gap: 8 }, pressed && { opacity: 0.7 }]}>
            <View style={{ width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center',
              backgroundColor: i === 0 ? couleurs.primaire : couleurs.carte, borderWidth: 1, borderColor: i === 0 ? couleurs.primaire : couleurs.bordure }}>
              <Icone size={24} color={i === 0 ? couleurs.surPrimaire : couleurs.primaire} />
            </View>
            <Text style={{ fontFamily: polices.moyen, fontSize: 12, color: couleurs.texte, textAlign: 'center' }}>{libelle}</Text>
          </Pressable>
        ))}
      </View>

      {donnees ? (
        <>
          {/* À traiter : seulement ce qui demande une action */}
          <SousTitre>À traiter</SousTitre>
          {aTraiter.length ? (
            <View style={{ backgroundColor: couleurs.carte, borderRadius: arrondi.l, borderWidth: 1, borderColor: couleurs.bordure, marginBottom: espace.xl, overflow: 'hidden' }}>
              {aTraiter.map(([Icone, libelle, n, c], i) => (
                <Pressable key={libelle} onPress={() => setFiltre('a_traiter')}
                  style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: espace.m, paddingVertical: 14, paddingHorizontal: espace.l,
                    borderTopWidth: i ? 1 : 0, borderTopColor: couleurs.bordure }, pressed && { backgroundColor: couleurs.carteHaute }]}>
                  <Icone size={20} color={c} />
                  <Texte style={{ flex: 1 }}>{libelle}</Texte>
                  <Text style={{ fontFamily: polices.chiffre, fontSize: 24, color: c }}>{n}</Text>
                </Pressable>
              ))}
            </View>
          ) : (
            <Carte accent={couleurs.vert}><Texte>Rien à traiter : tout roule.</Texte></Carte>
          )}

          {/* Adhérents */}
          <SousTitre>Adhérents</SousTitre>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: espace.s, paddingBottom: espace.m }}>
            {FILTRES.map(([f, libelle]) => (
              <Pressable key={f} onPress={() => setFiltre(f)}
                style={{ paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, backgroundColor: filtre === f ? couleurs.primaire : couleurs.carte,
                  borderWidth: 1, borderColor: filtre === f ? couleurs.primaire : couleurs.bordure }}>
                <Text style={{ fontFamily: polices.moyen, fontSize: 13, color: filtre === f ? couleurs.surPrimaire : couleurs.texte }}>{libelle}</Text>
              </Pressable>
            ))}
          </ScrollView>

          {liste.map((a) => {
            const sig = signaux(a);
            const grave = a.alertes.some((x: Alerte) => x.gravite === 'rouge') || a.inactif;
            const teinte = grave ? couleurs.rouge : sig.some(([, c]) => c !== couleurs.vert) ? couleurs.orange : couleurs.vert;
            return (
              <Pressable key={a.id} onPress={() => router.push({ pathname: '/coach/adherent/[id]', params: { id: a.id } })}
                style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: espace.m, backgroundColor: couleurs.carte, borderRadius: arrondi.m,
                  borderWidth: 1, borderColor: couleurs.bordure, padding: espace.m, marginBottom: espace.s }, pressed && { opacity: 0.8 }]}>
                <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: couleurs.carteHaute, borderWidth: 2, borderColor: teinte }}>
                  <Text style={{ fontFamily: polices.titre, fontSize: 18, color: couleurs.titre }}>{(a.profile.prenom?.[0] ?? '') + (a.profile.nom?.[0] ?? '')}</Text>
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <Texte gras numberOfLines={1}>{a.profile.prenom} {a.profile.nom}</Texte>
                  {sig.length ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Pastille texte={sig[0][0]} couleur={sig[0][1]} />
                      {sig.length > 1 ? <Texte doux petit>+{sig.length - 1}</Texte> : null}
                    </View>
                  ) : (
                    <Texte doux petit numberOfLines={1}>{a.etape?.nom ?? (a.public_cible === 'performance' ? 'Performance' : 'Bien-être')} · {a.solde} séance{a.solde > 1 ? 's' : ''}</Texte>
                  )}
                  {a.parcours ? (
                    <Texte petit numberOfLines={1} style={{ color: a.parcours.bloque ? couleurs.jaune : couleurs.vert }}>
                      {ETAPES[a.parcours.etape - 1]}{a.parcours.bloque ? ` · ${a.parcours.bloque}` : ' · à jour'}
                    </Texte>
                  ) : null}
                </View>
                {a.nonLus ? (
                  <Pressable onPress={() => router.push({ pathname: '/coach/messages/[id]', params: { id: a.id } })} hitSlop={8}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: couleurs.primaire, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 }}>
                    <MessageCircle size={13} color={couleurs.surPrimaire} />
                    <Text style={{ fontFamily: polices.gras, fontSize: 12, color: couleurs.surPrimaire }}>{a.nonLus}</Text>
                  </Pressable>
                ) : <ChevronRight size={18} color={couleurs.texteDoux} />}
              </Pressable>
            );
          })}
        </>
      ) : null}

      <Bouton titre="Guide : où sont les boutons" variante="contour" onPress={() => router.push('/guide')} style={{ marginTop: espace.xl }} />
      <Bouton titre="Visite guidée de l'appli" variante="contour" onPress={() => router.push('/visite')} style={{ marginTop: espace.s }} />
      <Bouton titre="Se déconnecter" variante="contour" onPress={deconnexion} style={{ marginTop: espace.s }} />
    </Ecran>
  );
}
