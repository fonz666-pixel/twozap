import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';

import { Bouton, Carte, Choix, Ecran, Ligne, SousTitre, Texte, Vide } from '@/components/ui';
import { useChargement, verifier } from '@/lib/donnees';
import { euros } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { arrondi, couleurs, espace, polices } from '@/theme';

const JOURS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Période choisie → [début, fin] (dates incluses). */
function bornes(p: string): [string, string] {
  const fin = new Date();
  const debut = new Date();
  if (p === 'semaine') debut.setDate(debut.getDate() - ((debut.getDay() + 6) % 7));
  else if (p === 'mois') debut.setDate(1);
  else debut.setDate(debut.getDate() - 29);
  return [iso(debut), iso(fin)];
}

/** Tableau de bord des coachs : fréquentation, ventes, carnets à relancer, inactifs. */
export default function Pilotage() {
  const [periode, setPeriode] = useState('30j');
  const { donnees: d, erreur, chargement, recharger } = useChargement(async () => {
    const [p_debut, p_fin] = bornes(periode);
    return (await supabase.rpc('pilotage', { p_debut, p_fin }).then(verifier)) as any;
  }, [periode]);

  const max = Math.max(1, ...((d?.par_heure ?? []) as any[]).map((x) => x.n));
  const heures = [...new Set(((d?.par_heure ?? []) as any[]).map((x) => Number(x.heure)))].sort((a, b) => a - b);
  const cellule = (j: number, h: number) => ((d?.par_heure ?? []) as any[]).find((x) => Number(x.jour) === j && Number(x.heure) === h)?.n ?? 0;

  return (
    <Ecran titre="Pilotage" sousTitre="La salle en chiffres" chargement={chargement && !d} erreur={erreur} recharger={recharger}>
      <Bouton titre="← Retour" variante="contour" onPress={() => (router.canGoBack() ? router.back() : router.navigate('/coach'))} style={{ marginBottom: espace.m }} />
      <Choix libelle="" options={[['semaine', 'Cette semaine'], ['mois', 'Ce mois'], ['30j', '30 derniers jours']]} valeur={periode} onChange={setPeriode} />
      {d ? (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espace.s, marginTop: espace.m }}>
            <Tuile valeur={d.seances} libelle="séances faites" couleur={couleurs.primaire} />
            <Tuile valeur={d.adherents_venus} libelle="adhérents venus" couleur={couleurs.jaune} />
            <Tuile valeur={euros(d.ventes_cents)} libelle="de ventes" couleur={couleurs.vert} />
            <Tuile valeur={d.nouveaux} libelle="nouveaux adhérents" couleur={couleurs.bleu} />
            <Tuile valeur={d.absences} libelle="absences" couleur={couleurs.rouge} />
            <Tuile valeur={d.annulations_tardives} libelle="annulations tardives" couleur={couleurs.orange} />
          </View>
          <Texte doux petit style={{ marginTop: espace.s }}>
            {d.a_venir} réservation{d.a_venir > 1 ? 's' : ''} à venir · {d.adherents_actifs} adhérents actifs · {d.annulations} annulation{d.annulations > 1 ? 's' : ''} dans les délais
          </Texte>

          {d.demandes ? (
            <Carte accent={couleurs.jaune} onPress={() => router.push('/coach/evenements')} style={{ marginTop: espace.m }}>
              <Texte gras>{d.demandes} demande{d.demandes > 1 ? 's' : ''} de stage ou d'entreprise à traiter →</Texte>
            </Carte>
          ) : null}

          <SousTitre>Heures de pointe</SousTitre>
          {heures.length ? (
            <Carte>
              <View style={{ flexDirection: 'row', marginBottom: 4 }}>
                <View style={{ width: 40 }} />
                {JOURS.map((j) => <Texte key={j} doux petit style={{ flex: 1, textAlign: 'center' }}>{j}</Texte>)}
              </View>
              {heures.map((h) => (
                <View key={h} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 3 }}>
                  <Texte doux petit style={{ width: 40 }}>{h} h</Texte>
                  {JOURS.map((_, j) => {
                    const n = cellule(j + 1, h);
                    return (
                      <View key={j} style={{ flex: 1, height: 22, marginHorizontal: 1.5, borderRadius: 4, alignItems: 'center', justifyContent: 'center',
                        backgroundColor: n ? couleurs.primaire : couleurs.piste, opacity: n ? 0.25 + 0.75 * (n / max) : 1 }}>
                        {n ? <Texte petit style={{ color: couleurs.surPrimaire, fontSize: 11 }}>{n}</Texte> : null}
                      </View>
                    );
                  })}
                </View>
              ))}
            </Carte>
          ) : <Vide>Pas encore de séance sur la période.</Vide>}

          {(d.par_activite ?? []).length ? (
            <>
              <SousTitre>Par activité</SousTitre>
              <Carte>{d.par_activite.map((a: any) => <Barre key={a.nom} libelle={a.nom} n={a.n} max={d.par_activite[0].n} />)}</Carte>
            </>
          ) : null}

          {(d.ventes ?? []).length ? (
            <>
              <SousTitre>Ventes</SousTitre>
              <Carte>{d.ventes.map((v: any) => <Ligne key={v.nom} libelle={`${v.nom} × ${v.n}`} valeur={euros(v.cents)} />)}</Carte>
            </>
          ) : null}

          <SousTitre>Carnets à relancer</SousTitre>
          {(d.carnets_a_relancer ?? []).length ? (
            <Carte>{d.carnets_a_relancer.map((a: any) => <Personne key={a.adherent_id} a={a} detail={`${a.solde} séance${a.solde > 1 ? 's' : ''} restante${a.solde > 1 ? 's' : ''}`} />)}</Carte>
          ) : <Vide>Aucun carnet presque vide.</Vide>}

          <SousTitre>Pas venus depuis 3 semaines</SousTitre>
          {(d.inactifs ?? []).length ? (
            <Carte>{d.inactifs.map((a: any) => <Personne key={a.adherent_id} a={a}
              detail={a.derniere ? `dernière séance le ${new Date(a.derniere).toLocaleDateString('fr-FR')}` : 'jamais venu'} />)}</Carte>
          ) : <Vide>Tout le monde vient : bravo.</Vide>}
        </>
      ) : null}
    </Ecran>
  );
}

