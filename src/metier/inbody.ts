/**
 * Import des résultats InBody exportés par le logiciel Lookin'Body 120 (section 6 du brief).
 *
 * 1. Lecture du fichier CSV (séparateur « ; », « , » ou tabulation, décimales à virgule acceptées).
 * 2. Correspondance des colonnes : table inbody_column_map (intitulé de colonne -> champ),
 *    modifiable car l'intitulé dépend du modèle de balance et de la langue du logiciel.
 * 3. Rapprochement de chaque ligne avec un adhérent : identifiant InBody, sinon nom
 *    (+ date de naissance si le fichier la donne), sinon choix manuel du coach.
 * Les doublons (même adhérent, même date et heure) sont écartés par la base à l'enregistrement.
 */

export type Correspondance = { colonne_fichier: string; champ: string };
export type AdherentConnu = { id: string; inbody_id: string | null; prenom: string; nom: string; date_naissance: string | null };

export type LigneImport = {
  numero: number;
  inbodyId: string | null;
  nom: string | null;
  naissance: string | null;
  dateTest: string | null;            // ISO
  mesures: Record<string, number>;
  adherentId: string | null;
  rapprochement: 'identifiant' | 'nom' | 'manuel' | 'aucun';
  probleme: string | null;
  /** Import PDF : fichier d'origine (gardé avec le bilan) et origine de la ligne. */
  pdf?: { uri: string; nom: string } | null;
  note?: string;
};

/** Résultat renvoyé par la fonction serveur « inbody-pdf ». */
export type RapportPdf = {
  inbodyId: string | null; tailleCm: number | null; age: number | null; dateTest: string | null;
  mesures: Record<string, number>; historique: { date: string; mesures: Record<string, number> }[];
  version: string | null; manquants: string[];
};

/** Lignes d'import tirées d'un compte rendu PDF : le test du jour, puis les tests précédents repris en historique. */
export function lignesDepuisPdf(r: RapportPdf, fichier: { uri: string; nom: string }, adherents: AdherentConnu[], depart: number, adherentParDefaut?: string | null): LigneImport[] {
  const parId = r.inbodyId ? adherents.find((a) => a.inbody_id?.toLowerCase() === r.inbodyId!.toLowerCase()) : undefined;
  const adherentId = parId?.id ?? adherentParDefaut ?? null;
  const rapprochement: LigneImport['rapprochement'] = parId ? 'identifiant' : adherentId ? 'manuel' : 'aucun';
  const principale: LigneImport = {
    numero: depart, inbodyId: r.inbodyId, nom: fichier.nom, naissance: null, dateTest: r.dateTest ? lireDate(r.dateTest) : null,
    mesures: r.mesures, adherentId, rapprochement, pdf: fichier, note: 'Import PDF InBody',
    probleme: !r.dateTest ? 'Date du test illisible' : !Object.keys(r.mesures).length ? 'Aucune mesure reconnue' : null,
  };
  const anciennes = r.historique.map((h, i): LigneImport => ({
    numero: depart + i + 1, inbodyId: r.inbodyId, nom: `${fichier.nom} (historique)`, naissance: null, dateTest: lireDate(h.date),
    mesures: h.mesures, adherentId, rapprochement, pdf: null, note: 'Historique repris d\'un rapport InBody', probleme: null,
  }));
  return [principale, ...anciennes];
}

/** Découpe une ligne CSV en tenant compte des guillemets. */
function decouper(ligne: string, sep: string): string[] {
  const res: string[] = [];
  let cur = '';
  let guil = false;
  for (let i = 0; i < ligne.length; i++) {
    const c = ligne[i];
    if (c === '"') {
      if (guil && ligne[i + 1] === '"') { cur += '"'; i++; } else guil = !guil;
    } else if (c === sep && !guil) { res.push(cur); cur = ''; }
    else cur += c;
  }
  res.push(cur);
  return res.map((s) => s.trim());
}

export function lireCsv(texte: string): { entetes: string[]; lignes: string[][] } {
  const brutes = texte.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim() !== '');
  if (!brutes.length) return { entetes: [], lignes: [] };
  const premiere = brutes[0];
  const sep = ['\t', ';', ','].reduce((a, b) => (premiere.split(b).length > premiere.split(a).length ? b : a));
  return { entetes: decouper(premiere, sep), lignes: brutes.slice(1).map((l) => decouper(l, sep)) };
}

/** Nombre au format français ou anglais (« 72,5 » ou « 72.5 »). */
const nombre = (s: string) => {
  const v = Number(s.replace(/\s/g, '').replace(',', '.'));
  return s.trim() === '' || Number.isNaN(v) ? null : v;
};

/**
 * Date de test : AAAA-MM-JJ HH:MM, JJ/MM/AAAA HH:MM, ou AAAAMMJJHHMMSS (format compact de Lookin'Body).
 * Heure de Paris supposée.
 */
