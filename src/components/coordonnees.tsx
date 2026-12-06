import { Champ, Choix } from '@/components/ui';

/** Coordonnées d'une personne (table profiles), partagées par la fiche du coach et « Mon profil » de l'adhérent. */
export type Coordonnees = {
  prenom: string; nom: string; telephone: string; date_naissance: string; sexe: string;
  adresse: string; code_postal: string; ville: string; contact_urgence: string;
};

export const CHAMPS_PROFIL = 'prenom, nom, telephone, date_naissance, sexe, adresse, code_postal, ville, contact_urgence, email';

/** Profil lu en base → formulaire (date AAAA-MM-JJ → JJ/MM/AAAA). */
export function versFormulaire(p: any): Coordonnees {
  const d = p?.date_naissance?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return {
    prenom: p?.prenom ?? '', nom: p?.nom ?? '', telephone: p?.telephone ?? '',
    date_naissance: d ? `${d[3]}/${d[2]}/${d[1]}` : '', sexe: p?.sexe ?? '',
    adresse: p?.adresse ?? '', code_postal: p?.code_postal ?? '', ville: p?.ville ?? '', contact_urgence: p?.contact_urgence ?? '',
  };
}

/** Formulaire → colonnes de profiles, ou un message d'erreur. */
export function versBase(f: Coordonnees): { valeurs?: Record<string, any>; erreur?: string } {
  if (!f.prenom.trim() || !f.nom.trim()) return { erreur: 'Le prénom et le nom sont obligatoires.' };
  let naissance: string | null = null;
  if (f.date_naissance.trim()) {
    const m = f.date_naissance.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (!m) return { erreur: 'Date de naissance au format JJ/MM/AAAA.' };
    naissance = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  }
  const t = (s: string) => s.trim() || null;
  return {
    valeurs: {
      prenom: f.prenom.trim(), nom: f.nom.trim(), telephone: t(f.telephone), date_naissance: naissance, sexe: t(f.sexe),
      adresse: t(f.adresse), code_postal: t(f.code_postal), ville: t(f.ville), contact_urgence: t(f.contact_urgence),
    },
  };
}

export function ChampsCoordonnees({ f, setF }: { f: Coordonnees; setF: (f: Coordonnees) => void }) {
  const maj = (k: keyof Coordonnees) => (v: string) => setF({ ...f, [k]: v });
  return (
    <>
      <Champ libelle="Prénom *" valeur={f.prenom} onChange={maj('prenom')} />
      <Champ libelle="Nom *" valeur={f.nom} onChange={maj('nom')} />
      <Champ libelle="Téléphone" valeur={f.telephone} onChange={maj('telephone')} clavier="phone-pad" />
      <Champ libelle="Date de naissance" valeur={f.date_naissance} onChange={maj('date_naissance')} placeholder="JJ/MM/AAAA" />
      <Choix libelle="Sexe" valeur={f.sexe} onChange={maj('sexe')} options={[['F', 'Femme'], ['H', 'Homme'], ['autre', 'Autre']]} />
      <Champ libelle="Adresse" valeur={f.adresse} onChange={maj('adresse')} placeholder="N° et rue" />
      <Champ libelle="Code postal" valeur={f.code_postal} onChange={maj('code_postal')} clavier="numeric" />
      <Champ libelle="Ville" valeur={f.ville} onChange={maj('ville')} />
      <Champ libelle="Personne à prévenir en cas d'urgence" valeur={f.contact_urgence} onChange={maj('contact_urgence')} placeholder="Nom et téléphone" />
    </>
  );
}
