/** Date « JJ/MM » ou « JJ/MM/AAAA » + heure « HH:MM » (heure de Paris) -> Date. */
export function lireDateHeure(j: string, h: string): Date | null {
  const m = j.trim().match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/);
  const t = h.trim().match(/^(\d{1,2})\s?[:h]\s?(\d{2})$/);
  if (!m || !t) return null;
  const an = m[3] ? Number(m[3]) : new Date().getFullYear();
  // Décalage de Paris ce jour-là (hiver +1, été +2).
  const essai = new Date(Date.UTC(an, Number(m[2]) - 1, Number(m[1]), Number(t[1]), Number(t[2])));
  const paris = new Date(essai.toLocaleString('en-US', { timeZone: 'Europe/Paris' }));
  const utc = new Date(essai.toLocaleString('en-US', { timeZone: 'UTC' }));
  return new Date(essai.getTime() - (paris.getTime() - utc.getTime()));
}
