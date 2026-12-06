// Lecture d'un compte rendu InBody 120 imprimé en PDF par Lookin'Body 120 (« Microsoft Print to PDF »).
// Le texte du PDF n'a pas d'intitulés (ils sont dessinés), mais l'ordre des valeurs est fixe : on le suit.

export type ResultatPdf = {
  inbodyId: string | null;
  tailleCm: number | null;
  age: number | null;
  dateTest: string | null;                 // « AAAA-MM-JJ HH:MM » (heure de Paris)
  mesures: Record<string, number>;
  historique: { date: string; mesures: Record<string, number> }[];   // tests précédents repris dans le rapport
  version: string | null;
  manquants: string[];
};

const n = (s: string | undefined) => (s == null ? null : Number(s.replace(/\s/g, '').replace(',', '.')));

export function lireRapportInbody(brut: string): ResultatPdf {
  const t = brut.replace(/\s+/g, ' ');
  const r: ResultatPdf = { inbodyId: null, tailleCm: null, age: null, dateTest: null, mesures: {}, historique: [], version: null, manquants: [] };
  const m: Record<string, number> = r.mesures;
  const pose = (k: string, v: number | null) => { if (v != null && !Number.isNaN(v)) m[k] = v; };

  let x = t.match(/(\S+) (\d{2,3})cm (\d{1,3}) (?:\S+ )?(\d{4})\.(\d{2})\.(\d{2})\. (\d{2}):(\d{2})/);
  if (x) {
    r.inbodyId = x[1]; r.tailleCm = Number(x[2]); r.age = Number(x[3]);
    r.dateTest = `${x[4]}-${x[5]}-${x[6]} ${x[7]}:${x[8]}`;
  }
  r.version = t.match(/Ver\.(LookinBody\S+)/)?.[1] ?? null;

  // Analyse de la composition corporelle : eau (L), protéines, minéraux, masse grasse, poids (kg).
  const compo = [...t.matchAll(/\((?:L|kg)\) ([\d,]+) \( \)/g)].map((y) => n(y[1]));
  ['eau', 'proteines', 'mineraux', 'masse_grasse', 'poids'].forEach((k, i) => pose(k, compo[i] ?? null));

  // Analyse muscle-graisse (échelles fixes) puis obésité : IMC, pourcentage de graisse.
  pose('masse_musculaire', n(t.match(/ 160 170 ([\d,]+)/)?.[1]));
  // IMC et % de graisse : chacun suit une échelle de 11 graduations (qui change selon le sexe).
  const ob = t.match(/ 460 520 [\d,]+ (?:[\d,]+ ){11}([\d,]+) (?:[\d,]+ ){11}([\d,]+)/);
  pose('imc', n(ob?.[1])); pose('masse_grasse_pct', n(ob?.[2]));

  // Analyse segmentaire : bras droit, bras gauche, tronc, jambe droite, jambe gauche.
  const segs = ['bras_droit', 'bras_gauche', 'tronc', 'jambe_droite', 'jambe_gauche'];
  const maigre = t.split('Lean Mass')[0].match(/([\d,]+)kg [\d,]+% \S+/g) ?? [];
  const gras = (t.split('Lean Mass')[1] ?? '').split('Fat Mass')[0].match(/([\d,]+)kg [\d,]+% \S+/g) ?? [];
  segs.forEach((s, i) => {
    pose(`maigre_${s}`, n(maigre[i]?.match(/^([\d,]+)kg/)?.[1]));
    pose(`gras_${s}`, n(gras[i]?.match(/^([\d,]+)kg/)?.[1]));
  });

  // Colonne de droite : score, poids cible, contrôles, métabolisme de base, rapport taille-hanches, graisse viscérale, degré d'obésité.
  x = t.match(/(\d{1,3}) kg ([\d,]+) kg ([-+]? ?[\d,]+) kg ([-+]? ?[\d,]+) kg ([-+]? ?[\d,]+) kcal (\d+) ([\d,]+) [\d,]+~[\d,]+ (\d+) \d+~\d+ % (\d+) \d+~\d+/);
  if (x) {
    pose('score_inbody', n(x[1])); pose('poids_cible', n(x[2]));
    pose('controle_poids', n(x[3])); pose('controle_graisse', n(x[4])); pose('controle_muscle', n(x[5]));
    pose('metabolisme_base', n(x[6])); pose('rapport_taille_hanches', n(x[7]));
    pose('niveau_graisse_viscerale', n(x[8])); pose('degre_obesite', n(x[9]));
  }

  // Historique : poids, muscle squelettique, % de graisse sur les derniers tests, puis leurs dates « AA.MM.JJ. HH:MM ».
  // Les trois séries ont autant de valeurs qu'il y a de dates.
  const h = t.match(/\(kg\) \(kg\) \(%\) ((?:[\d,]+ )+)((?:\d{2}\.\d{2}\.\d{2}\. \d{2}:\d{2} ?)+)/);
  if (h) {
    const valeurs = h[1].trim().split(' ').map((v) => n(v));
    const dates = [...h[2].matchAll(/(\d{2})\.(\d{2})\.(\d{2})\. (\d{2}):(\d{2})/g)].map((d) => `20${d[1]}-${d[2]}-${d[3]} ${d[4]}:${d[5]}`);
    const k = dates.length;
    if (k && valeurs.length === 3 * k) {
      dates.forEach((d, i) => {
        if (d === r.dateTest) return;
        r.historique.push({ date: d, mesures: { poids: valeurs[i]!, masse_musculaire: valeurs[k + i]!, masse_grasse_pct: valeurs[2 * k + i]! } });
      });
    }
  }

  for (const k of ['poids', 'masse_musculaire', 'masse_grasse', 'masse_grasse_pct', 'imc', 'metabolisme_base', 'niveau_graisse_viscerale']) {
    if (m[k] == null) r.manquants.push(k);
  }
  return r;
}
