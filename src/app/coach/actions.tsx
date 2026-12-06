import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, ScrollView, Text, View } from 'react-native';

import { Bouton, Carte, Ecran, Texte } from '@/components/ui';
import { useChargement, verifier } from '@/lib/donnees';
import { chargerSuiviCoach, type SuiviAdherent } from '@/lib/suivi-coach';
import { supabase } from '@/lib/supabase';
import { aujourdhui, lundiIso } from '@/metier/programme';
import { couleurs, espace, polices } from '@/theme';

type TypeAction = 'message' | 'inactif' | 'forme' | 'carnet' | 'bilan_hebdo' | 'manquees' | 'bilan' | 'parcours' | 'record';
type Action = {
  cle: string; type: TypeAction; a: SuiviAdherent; titre: string; detail: string;
  boutons: { libelle: string; faire: () => void; principal?: boolean }[];
};

const TYPES: Record<TypeAction, { nom: string; couleur: string }> = {
  message: { nom: 'Messages', couleur: couleurs.primaire },
  inactif: { nom: 'Inactifs', couleur: couleurs.rouge },
  forme: { nom: 'Forme basse', couleur: couleurs.rouge },
  carnet: { nom: 'Carnets', couleur: couleurs.orange },
  bilan_hebdo: { nom: 'Bilans de la semaine', couleur: couleurs.orange },
  manquees: { nom: 'Séances manquées', couleur: couleurs.orange },
  bilan: { nom: 'Bilans InBody', couleur: couleurs.bleu },
  parcours: { nom: 'Parcours', couleur: couleurs.jaune },
  record: { nom: 'Records', couleur: couleurs.vert },
};
const ORDRE = Object.keys(TYPES) as TypeAction[];

const tel = (a: SuiviAdherent) => ((a.profile as any)?.telephone ?? '').replace(/\s/g, '');
const ecrire = (a: SuiviAdherent, texte?: string) => router.push({ pathname: '/coach/messages/[id]', params: { id: a.id, ...(texte ? { texte } : {}) } });
const fiche = (a: SuiviAdherent) => router.push({ pathname: '/coach/adherent/[id]', params: { id: a.id } });

