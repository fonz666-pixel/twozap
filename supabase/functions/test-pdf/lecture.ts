// Lecture des comptes rendus de tests autres que l'InBody : VO2 (COSMED Q-NRG / CPET), métabolisme de repos, force.
// On reconnaît ce qu'on peut ; le coach vérifie et complète avant d'enregistrer.

export type ResultatTest = {
  appareil: string | null;              // « COSMED (épreuve d'effort) », …
  categorie: 'cardio' | 'force' | 'metabolisme' | null;
  date: string | null;                  // AAAA-MM-JJ
  heure: string | null;                 // HH:MM
  dateAmbigue: boolean;                 // jour et mois indiscernables (ex. 05/06/2024)
  mesures: Record<string, number>;
  note: string | null;
  extrait: string;                      // début du texte, pour vérifier
};

const nb = (s: string) => Number(s.replace(',', '.'));

/** « 06/28/2024 » ou « 15/01/2025 » → AAAA-MM-JJ ; jour/mois devinés quand l'un dépasse 12. */
function lireDate(s: string): { date: string; ambigue: boolean } | null {
  const m = s.match(/(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/);
  if (!m) return null;
  let a = Number(m[1]), b = Number(m[2]);
  let ambigue = false;
  if (a > 12 && b <= 12) { /* JJ/MM */ }
  else if (b > 12 && a <= 12) [a, b] = [b, a];   // MM/JJ (format américain)
  else ambigue = a !== b;
  return { date: `${m[3]}-${String(b).padStart(2, '0')}-${String(a).padStart(2, '0')}`, ambigue };
}

export function lireTest(brut: string): ResultatTest {
  const t = brut.replace(/\s+/g, ' ');
  const r: ResultatTest = { appareil: null, categorie: null, date: null, heure: null, dateAmbigue: false, mesures: {}, note: null, extrait: t.slice(0, 1500) };
  const m = r.mesures;

  // Épreuve d'effort COSMED : tableau toutes les 30 s (Phase, Power, RPM, HR, VO2Kg, Ve, Rf, Vt, RQ, VO2, VCO2…)
  if (/COSMED/i.test(t) && /CPET Report/i.test(t)) {
    r.appareil = 'COSMED (épreuve d\'effort)';
    r.categorie = 'cardio';
    const type = t.match(/CPET Report - (\w+)/i)?.[1] ?? '';
    r.note = /sub/i.test(type) ? 'Test VO2 sous-maximal (COSMED) : le pic mesuré est en dessous du vrai maximum.' : 'Test VO2 maximal (COSMED).';
    const d = t.match(/Test date (\d{1,2}\/\d{1,2}\/\d{4})/i) ?? t.match(/(?:Maximal|Submaximal): (\d{1,2}\/\d{1,2}\/\d{4})/i);
    const ld = d ? lireDate(d[1]) : null;
    if (ld) { r.date = ld.date; r.dateAmbigue = ld.ambigue; }
    r.heure = t.match(/(?:Maximal|Submaximal): \S+ (\d{2}:\d{2})/i)?.[1] ?? null;
    const lignes = [...t.matchAll(/\d\d:\d\d:\d\d (Warmup|Exercise|Recovery|Rest) (\d+) (\d+) (\d+) ([\d.]+) ([\d.]+) ([\d.]+) (\d+) ([\d.]+) (\d+) (\d+)/gi)]
      .map((x) => ({ phase: x[1].toLowerCase(), power: nb(x[2]), hr: nb(x[4]), vo2kg: nb(x[5]), rq: nb(x[9]), vo2: nb(x[10]) }));
    const effort = lignes.filter((l) => l.phase === 'exercise');
    if (effort.length) {
      m.vo2_pic = Math.max(...effort.map((l) => l.vo2kg));
      m.puissance_max = Math.max(...effort.map((l) => l.power));
      m.fc_max_atteinte = Math.max(...lignes.map((l) => l.hr));
    }
    const fcTheo = t.match(/(\d{3}) bpm/)?.[1];
    if (fcTheo && m.fc_max_atteinte) r.note += ` FC max atteinte : ${Math.round(m.fc_max_atteinte / Number(fcTheo) * 100)} % de la FC max théorique (${fcTheo}).`;
    return r;
  }

  // Autres comptes rendus : on cherche les intitulés usuels.
  const chercher = (re: RegExp) => { const x = t.match(re); return x ? nb(x[1]) : null; };
  const poser = (cle: string, v: number | null) => { if (v != null && Number.isFinite(v)) m[cle] = v; };
  poser('depense_repos', chercher(/(?:REE|RMR|DER|d[ée]pense [ée]nerg[ée]tique de repos|m[ée]tabolisme de (?:base|repos))\D{0,30}?(\d{3,4})(?:[.,]\d+)?\s*(?:kcal)/i));
  poser('depense_repos_pct', chercher(/(\d{2,3})\s*%\s*(?:of |de la |du )?(?:pred|préd|valeur pr)/i));
  poser('quotient_respiratoire', chercher(/(?:\bRQ\b|\bQR\b|quotient respiratoire)\D{0,15}?(0[.,]\d{1,2}|1[.,]\d{1,2})/i));
  poser('vo2_pic', chercher(/VO2\s*(?:max|pic|peak)[^\d]{0,25}(\d{2}(?:[.,]\d)?)\s*(?:ml|mL)/i));
  poser('fc_max_atteinte', chercher(/(?:FC|HR)\s*max\w*\D{0,20}(\d{3})/i));
  poser('puissance_max', chercher(/(?:puissance|power|watt)\s*max\w*\D{0,20}(\d{2,4})\s*W/i));
  poser('prehension_gauche', chercher(/pr[ée]hension[^\d]{0,30}gauche\D{0,15}(\d{1,3}(?:[.,]\d)?)/i));
  poser('prehension_droite', chercher(/pr[ée]hension[^\d]{0,30}droite\D{0,15}(\d{1,3}(?:[.,]\d)?)/i));
  poser('squat_jump_hauteur', chercher(/squat\s*jump[^\d]{0,30}(\d{1,2}(?:[.,]\d)?)\s*cm/i));
  if ('depense_repos' in m || 'quotient_respiratoire' in m) r.categorie = 'metabolisme';
  else if ('vo2_pic' in m || 'puissance_max' in m) r.categorie = 'cardio';
  else if (Object.keys(m).some((k) => /prehension|squat|pompes/.test(k))) r.categorie = 'force';
  if (/COSMED|Q-NRG/i.test(t)) r.appareil = 'COSMED';
  const d = t.match(/(\d{1,2}\/\d{1,2}\/\d{4})/);
  const ld = d ? lireDate(d[1]) : null;
  if (ld) { r.date = ld.date; r.dateAmbigue = ld.ambigue; }
  return r;
}
