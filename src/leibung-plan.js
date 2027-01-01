import { ort, rand, kastenUmriss, dasProjekt, hatTrichter, trichterFuer } from './leibung.js';

export const planTrichter = (p, o, derived = null) => (hatTrichter(o) ? derived?.leibungen?.[o.id] || dasProjekt(p)[o.id] || (derived && trichterFuer(p, derived, o)) || null : null);

export const kastenEcken = (derived) => Object.values(derived.leibungen || {}).flatMap((g) => kastenUmriss(g) || []);

export function leibungPlan(ctx, g, S, { wand = '#2e3440', fill = '#fbfbfa', strich = '#2e3440', breite = 1.2 } = {}) {
const P = (t, n) => S(ort(g, t, n)); const weg = (q) => { ctx.beginPath(); q.forEach((a, i) => (i ? ctx.lineTo(a.x, a.y) : ctx.moveTo(a.x, a.y))); };
const flaeche = (q, f) => { weg(q); ctx.closePath(); ctx.fillStyle = f; ctx.fill(); }; const linie = (q, b = breite) => { weg(q); ctx.lineWidth = b; ctx.stroke(); };
ctx.save(); ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
const k = kastenUmriss(g); if (k) flaeche(k.map(S), wand);
const [l, r] = rand(g, 0); const L = g.pos; const R = g.pos + g.W; const am = g.D + g.rahmen;
flaeche([P(l, -0.5), P(r, -0.5), P(r, 0), P(R, g.D), P(R, g.N + 0.3), P(L, g.N + 0.3), P(L, g.D), P(l, 0)], fill);
ctx.strokeStyle = strich;
linie([P(l, 0), P(L, g.D), P(L, g.N)]); linie([P(r, 0), P(R, g.D), P(R, g.N)]);
linie([P(l, 0), P(r, 0)], breite * 0.7);                                   // Vorderkante der Fensterbank
const e0 = P(L, g.D); const e1 = P(L, am); const fein = Math.min(breite, Math.hypot(e1.x - e0.x, e1.y - e0.y) / 7);   // klein gedruckt: dünner, sonst wird daraus ein Balken
linie([P(L, g.D), P(R, g.D)], fein); linie([P(L, am), P(R, am)], fein);    // Rahmen, dazwischen das Glas
const m = g.D + g.rahmen / 2; const n = g.sash || 1; for (let i = 0; i < n; i++) linie([P(L + (g.W * i) / n + (i ? 1.5 : 0), m), P(L + (g.W * (i + 1)) / n - (i < n - 1 ? 1.5 : 0), m)], fein * 2);
if (g.spot) {   // Einbauspot in der oberen Leibung
const c = P((L + R) / 2, g.D / 2); const e = P((L + R) / 2 + 4.2, g.D / 2); const q = Math.max(3 * breite, Math.hypot(e.x - c.x, e.y - c.y)); const x = q * Math.SQRT1_2;
ctx.lineWidth = breite; ctx.fillStyle = g.spot.on === false ? '#e9e9e6' : '#ffeeb8'; ctx.beginPath(); ctx.arc(c.x, c.y, q, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
ctx.beginPath(); ctx.moveTo(c.x - x, c.y - x); ctx.lineTo(c.x + x, c.y + x); ctx.moveTo(c.x + x, c.y - x); ctx.lineTo(c.x - x, c.y + x); ctx.stroke();
}
ctx.restore();
}