/** Construit la liste des actions à partir du suivi : chacune dit quoi faire et propose le bouton pour le faire. */
function construire(liste: SuiviAdherent[]): Action[] {
  const semaine = lundiIso(), jour = aujourdhui();
  const actions: Action[] = [];
  for (const a of liste) {
    if (a.statut && a.statut !== 'actif') continue;
    const prenom = (a.profile as any)?.prenom ?? '';
    const appeler = tel(a) ? [{ libelle: 'Appeler', faire: () => Linking.openURL(`tel:${tel(a)}`) }] : [];
    const ajouter = (type: TypeAction, periode: string, titre: string, detail: string, boutons: Action['boutons']) =>
      actions.push({ cle: `${type}:${a.id}:${periode}`, type, a, titre, detail, boutons });

    if (a.nonLus) ajouter('message', jour, `Répondre à ${prenom}`, `${a.nonLus} message${a.nonLus > 1 ? 's' : ''} non lu${a.nonLus > 1 ? 's' : ''}`,
      [{ libelle: 'Répondre', faire: () => ecrire(a), principal: true }]);
    if (a.inactif) ajouter('inactif', semaine, `Prendre des nouvelles de ${prenom}`, 'Aucune séance depuis 7 jours', [
      ...appeler.map((b) => ({ ...b, principal: true })),
      { libelle: 'Message', faire: () => ecrire(a, `Bonjour ${prenom}, on ne vous a pas vu cette semaine : tout va bien ? On vous réserve un créneau ? À très vite, Patrice et Christophe`), principal: !appeler.length },
    ]);
    for (const al of a.alertes) {
      if (al.code === 'forme' && al.gravite === 'rouge') ajouter('forme', jour, `${prenom} n'est pas en forme`, al.libelle, [
        { libelle: 'Message', faire: () => ecrire(a, `Bonjour ${prenom}, j'ai vu que la forme n'était pas au rendez-vous aujourd'hui. On adapte la séance ? Dites-moi comment vous vous sentez.`), principal: true },
        ...appeler]);
      if (al.code === 'carnet') ajouter('carnet', semaine, `Proposer un renouvellement à ${prenom}`, al.libelle, [
        { libelle: 'Message', faire: () => ecrire(a, `Bonjour ${prenom}, votre carnet arrive au bout${a.solde ? ` (${a.solde} séance${a.solde > 1 ? 's' : ''} restante${a.solde > 1 ? 's' : ''})` : ''}. On le recharge pour continuer sur votre lancée ? Vous pouvez le faire dans l'appli (Boutique) ou à la salle.`), principal: true },
        ...appeler, { libelle: 'Recharger', faire: () => fiche(a) }]);
      if (al.code === 'bilan') ajouter('bilan', semaine, `Planifier le bilan de ${prenom}`, 'Bilan InBody et tests à refaire', [
        { libelle: 'Message', faire: () => ecrire(a, `Bonjour ${prenom}, c'est le moment de refaire votre bilan InBody pour mesurer vos progrès. Quel créneau vous arrange ?`), principal: true },
        ...appeler]);
    }
    if (a.bilanEnRetard) ajouter('bilan_hebdo', semaine, `Relancer ${prenom}`, 'Bilan de la semaine pas encore rempli', [
      { libelle: 'Relancer', faire: () => ecrire(a, `Bonjour ${prenom}, pensez à remplir votre bilan de la semaine dans l'appli (2 minutes) : ça nous aide à ajuster votre programme. Merci !`), principal: true }]);
    if (a.manquees > 0) ajouter('manquees', semaine, `${prenom} a manqué ${a.manquees} séance${a.manquees > 1 ? 's' : ''}`, 'Séances du programme non faites', [
      { libelle: 'Message', faire: () => ecrire(a, `Bonjour ${prenom}, quelques séances du programme sont passées à la trappe : on ajuste le programme à votre emploi du temps ?`), principal: true },
      { libelle: 'Programme', faire: () => fiche(a) }]);
    const bloque = a.parcours?.bloque;
    if (bloque && !/bilans de la semaine|séances en retard/i.test(bloque)) ajouter('parcours', semaine, `${prenom} : ${bloque.charAt(0).toLowerCase()}${bloque.slice(1)}`,
      `Étape ${a.parcours!.etape} sur 4 de la méthode`, [{ libelle: 'Ouvrir la fiche', faire: () => fiche(a), principal: true }]);
    if (a.records) ajouter('record', semaine, `Féliciter ${prenom}`, `${a.records} nouveau${a.records > 1 ? 'x' : ''} record${a.records > 1 ? 's' : ''} cette semaine`, [
      { libelle: 'Féliciter', faire: () => ecrire(a, `Bravo ${prenom} ! Nouveau record cette semaine 💪 Continuez comme ça !`), principal: true }]);
  }
  return actions.sort((x, y) => ORDRE.indexOf(x.type) - ORDRE.indexOf(y.type));
}

/**
 * Actions du jour des coachs : la liste de ce qu'il y a à faire (répondre, appeler, relancer, féliciter…),
 * avec le bouton pour le faire tout de suite, puis « Fait » ou « Demain ».
 */
