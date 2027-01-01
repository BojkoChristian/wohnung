export const SOCKEL = { on: false, h: 8, d: 1.5, color: '#ffffff' };

const zahl = (v, min, max, def) => (Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : def);
export function normSockel(s) {
return { on: !!s?.on, h: zahl(s?.h, 2, 30, SOCKEL.h), d: zahl(s?.d, 0.5, 5, SOCKEL.d), color: /^#[0-9a-f]{6}$/i.test(s?.color) ? s.color.toLowerCase() : SOCKEL.color };
}
export function setSockel(p, patch) { p.sockel = normSockel({ ...normSockel(p.sockel), ...patch }); return p.sockel; }
export const isDefaultSockel = (s) => JSON.stringify(normSockel(s)) === JSON.stringify(SOCKEL);
