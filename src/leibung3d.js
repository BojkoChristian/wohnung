import { ort, lage, obenBei, aussen, bankWerk, BANK_VOR } from './leibung.js';
import { windowParts, sashOf } from './openings.js';
import { bodyColor } from './lighting.js';
import { clamp } from './geom2d.js';

const M = 0.01;
const BANK = { dick: 2.6, vor: BANK_VOR, fase: 0.35 };   // cm: Fensterbank aus Holz oder Stein, Überstand vor der Wand, gebrochene Kante
const JE_CM = 40;                                   // Texturkoordinaten der Werkstoffe: Viertelmillimeter

export function leibung3d(view, batch, p, w, o, t0, t1, pc, P3, th, nL, len, g, key) {
const roh = batch;
if (!g.zimmer) {   // Außenfläche der Hauswand: liegt im Grundriss unter der Nische und bekäme sonst deren Streulicht
const a = aussen(g); batch = Object.create(roh); batch.poly = (k, pts, n) => roh.poly(n && n[0] * a.x + n[2] * a.y > 0.9 ? `aussen:${k}` : k, pts, n);
}
const lo = g.oz + g.sill; const hi = g.oz + g.hi; const voll = { ...pc, b0: pc.base, b1: pc.base, u0: pc.h0, u1: pc.h1 };
if (lo > pc.base + 0.01) view.piece(batch, p, w, t0, t1, { ...voll, u0: lo, u1: lo, lift: null, noTop: true }, P3, th, nL, len);
view.piece(batch, p, w, t0, t1, { ...voll, b0: hi, b1: hi, noBottom: true }, P3, th, nL, len);
const k = g.kasten; const L = k ? [k.b0, k.b1, Math.min(...k.h[0])] : [g.pos, g.pos + g.W, g.head]; const off = -g.s * th; const nrm = { x: nL.x * -g.s, y: nL.y * -g.s };
const flaeche = (a, b, y0, y1) => {
if (b - a < 0.05 || y1 - y0 < 0.05) return;
const f = { wallId: w.id, side: g.K, quad: [{ t: a, y: y0 }, { t: b, y: y0 }, { t: b, y: y1 }, { t: a, y: y1 }], nrm, z: pc.z[g.K], base: pc.base, u: (t) => (t < 0.001 || t > len - 0.001 ? pc.pat.end(clamp(t, 0, len), off) : t + pc.pat.u0), P: (t, y) => P3(t, off, y) };
view.faces.push(f); view.paintFace(batch, w.sides[g.K], f);
};
flaeche(t0, Math.min(t1, L[0]), lo, hi); flaeche(Math.max(t0, L[1]), t1, lo, hi); flaeche(Math.max(t0, L[0]), Math.min(t1, L[1]), g.oz + L[2], hi);
if (t0 <= g.pos - g.sl + 0.2) einmal(view, roh, w, o, g, pc, key);
}