export default function ActionsCoach() {
  const { type } = useLocalSearchParams<{ type?: TypeAction }>();
  const [filtre, setFiltre] = useState<TypeAction | 'tout'>(type ?? 'tout');
  const [voirFaites, setVoirFaites] = useState(false);
  const { donnees: d, erreur, chargement, recharger } = useChargement(async () => {
    const [suivi, traitees] = await Promise.all([
      chargerSuiviCoach(),
      supabase.from('actions_coach').select('cle, statut, reporte_au, fait_le').gte('fait_le', new Date(Date.now() - 8 * 86400000).toISOString()).then(verifier),
    ]);
    return { actions: construire(suivi), traitees: new Map((traitees as any[]).map((t) => [t.cle, t])) };
  }, []);

  const jour = aujourdhui();
  const etat = (x: Action) => {
    const t = d?.traitees.get(x.cle);
    if (!t) return 'a_faire';
    if (t.statut === 'fait') return 'fait';
    return t.reporte_au && t.reporte_au > jour ? 'reporte' : 'a_faire';
  };
  const toutes = d?.actions ?? [];
  const aFaire = toutes.filter((x) => etat(x) === 'a_faire');
  const faites = toutes.filter((x) => etat(x) === 'fait');
  const visibles = aFaire.filter((x) => filtre === 'tout' || x.type === filtre);
  const compte = (t: TypeAction) => aFaire.filter((x) => x.type === t).length;

  async function marquer(x: Action, statut: 'fait' | 'reporte') {
    const demain = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    await supabase.from('actions_coach').upsert({ cle: x.cle, adherent_id: x.a.id, type: x.type, statut, reporte_au: statut === 'reporte' ? demain : null,
      fait_le: new Date().toISOString() }).then(verifier);
    recharger();
  }
  async function annuler(x: Action) {
    await supabase.from('actions_coach').delete().eq('cle', x.cle).then(verifier);
    recharger();
  }

  return (
    <Ecran titre="Actions du jour" sousTitre={d ? `${aFaire.length} à faire · ${faites.length} faite${faites.length > 1 ? 's' : ''}` : undefined}
      chargement={chargement && !d} erreur={erreur} recharger={recharger}>
      <Bouton titre="← Retour" variante="contour" onPress={() => (router.canGoBack() ? router.back() : router.navigate('/coach'))} style={{ marginBottom: espace.m }} />
      {d ? (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: espace.s, paddingBottom: espace.m }}>
            {(['tout', ...ORDRE.filter((t) => compte(t) > 0 || t === filtre)] as (TypeAction | 'tout')[]).map((t) => {
              const oui = filtre === t; const c = t === 'tout' ? couleurs.primaire : TYPES[t].couleur;
              return (
                <Pressable key={t} onPress={() => setFiltre(t)}
                  style={{ paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, backgroundColor: oui ? c : couleurs.carte, borderWidth: 1, borderColor: oui ? c : couleurs.bordure }}>
                  <Text style={{ fontFamily: polices.moyen, fontSize: 13, color: oui ? couleurs.surPrimaire : couleurs.texte }}>
                    {t === 'tout' ? `Tout (${aFaire.length})` : `${TYPES[t].nom} (${compte(t)})`}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {visibles.length === 0 ? (
            <Carte accent={couleurs.vert} style={{ marginBottom: espace.m }}>
              <Texte gras>Tout est fait ✓</Texte>
              <Texte doux petit>{filtre === 'tout' ? 'Plus rien à traiter pour aujourd\'hui.' : 'Rien dans cette catégorie.'}</Texte>
            </Carte>
          ) : null}

          {visibles.map((x) => (
            <Carte key={x.cle} accent={TYPES[x.type].couleur} style={{ marginBottom: espace.s }}>
              <Pressable onPress={() => fiche(x.a)}>
                <Texte petit style={{ color: TYPES[x.type].couleur }}>{TYPES[x.type].nom.toUpperCase()}</Texte>
                <Texte gras style={{ fontSize: 16 }}>{x.titre}</Texte>
                <Texte doux petit>{x.detail}</Texte>
              </Pressable>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espace.s, marginTop: espace.s }}>
                {x.boutons.map((b) => (
                  <Pressable key={b.libelle} onPress={b.faire}
                    style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8, backgroundColor: b.principal ? couleurs.primaire : couleurs.carteHaute,
                      borderWidth: 1, borderColor: b.principal ? couleurs.primaire : couleurs.bordure }}>
                    <Text style={{ fontFamily: polices.gras, fontSize: 13, color: b.principal ? couleurs.surPrimaire : couleurs.texte }}>{b.libelle}</Text>
                  </Pressable>
                ))}
              </View>
              {x.type !== 'message' ? (
                <View style={{ flexDirection: 'row', gap: espace.l, marginTop: espace.s }}>
                  <Pressable onPress={() => marquer(x, 'fait')} hitSlop={6}><Texte petit style={{ color: couleurs.vert }}>✓ C'est fait</Texte></Pressable>
                  <Pressable onPress={() => marquer(x, 'reporte')} hitSlop={6}><Texte petit doux>Plus tard (demain)</Texte></Pressable>
                </View>
              ) : <Texte doux petit style={{ marginTop: espace.s }}>Disparaît quand les messages sont lus.</Texte>}
            </Carte>
          ))}

          {faites.length ? (
            <>
              <Pressable onPress={() => setVoirFaites(!voirFaites)} style={{ marginTop: espace.m, marginBottom: espace.s }}>
                <Texte doux>{voirFaites ? '▴' : '▾'} Déjà faites ({faites.length})</Texte>
              </Pressable>
              {voirFaites ? faites.map((x) => (
                <View key={x.cle} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: couleurs.bordure }}>
                  <Texte style={{ flex: 1, color: couleurs.texteDoux }}>✓ {x.titre}</Texte>
                  <Pressable onPress={() => annuler(x)} hitSlop={6}><Texte petit style={{ color: couleurs.primaire }}>Annuler</Texte></Pressable>
                </View>
              )) : null}
            </>
          ) : null}
        </>
      ) : null}
    </Ecran>
  );
}
