/**
 * Synthèse automatique des bilans : quelques phrases courtes au lieu de 30 chiffres.
 * Repères : ceux imprimés sur les rapports InBody (graisse viscérale 1 à 9, rapport taille-hanches,
 * objectifs « contrôle » du poids, de la graisse et du muscle). Ce n'est pas un avis médical.
 */
import { LIBELLES_CATEGORIE } from '@/lib/format';

export type Constat = { texte: string; detail?: string };
export type Synthese = {
  resume: string;
  forts: Constat[];
  axes: Constat[];
  vigilance: Constat[];
  tests: { categorie: string; libelle: string; date: string; resultat: string; ancien: boolean }[];
  dernierBilan: string | null;
};

type Bilan = { id: string; date: string; categorie?: string; notes?: string | null };
type Mesure = { assessment_id: string; type: string; valeur: number | string; unite?: string | null };

const v = (x: number) => String(Math.round(x * 10) / 10).replace('.', ',');
const v2 = (x: number) => x.toFixed(2).replace('.', ',');
const jour = (d: string) => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris' });
const mois = (d: string) => new Date(d).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'Europe/Paris' });

export function synthetiser(bilans: Bilan[], mesures: Mesure[], sexe?: string | null): Synthese {
  const tri = [...bilans].sort((a, b) => a.date.localeCompare(b.date));
  const compo = tri.filter((b) => (b.categorie ?? 'composition') === 'composition');
  const val = (b: Bilan | undefined, t: string) => {
    if (!b) return null;
    const m = mesures.find((x) => x.assessment_id === b.id && x.type === t);
    return m ? Number(m.valeur) : null;
  };
  // Dernier bilan qui contient la mesure (les bilans repris d'un historique n'ont que 3 mesures).
  const dernier = (t: string) => [...compo].reverse().find((b) => val(b, t) !== null);
  const serie = (t: string) => compo.filter((b) => val(b, t) !== null).map((b) => ({ b, x: val(b, t)! }));

  const s: Synthese = { resume: '', forts: [], axes: [], vigilance: [], tests: [], dernierBilan: compo.at(-1)?.date ?? null };

  // Muscle
  const mu = serie('masse_musculaire');
  let muscle: 'stable' | 'hausse' | 'baisse' | null = null;
  if (mu.length) {
    const premier = mu[0], fin = mu[mu.length - 1], ecart = fin.x - premier.x;
    muscle = mu.length < 2 ? null : ecart > 0.5 ? 'hausse' : ecart < -1 ? 'baisse' : 'stable';
    const texte = muscle ? `Muscle ${muscle === 'hausse' ? 'en hausse' : muscle === 'baisse' ? 'en baisse' : 'stable'} : ${v(fin.x)} kg`
      : `Masse musculaire : ${v(fin.x)} kg`;
    const detail = mu.length > 1 ? `${ecart >= 0 ? '+' : ''}${v(ecart)} kg depuis ${mois(premier.b.date)}` : undefined;
    (muscle === 'baisse' ? s.axes : s.forts).push({ texte, detail });
  }
  const cm = val(dernier('controle_muscle'), 'controle_muscle');
  if (cm !== null && cm > 0) s.axes.push({ texte: `Gagner ${v(cm)} kg de muscle`, detail: 'objectif proposé par l\'InBody' });
  else if (cm === 0 && s.forts.length) s.forts[s.forts.length - 1].detail = [s.forts[s.forts.length - 1].detail, 'suffisante selon l\'InBody (aucun muscle à gagner)'].filter(Boolean).join(' · ');

  // Masse grasse
  const mg = serie('masse_grasse_pct');
  let graisse: 'baisse' | 'hausse' | 'stable' | null = null;
  if (mg.length) {
    const fin = mg[mg.length - 1], prec = mg[mg.length - 2], meilleur = mg.reduce((a, b) => (b.x < a.x ? b : a));
    graisse = prec ? (fin.x < prec.x - 0.5 ? 'baisse' : fin.x > prec.x + 0.5 ? 'hausse' : 'stable') : null;
    if (graisse === 'baisse') s.forts.push({ texte: `Masse grasse en baisse : ${v(fin.x)} %`, detail: `${v(prec!.x)} % au bilan précédent` });
    else if (graisse === 'hausse') s.axes.push({ texte: `Masse grasse remontée à ${v(fin.x)} %`,
      detail: meilleur.b.id !== fin.b.id ? `meilleur résultat : ${v(meilleur.x)} % en ${mois(meilleur.b.date)}` : undefined });
    else if (prec) s.axes.push({ texte: `Masse grasse stable à ${v(fin.x)} %`, detail: meilleur.x < fin.x - 0.5 ? `meilleur : ${v(meilleur.x)} % en ${mois(meilleur.b.date)}` : undefined });
  }
  const bg = dernier('controle_graisse');
  const cg = val(bg, 'controle_graisse');
  const cible = val(bg, 'poids_cible');
  if (cg !== null && cg < -0.5) s.axes.push({ texte: `Perdre environ ${v(-cg)} kg de graisse`, detail: cible ? `poids cible InBody : ${v(cible)} kg, en gardant le muscle` : 'en gardant le muscle' });

  // Graisse viscérale (niveau, norme 1 à 9)
  const gv = val(dernier('niveau_graisse_viscerale'), 'niveau_graisse_viscerale');
  if (gv !== null) {
    if (gv >= 10) s.vigilance.push({ texte: `Graisse viscérale au-dessus de la norme : niveau ${v(gv)}`, detail: 'norme : 1 à 9' });
    else if (gv === 9) s.vigilance.push({ texte: 'Graisse viscérale au plafond de la norme (niveau 9)', detail: 'norme : 1 à 9' });
    else s.forts.push({ texte: `Graisse viscérale dans la norme : niveau ${v(gv)}` });
  }

  // Rapport taille-hanches
  const rth = serie('rapport_taille_hanches');
  if (rth.length) {
    const limite = sexe === 'F' ? 0.85 : 0.9;
    const fin = rth[rth.length - 1];
    const evol = rth.length > 1 ? fin.x - rth[0].x : 0;
    if (fin.x > limite) s.vigilance.push({ texte: `Tour de taille : rapport taille-hanches ${v2(fin.x)}${evol > 0.02 ? ', en hausse' : ''}`,
      detail: `norme jusqu'à ${v2(limite)}${rth.length > 1 ? ` · ${v2(rth[0].x)} en ${mois(rth[0].b.date)}` : ''}` });
  }

  // Score InBody
  const sc = val(dernier('score_inbody'), 'score_inbody');
  if (sc !== null) (sc >= 80 ? s.forts : sc < 70 ? s.axes : s.forts).push({ texte: `Score InBody ${v(sc)} / 100`, detail: sc >= 80 ? 'bon équilibre muscle-graisse' : undefined });

  // Autres tests : dernier résultat clé, et relance s'ils ont plus d'un an.
  const CLES: Record<string, [string, string][]> = {
    force: [['prehension_gauche', 'préhension'], ['squat_jump_hauteur', 'squat jump']],
    cardio: [['vo2_pic', 'VO2 pic'], ['puissance_max', 'puissance max']],
    metabolisme: [['depense_repos', 'dépense au repos'], ['depense_repos_pct', 'de la valeur prédite']],
  };
  const unAn = Date.now() - 365 * 86400000;
  for (const cat of ['force', 'cardio', 'metabolisme']) {
    const b = [...tri].reverse().find((x) => x.categorie === cat);
    if (!b) continue;
    const morceaux = CLES[cat].map(([t, lib]) => {
      const m = mesures.find((x) => x.assessment_id === b.id && x.type === t);
      return m ? (t === 'depense_repos_pct' ? `${v(Number(m.valeur))} % ${lib}` : `${lib} ${v(Number(m.valeur))} ${m.unite ?? ''}`.trim()) : null;
    }).filter(Boolean);
    const ancien = new Date(b.date).getTime() < unAn;
    s.tests.push({ categorie: cat, libelle: LIBELLES_CATEGORIE[cat], date: b.date, resultat: morceaux.join(' · '), ancien });
  }
  const anciens = s.tests.filter((t) => t.ancien && t.categorie !== 'metabolisme');
  if (anciens.length) s.axes.push({ texte: `Refaire ${anciens.map((t) => t.categorie === 'force' ? 'les tests de force' : 'le test cardio').join(' et ')}`,
    detail: `dernier : ${anciens.map((t) => jour(t.date)).join(', ')}` });

  // Résumé en une phrase.
  const morceaux: string[] = [];
  if (compo.length === 1) morceaux.push('premier bilan, qui servira de référence');
  if (muscle) morceaux.push(muscle === 'baisse' ? 'muscle en baisse' : muscle === 'hausse' ? 'muscle en hausse' : 'muscle bien conservé');
  if (graisse === 'hausse') morceaux.push('masse grasse qui remonte');
  else if (graisse === 'baisse') morceaux.push('masse grasse en baisse');
  if (gv !== null && gv >= 9) morceaux.push('graisse viscérale à surveiller');
  const priorite = cg !== null && cg < -0.5 ? 'priorité : perdre de la graisse sans perdre de muscle' : muscle === 'baisse' ? 'priorité : retrouver du muscle' : null;
  s.resume = morceaux.length
    ? `${morceaux.join(', ').replace(/^./, (c) => c.toUpperCase())}${priorite ? ` ; ${priorite}` : ''}.`
    : compo.length ? 'Premier bilan : il servira de référence pour les suivants.' : 'Pas encore de bilan de composition corporelle.';
  return s;
}
