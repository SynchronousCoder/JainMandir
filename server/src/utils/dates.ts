export const istToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date()); // YYYY-MM-DD
export const dateOnly = (s: string) => new Date(s.slice(0, 10) + 'T00:00:00.000Z');

/** Resolve filter range: explicit from/to, or financial year (Apr-Mar) via fy=2025 → 2025-04-01..2026-03-31. */
export function resolveRange(q: Record<string, any>): { from?: Date; to?: Date } {
  if (q.fy && /^\d{4}$/.test(String(q.fy))) {
    const y = Number(q.fy);
    return { from: new Date(Date.UTC(y, 3, 1)), to: new Date(Date.UTC(y + 1, 2, 31, 23, 59, 59, 999)) };
  }
  const r: { from?: Date; to?: Date } = {};
  if (q.from) r.from = dateOnly(String(q.from));
  if (q.to) { const d = dateOnly(String(q.to)); d.setUTCHours(23, 59, 59, 999); r.to = d; }
  return r;
}
export const rangeMatch = (r: { from?: Date; to?: Date }) => {
  const m: any = { status: 'ACTIVE' };
  if (r.from || r.to) { m.receiptDate = {}; if (r.from) m.receiptDate.$gte = r.from; if (r.to) m.receiptDate.$lte = r.to; }
  return m;
};