function einmal(view, batch, w, o, g, pc, key) {
const V = (t, n, y, u, v) => { const q = ort(g, t, n); return { x: q.x * M, y: (g.oz + y) * M, z: q.y * M, u, v }; }; const a = aussen(g);
const N3 = (t, n, y) => [g.ux * t + a.x * n, y, g.uy * t + a.y * n];   // Richtung aus Anteilen längs, nach außen, nach oben
const innen = w.sides[g.side]; const L = g.pos; const R = g.pos + g.W; const l0 = L - g.sl; const r0 = R + g.sr;
const glatt = (s, z, y) => (s.tile && s.tileTo > 0 && z + s.tileTo >= g.oz + y - 0.1 ? key(s.tile, s.layout, s.turn) : s.mat);

for (const [t, T, dir, sp] of [[l0, L, 1, g.sl], [r0, R, -1, g.sr]]) {
const lang = Math.hypot(sp, g.D); const n = N3((dir * g.D) / lang, -sp / lang, 0);
view.paintFace(batch, innen, { quad: [{ t: 0.1, y: g.oz + g.sill }, { t: lang, y: g.oz + g.sill }, { t: lang, y: g.oz + g.head }, { t: 0.1, y: g.oz + g.hi }], z: pc.z[g.side], nrm: { x: n[0], y: n[2] }, u: (v) => v, P: (v, y) => V(t + ((T - t) * v) / lang, (g.D * v) / lang, y - g.oz) });
}
const steigt = (g.hi - g.head) / g.D; const l1 = Math.hypot(steigt, 1); const unten = N3(0, -steigt / l1, -1 / l1);
batch.poly(glatt(innen, pc.z[g.side], g.hi), [V(l0, 0, g.hi), V(r0, 0, g.hi), V(R, g.D, g.head), V(L, g.D, g.head)], unten);
bank(batch, g, V, N3, l0, r0, L, R, () => glatt(innen, pc.z[g.side], g.sill));

const fest = !sashOf(o); const ex = { x: g.ux, y: 0, z: g.uy }; const ez = { x: -a.x, y: 0, z: -a.y };
for (const q of windowParts(fest ? { ...o, sash: 0 } : o, g.W, g.head - g.sill, fest ? 3.2 : 4)) { const c = V(g.pos + q.t, g.D + g.rahmen / 2 - q.z, g.sill + q.y); batch.box(q.key === 'glass' ? 'nischenglas' : q.key, c, ex, { x: 0, y: 1, z: 0 }, ez, q.sx * M, q.sy * M, q.sz * M); }

const aus = w.sides[g.K]; const ka = g.kasten; const am = g.D + g.rahmen; const zA = pc.z[g.K];
const wand = (n, pts) => { view.paintFace(batch, aus, { quad: pts.map(([u, y]) => ({ t: u, y: g.oz + y })), z: zA, nrm: { x: n.nrm[0], y: n.nrm[2] }, u: (v) => v, P: (v, y) => n.P(v, y - g.oz) }); };
for (const [t, dir] of [[L, 1], [R, -1]]) wand({ nrm: N3(dir, 0, 0), P: (v, y) => V(t, v, y) }, [[am, g.sill], [g.N, g.sill], [g.N, g.head], [am, g.head]]);
batch.poly(glatt(aus, zA, g.sill), [V(L, am, g.sill), V(R, am, g.sill), V(R, g.N, g.sill), V(L, g.N, g.sill)], [0, 1, 0]);
batch.poly(glatt(aus, zA, g.head), [V(L, am, g.head), V(R, am, g.head), V(R, g.N, g.head), V(L, g.N, g.head)], [0, -1, 0]);
if (ka) {
const { b0, b1, lo, h } = ka; const an = g.T - 0.3; const vorn = { nrm: N3(0, 1, 0), P: (v, y) => V(v, g.N, y) }; const auf = (t) => h[1][0] + ((h[1][1] - h[1][0]) * (t - b0)) / (b1 - b0);
wand(vorn, [[b0, lo], [L, lo], [L, auf(L)], [b0, h[1][0]]]); wand(vorn, [[R, lo], [b1, lo], [b1, h[1][1]], [R, auf(R)]]);
wand(vorn, [[L, lo], [R, lo], [R, g.sill], [L, g.sill]]); if (Math.min(auf(L), auf(R)) > g.head) wand(vorn, [[L, g.head], [R, g.head], [R, auf(R)], [L, auf(L)]]);
for (const [t, i, dir] of [[b0, 0, -1], [b1, 1, 1]]) wand({ nrm: N3(dir, 0, 0), P: (v, y) => V(t, v, y) }, [[an, lo], [g.N, lo], [g.N, h[1][i]], [an, h[0][i]]]);
batch.poly(glatt(aus, zA, lo), [V(b0, an, lo), V(b1, an, lo), V(b1, g.N, lo), V(b0, g.N, lo)], [0, -1, 0]);
batch.poly(glatt(aus, zA, h[1][0]), [V(b0, an, h[0][0]), V(b1, an, h[0][1]), V(b1, g.N, h[1][1]), V(b0, g.N, h[1][0])], [0, 1, 0]);
}
if (g.spot) spot(batch, g, V, unten, steigt);
}

function bank(batch, g, V, N3, l0, r0, L, R, putz) {
const y = g.sill;
if (!bankWerk(g.bank)) { batch.poly(putz(), [V(l0, 0, y), V(r0, 0, y), V(R, g.D, y), V(L, g.D, y)], [0, 1, 0]); return; }
const key = `bank:${bankWerk(g.bank)}`; const { dick, vor, fase } = BANK; const Q = (t, n, h, v = n) => V(t, n, h, t * JE_CM, v * JE_CM);   // Maserung längs
batch.poly(key, [Q(l0, fase - vor, y), Q(r0, fase - vor, y), Q(r0, 0, y), Q(R, g.D, y), Q(L, g.D, y), Q(l0, 0, y)], [0, 1, 0]);
batch.poly(key, [Q(l0, -vor, y - fase), Q(r0, -vor, y - fase), Q(r0, fase - vor, y), Q(l0, fase - vor, y)], N3(0, -0.7, 0.7));
batch.poly(key, [Q(l0, -vor, y - dick, -vor - dick), Q(r0, -vor, y - dick, -vor - dick), Q(r0, -vor, y - fase), Q(l0, -vor, y - fase)], N3(0, -1, 0));
batch.poly(key, [Q(l0, -vor, y - dick), Q(r0, -vor, y - dick), Q(r0, 0.1, y - dick), Q(l0, 0.1, y - dick)], [0, -1, 0]);
for (const [t, dir] of [[l0, -1], [r0, 1]]) batch.poly(key, [[0.1, y - dick], [-vor, y - dick], [-vor, y - fase], [fase - vor, y], [0.1, y]].map(([n, h]) => V(t, n, h, n * JE_CM, h * JE_CM)), N3(dir, 0, 0));
}

