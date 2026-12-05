import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { Bouton, Carte, Champ, Choix, Ecran, lireNombre, Texte } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { couleurs, espace } from '@/theme';

/** Création d'un adhérent par le coach (fonction serveur creer-adherent). */
export default function NouvelAdherent() {
  // Venue du fichier clients : nom prérempli, la ligne est reliée à la fiche créée.
  const { nom: nomFichier, fichier } = useLocalSearchParams<{ nom?: string; fichier?: string }>();
  const [f, setF] = useState({
    prenom: '', nom: nomFichier ?? '', email: '', telephone: '', date_naissance: '',
    sexe: 'F' as 'F' | 'H' | 'autre', public_cible: 'bien_etre' as 'bien_etre' | 'performance',
    objectif_principal: '', frequence_cible: '2', inbody_id: '',
  });
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const maj = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });

  async function creer() {
    setErreur(null);
    if (!f.prenom.trim() || !f.nom.trim()) return setErreur('Le prénom et le nom sont obligatoires.');
    // Date saisie en JJ/MM/AAAA, enregistrée en AAAA-MM-JJ.
    let naissance: string | null = null;
    if (f.date_naissance.trim()) {
      const m = f.date_naissance.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
      if (!m) return setErreur('Date de naissance au format JJ/MM/AAAA.');
      naissance = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    }
    setEnvoi(true);
    const { data, error } = await supabase.functions.invoke('creer-adherent', {
      body: { ...f, date_naissance: naissance, frequence_cible: lireNombre(f.frequence_cible) ?? 2 },
    });
    setEnvoi(false);
    if (error || data?.erreur) {
      let message = data?.erreur ?? error?.message;
      try { message = (await (error as any)?.context?.json())?.erreur ?? message; } catch {}
      return setErreur(message ?? 'Erreur inconnue');
    }
    if (fichier) await supabase.from('fichier_clients').update({ adherent_id: data.adherent_id }).eq('id', fichier);
    // Direction la saisie du bilan initial, obligatoire à l'entrée.
    router.replace({ pathname: '/coach/bilan/[id]', params: { id: data.adherent_id, initial: '1' } });
  }

  return (
    <Ecran titre="Nouvel adhérent">
      <Bouton titre="← Annuler" variante="contour" onPress={() => router.back()} style={{ marginBottom: espace.l }} />
      <Carte>
        <Champ libelle="Prénom *" valeur={f.prenom} onChange={maj('prenom')} />
        <Champ libelle="Nom *" valeur={f.nom} onChange={maj('nom')} />
        <Champ libelle="E-mail" valeur={f.email} onChange={maj('email')} clavier="email-address" placeholder="pour son accès à l'appli" />
        <Champ libelle="Téléphone" valeur={f.telephone} onChange={maj('telephone')} clavier="phone-pad" />
        <Champ libelle="Date de naissance" valeur={f.date_naissance} onChange={maj('date_naissance')} placeholder="JJ/MM/AAAA" />
        <Choix libelle="Sexe" valeur={f.sexe} onChange={(v) => setF({ ...f, sexe: v })} options={[['F', 'Femme'], ['H', 'Homme'], ['autre', 'Autre']]} />
      </Carte>
      <Carte>
        <Choix libelle="Public" valeur={f.public_cible} onChange={(v) => setF({ ...f, public_cible: v })}
          options={[['bien_etre', 'Bien-être'], ['performance', 'Performance']]} />
        <Champ libelle="Objectif principal" valeur={f.objectif_principal} onChange={maj('objectif_principal')} />
        <Champ libelle="Fréquence cible" unite="séances / semaine" valeur={f.frequence_cible} onChange={maj('frequence_cible')} clavier="decimal-pad" />
        <Champ libelle="Identifiant InBody" valeur={f.inbody_id} onChange={maj('inbody_id')} placeholder="celui saisi dans Lookin'Body 120" />
      </Carte>
      {erreur ? <Texte style={{ color: couleurs.rouge, marginBottom: espace.m }}>{erreur}</Texte> : null}
      <Bouton titre={envoi ? 'Création…' : 'Créer et saisir le bilan initial'} onPress={creer} desactive={envoi} />
      <Texte doux petit style={{ marginTop: espace.m }}>
        Données fictives uniquement dans le POC. Aucun e-mail n'est envoyé à l'adhérent.
      </Texte>
    </Ecran>
  );
}