export function lireDate(s: string): string | null {
  const t = s.trim();
  let a, mo, j, h = '00', mi = '00', se = '00';
  let m = t.match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?$/);
  if (m) [, a, mo, j, h, mi, se = '00'] = m;
  else if ((m = t.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})(?:[ T](\d{1,2})[:h](\d{2})(?::(\d{2}))?)?/))) [, a, mo, j, h = '00', mi = '00', se = '00'] = m;
  else if ((m = t.match(/^(\d{1,2})[-./](\d{1,2})[-./](\d{4})(?:[ T](\d{1,2})[:h](\d{2})(?::(\d{2}))?)?/))) [, j, mo, a, h = '00', mi = '00', se = '00'] = m;
  else return null;
  const iso = `${a}-${mo!.padStart(2, '0')}-${j!.padStart(2, '0')}T${h.padStart(2, '0')}:${mi}:${se}`;
  // Décalage de Paris à cette date (heure d'hiver / d'été).
  const essai = new Date(iso + 'Z');
  if (Number.isNaN(essai.getTime())) return null;
  const paris = new Date(essai.toLocaleString('en-US', { timeZone: 'Europe/Paris' }));
  const utc = new Date(essai.toLocaleString('en-US', { timeZone: 'UTC' }));
  const decalageMin = Math.round((paris.getTime() - utc.getTime()) / 60000);
  const sgn = decalageMin >= 0 ? '+' : '-';
  const hh = String(Math.floor(Math.abs(decalageMin) / 60)).padStart(2, '0');
  const mm = String(Math.abs(decalageMin) % 60).padStart(2, '0');
  return `${iso}${sgn}${hh}:${mm}`;
}

const normaliser = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, ' ').split(' ').filter(Boolean).sort().join(' ');

export function analyser(
  texte: string,
  carte: Correspondance[],
  adherents: AdherentConnu[],
): { lignes: LigneImport[]; colonnesIgnorees: string[] } {
  const { entetes, lignes } = lireCsv(texte);
  const champs = entetes.map((e) => carte.find((c) => c.colonne_fichier.toLowerCase() === e.toLowerCase())?.champ ?? null);
  const colonnesIgnorees = entetes.filter((_, i) => !champs[i]);

  const resultat = lignes.map((cols, i): LigneImport => {
    const l: LigneImport = {
      numero: i + 2, inbodyId: null, nom: null, naissance: null, dateTest: null, mesures: {},
      adherentId: null, rapprochement: 'aucun', probleme: null,
    };
    cols.forEach((v, k) => {
      const champ = champs[k];
      if (!champ || v === '') return;
      if (champ === 'inbody_id') l.inbodyId = v;
      else if (champ === 'nom') l.nom = v;
      else if (champ === 'date_naissance') l.naissance = lireDate(v)?.slice(0, 10) ?? null;
      else if (champ === 'date_test') l.dateTest = lireDate(v);
      else {
        const n = nombre(v);
        if (n !== null) l.mesures[champ] = n;
      }
    });

    // Rapprochement : 1) identifiant InBody ; 2) nom (+ naissance) s'il est unique.
    const parId = l.inbodyId ? adherents.find((a) => a.inbody_id?.toLowerCase() === l.inbodyId!.toLowerCase()) : undefined;
    if (parId) { l.adherentId = parId.id; l.rapprochement = 'identifiant'; }
    else if (l.nom) {
      const candidats = adherents.filter((a) => normaliser(`${a.prenom} ${a.nom}`) === normaliser(l.nom!)
        && (!l.naissance || !a.date_naissance || a.date_naissance === l.naissance));
      if (candidats.length === 1) { l.adherentId = candidats[0].id; l.rapprochement = 'nom'; }
    }

    if (!l.dateTest) l.probleme = 'Date du test illisible';
    else if (!Object.keys(l.mesures).length) l.probleme = 'Aucune mesure reconnue';
    return l;
  });
  return { lignes: resultat, colonnesIgnorees };
}

/** Fichier d'exemple fictif (identique à exemples/inbody_lb120_exemple.csv), pour la démonstration. */
export const CSV_EXEMPLE = `ID,Nom,Date du test,Poids,Masse musculaire squelettique,Masse grasse,Pourcentage de masse grasse,Eau corporelle totale,IMC,Aire de graisse viscérale,Métabolisme de base
TZ-1001,Sophie Marchand,2026-12-04 09:12,72.4,25.7,21.4,29.6,37.2,26.6,94,1472
TZ-1002,Julie Bernard,2026-12-04 10:05,59.8,25.1,14.3,23.9,33.2,21.2,73,1365
TZ-1005,Thomas Lefèvre,2026-12-04 17:40,93.6,46.3,13.0,13.9,58.9,27.9,42,2109
TZ-9999,Inconnu Dupont,2026-12-04 18:20,80.1,33.0,20.5,25.6,43.6,25.3,82,1650`;
