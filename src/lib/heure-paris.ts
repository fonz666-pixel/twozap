/** Heure de Paris rapide : un seul format créé, résultats gardés en mémoire (les formats créés à la volée sont très lents). */
const FMT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const CACHE = new Map<string, { h: number; m: string; cle: string }>();

export function heureParis(d: string | Date) {
  const k = typeof d === 'string' ? d : d.toISOString();
  let r = CACHE.get(k);
  if (!r) {
    const p: Record<string, string> = {};
    for (const x of FMT.formatToParts(new Date(d))) p[x.type] = x.value;
    r = { h: Number(p.hour) % 24, m: p.minute, cle: `${p.year}-${p.month}-${p.day}` };
    if (CACHE.size > 20000) CACHE.clear();
    CACHE.set(k, r);
  }
  return r;
}

/** « 9h », « 9h30 ». */
export const hmParis = (d: string | Date) => { const p = heureParis(d); return `${p.h}h${p.m === '00' ? '' : p.m}`; };
/** « 2026-12-07 ». */
export const jourParis = (d: string | Date) => heureParis(d).cle;