function Tuile({ valeur, libelle, couleur }: { valeur: string | number; libelle: string; couleur: string }) {
  return (
    <View style={{ width: '31.5%', backgroundColor: couleurs.carte, borderRadius: arrondi.m, borderWidth: 1, borderColor: couleurs.bordure,
      borderTopWidth: 3, borderTopColor: couleur, padding: espace.m }}>
      <Texte style={{ fontFamily: polices.titre, fontSize: 26, color: couleurs.titre }}>{valeur ?? 0}</Texte>
      <Texte doux petit>{libelle}</Texte>
    </View>
  );
}

function Barre({ libelle, n, max }: { libelle: string; n: number; max: number }) {
  return (
    <View style={{ marginBottom: espace.s }}>
      <Ligne libelle={libelle} valeur={String(n)} />
      <View style={{ height: 6, borderRadius: 3, backgroundColor: couleurs.piste }}>
        <View style={{ height: 6, borderRadius: 3, width: `${(100 * n) / Math.max(1, max)}%`, backgroundColor: couleurs.primaire }} />
      </View>
    </View>
  );
}

function Personne({ a, detail }: { a: any; detail: string }) {
  const tel = (a.telephone ?? '').replace(/\s/g, '');
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: espace.s, borderBottomWidth: 1, borderBottomColor: couleurs.bordure }}>
      <Pressable style={{ flex: 1 }} onPress={() => router.push({ pathname: '/coach/adherent/[id]', params: { id: a.adherent_id } })}>
        <Texte gras>{a.nom}</Texte>
        <Texte doux petit>{detail}</Texte>
      </Pressable>
      {tel ? <Pressable onPress={() => Linking.openURL(`tel:${tel}`)} hitSlop={8}><Texte style={{ color: couleurs.primaire, marginLeft: espace.m }}>Appeler</Texte></Pressable> : null}
      <Pressable onPress={() => router.push({ pathname: '/coach/messages/[id]', params: { id: a.adherent_id } })} hitSlop={8}>
        <Texte style={{ color: couleurs.primaire, marginLeft: espace.m }}>Message</Texte>
      </Pressable>
    </View>
  );
}