function spot(batch, g, V, unten, steigt) {
const t = g.pos + g.W / 2; const n = g.D / 2; const kreis = (r, h) => Array.from({ length: 24 }, (_, i) => { const w = (i / 24) * 2 * Math.PI; const m = n + (r * Math.sin(w)) / Math.hypot(1, steigt); return V(t + r * Math.cos(w), m, obenBei(g, m) - h); });
const [weit, eng, tief] = [kreis(4.2, 0.35), kreis(3.1, 0.35), kreis(3.1, 0.1)]; const rundum = kreis(4.2, -0.05); const an = g.spot.on !== false;
for (let i = 0; i < 24; i++) { const j = (i + 1) % 24; batch.poly('#f4f3ef', [weit[i], weit[j], eng[j], eng[i]], unten); const w = ((i + 0.5) / 24) * 2 * Math.PI; const q = V(t + Math.cos(w), n + Math.sin(w), 0); const c = V(t, n, 0); batch.poly('#f4f3ef', [rundum[i], rundum[j], weit[j], weit[i]], [q.x - c.x, 0, q.z - c.z]); }
batch.poly(an ? `licht:${bodyColor(g.spot.kelvin)}` : '#d9d6ce', tief, unten);
}

export function trichterKoerper(g) {
const ecken = [[-1.5, g.pos - g.sl, g.pos + g.W + g.sr, g.hi], [g.N + 1.5, g.pos, g.pos + g.W, g.head]].flatMap(([n, a, b, h]) => [[a, g.sill], [b, g.sill], [b, h], [a, h]].map(([t, y]) => { const q = ort(g, t, n); return [q.x * M, (g.oz + y) * M, q.y * M]; }));
const c = [0, 1, 2].map((k) => ecken.reduce((s, e) => s + e[k], 0) / 8); const pos = [];
for (const f of [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [3, 2, 6, 7], [0, 3, 7, 4], [1, 2, 6, 5]]) {
const q = f.map((i) => ecken[i].map((v, k) => v - c[k])); const [u, v] = [1, 2].map((i) => q[i].map((w, k) => w - q[0][k])); const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
const m = [0, 1, 2].map((k) => q.reduce((s, e) => s + e[k], 0)); if (n[0] * m[0] + n[1] * m[1] + n[2] * m[2] < 0) q.reverse();   // von außen gesehen gegen den Uhrzeigersinn
pos.push(...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[3]);
}
return { pos, mitte: { x: c[0], y: c[1], z: c[2] } };
}
export function bankPunkt(derived, ray) {
let best = null; const o = ray.origin; const d = ray.direction;
for (const g of Object.values(derived.leibungen || {})) {
const s = lage(g, { x: o.x / M, y: o.z / M }); const a = aussen(g); const dn = d.x * a.x + d.z * a.y; if (s.n > 0 || dn <= 1e-4) continue;
const dt = d.x * g.ux + d.z * g.uy; const h = o.y / M - g.oz; const bei = (k) => ({ t: s.t + dt * k, n: s.n + dn * k, y: h + d.y * k }); const k0 = -s.n / dn; const e = bei(k0);
if (e.t < g.pos - g.sl || e.t > g.pos + g.W + g.sr || e.y < g.sill - 2 || e.y > g.hi || (best && best.far <= k0 * M)) continue;
const unten = d.y < -1e-4 ? bei((g.sill - h) / d.y) : null; const q = unten && unten.n > 0 && unten.n < g.D ? unten : bei((g.D * 0.55 - s.n) / dn);
best = { ...ort(g, clamp(q.t, g.pos - g.sl * 0.5, g.pos + g.W + g.sr * 0.5), clamp(q.n, 3, g.D)), far: k0 * M };
}
return best;
}
