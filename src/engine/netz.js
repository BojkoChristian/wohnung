import { ShapeUtils, Vector2 } from '../../vendor/three.core.js';
import { guss } from './guss.js';

const neu = () => ({ pos: [], nor: [], uv: [], idx: [] });
const ecke = (g, p, n, u = null, v = 0) => { g.pos.push(p[0], p[1], p[2]); g.nor.push(n[0], n[1], n[2]); g.uv.push(u ?? NaN, v); return g.pos.length / 3 - 1; };
const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const plus = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mal = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const punkt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const klemme = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function stellen(h, r, seg, fein) {
const s = [];
if (r > 0) for (let k = seg; k >= 0; k--) s.push(-h + r - r * Math.tan((Math.PI / 4) * (k / seg))); else s.push(-h);
const innen = h - r;
if (fein > 0) {
const zu = [];
if (innen > 2.5) zu.push(-innen + 1.2);
if (innen > 14) zu.push(-innen + 5);
const von = zu.length ? zu[zu.length - 1] : -innen; const n = Math.ceil((-2 * von) / fein);
for (let i = 1; i < n; i++) zu.push(von + (-2 * von * i) / n);
for (const v of [...zu]) if (v < -0.01) zu.push(-v);
s.push(...zu.sort((a, b) => a - b));
}
s.push(...s.filter((v) => v < 0 && v <= -innen + 0.001).map((v) => -v));
return [...new Set(s.map((v) => Math.round(v * 1e4) / 1e4))].sort((a, b) => a - b);
}
export function rundQuader(gr, r, seg = 1, fein = 40) {
const g = neu(); const half = gr.map((v) => v / 2); r = klemme(r, 0, Math.min(...half) * 0.98);
const klein = Math.max(...gr) < 8; const achsen = half.map((h) => stellen(h, r, seg, klein ? 0 : fein));
for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
const u = (a + 1) % 3; const v = (a + 2) % 3; const U = achsen[u]; const V = achsen[v]; const start = g.pos.length / 3;
for (const vv of V) for (const uu of U) {
const p = [0, 0, 0]; p[a] = s * half[a]; p[u] = uu; p[v] = vv;
let n = [0, 0, 0]; n[a] = s; let q = p;
if (r > 0) { const k = p.map((c, j) => klemme(c, -(half[j] - r), half[j] - r)); n = norm(minus(p, k)); q = plus(k, mal(n, r)); }
ecke(g, plus(q, half), n);
}
for (let j = 0; j + 1 < V.length; j++) for (let i = 0; i + 1 < U.length; i++) {
const A = start + j * U.length + i; const B = A + 1; const C = B + U.length; const D = A + U.length;
if (s > 0) g.idx.push(A, B, C, A, C, D); else g.idx.push(A, C, B, A, D, C);
}
g.seiten ||= []; g.seiten.push([start, g.pos.length / 3, a]);
}
return g;
}

const flaeche2 = (l) => l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
export function runden(punkte, n = 6) {
const out = [];
punkte.forEach((p, i) => {
const r = p[2] || 0; if (!(r > 0)) { out.push([p[0], p[1]]); return; }
const a = punkte[(i - 1 + punkte.length) % punkte.length]; const b = punkte[(i + 1) % punkte.length];
const va = [a[0] - p[0], a[1] - p[1]]; const vb = [b[0] - p[0], b[1] - p[1]]; const la = Math.hypot(...va) || 1; const lb = Math.hypot(...vb) || 1;
const w = Math.acos(klemme((va[0] * vb[0] + va[1] * vb[1]) / (la * lb), -1, 1)); const d = Math.min(r / Math.tan(w / 2 || 1), la * 0.5, lb * 0.5);
const A = [p[0] + (va[0] / la) * d, p[1] + (va[1] / la) * d]; const B = [p[0] + (vb[0] / lb) * d, p[1] + (vb[1] / lb) * d];
for (let k = 0; k <= n; k++) { const s = k / n; out.push([A[0] * (1 - s) ** 2 + p[0] * 2 * s * (1 - s) + B[0] * s * s, A[1] * (1 - s) ** 2 + p[1] * 2 * s * (1 - s) + B[1] * s * s]); }
});
return out.filter((p, i) => { const q = out[(i + 1) % out.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.02; });
}
export const ellipse = (b, h, n = 48) => Array.from({ length: n }, (_, i) => [b / 2 + (b / 2) * Math.cos((2 * Math.PI * i) / n), h / 2 + (h / 2) * Math.sin((2 * Math.PI * i) / n)]);

function kanten(l) {
const n = l.map((p, i) => { const q = l[(i + 1) % l.length]; const d = [q[0] - p[0], q[1] - p[1]]; const len = Math.hypot(...d) || 1; return [d[1] / len, -d[0] / len]; });
const gehrung = l.map((_, i) => { const a = n[(i - 1 + n.length) % n.length]; const b = n[i]; const k = Math.max(0.35, 1 + a[0] * b[0] + a[1] * b[1]); return [-(a[0] + b[0]) / k, -(a[1] + b[1]) / k]; });
return { n, gehrung };
}
const versetzt = (l, k, d) => l.map((p, i) => [p[0] + k.gehrung[i][0] * d, p[1] + k.gehrung[i][1] * d]);
const konvex = (l) => l.every((p, i) => { const a = l[(i - 1 + l.length) % l.length]; const b = l[(i + 1) % l.length]; return (p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0]) >= -1e-6; });

export function prisma(umriss, loecher, dicke, fase, fuss = false) {
const g = neu(); const f = Math.max(0, Math.min(fase, dicke * 0.4)); const lage = (u, w) => (fuss ? [w, u] : [u, w]);   // Stütze: Maserung läuft hinauf
const ringe = [umriss, ...loecher].map((l, i) => { const gegen = flaeche2(l) > 0; return (i === 0) === gegen ? l : [...l].reverse(); });   // außen gegen, Löcher im Uhrzeigersinn
const deckel = [];
for (const l of ringe) {
const k = kanten(l); const innen = f ? versetzt(l, k, f) : l; deckel.push({ l, k, innen });
const hart = (i) => { const a = k.n[(i - 1 + l.length) % l.length]; const b = k.n[i]; return a[0] * b[0] + a[1] * b[1] < 0.78; };   // ab etwa 38° scharf
const glatt = (i, kante) => { if (hart(i)) return [...k.n[kante], 0]; const a = k.n[(i - 1 + l.length) % l.length]; const b = k.n[i]; return norm([a[0] + b[0], a[1] + b[1], 0]); };
let lauf = 0;
for (let i = 0; i < l.length; i++) {
const j = (i + 1) % l.length; const len = Math.hypot(l[j][0] - l[i][0], l[j][1] - l[i][1]);
const n0 = glatt(i, i); const n1 = glatt(j, i);
const stufen = f ? [[innen, 0, [0, 0, -1]], [l, f, null], [l, dicke - f, null], [innen, dicke, [0, 0, 1]]] : [[l, 0, null], ...(fuss ? [1.2, 5, 16] : []).filter((w) => w < dicke - 1).map((w) => [l, w, null]), [l, dicke, null]];
const ids = stufen.map(([q, w, nn]) => [ecke(g, [q[i][0], q[i][1], w], nn || n0, ...lage(lauf, w)), ecke(g, [q[j][0], q[j][1], w], nn || n1, ...lage(lauf + len, w))]);
for (let s = 0; s + 1 < ids.length; s++) g.idx.push(ids[s][0], ids[s][1], ids[s + 1][1], ids[s][0], ids[s + 1][1], ids[s + 1][0]);
lauf += len;
}
}
const [aussen, ...rest] = deckel.map((d) => d.innen); let kern = aussen; let ring = null;
const bbox = (i) => Math.max(...aussen.map((p) => p[i])) - Math.min(...aussen.map((p) => p[i]));
if (!rest.length && konvex(aussen) && Math.min(bbox(0), bbox(1)) > 9) { kern = versetzt(aussen, kanten(aussen), 3); ring = aussen; }
const V = (l) => l.map((p) => new Vector2(p[0], p[1]));
const kontur = V(kern); const hohl = rest.map(V); const tris = ShapeUtils.triangulateShape(kontur, hohl); const alle = [...kern, ...rest.flat()];
for (const [w, nn] of [[dicke, 1], [0, -1]]) {
const setze = (p) => ecke(g, [p[0], p[1], w], [0, 0, nn]);
const ids = alle.map(setze);
const dreieck = (a, b, c) => { const pos = (i) => [g.pos[i * 3], g.pos[i * 3 + 1]]; const [A, B, C] = [a, b, c].map(pos); const s = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]); if (s * nn > 0) g.idx.push(a, b, c); else g.idx.push(a, c, b); };
for (const [a, b, c] of tris) dreieck(ids[a], ids[b], ids[c]);
if (ring) { const r = ring.map(setze); for (let i = 0; i < ring.length; i++) { const j = (i + 1) % ring.length; dreieck(r[i], r[j], ids[j]); dreieck(r[i], ids[j], ids[i]); } }
}
return g;
}

export function drehen(profil, seg = 32, sx = 1, sz = 1) {
const g = neu(); const m = profil.length - 1;
const seite = Array.from({ length: m }, (_, i) => { const dr = profil[i + 1][0] - profil[i][0]; const dy = profil[i + 1][1] - profil[i][1]; const l = Math.hypot(dr, dy) || 1; return [dy / l, -dr / l]; });
const zu = Math.hypot(profil[0][0] - profil[m][0], profil[0][1] - profil[m][1]) < 1e-6;
const nachbar = (i, d) => seite[i + d] || (zu ? seite[(i + d + m) % m] : null);
const weich = (a, b) => (b && a[0] * b[0] + a[1] * b[1] > 0.7 ? norm([a[0] + b[0], a[1] + b[1], 0]).slice(0, 2) : a);
const rm = Math.max(...profil.map((p) => Math.abs(p[0]))); let lauf = 0;
for (let i = 0; i < m; i++) {
const len = Math.hypot(profil[i + 1][0] - profil[i][0], profil[i + 1][1] - profil[i][1]); if (len < 1e-6) continue;
const enden = [[profil[i], weich(seite[i], nachbar(i, -1)), lauf], [profil[i + 1], weich(seite[i], nachbar(i, 1)), lauf + len]]; lauf += len;
const ids = enden.map(([[r, y], n, u]) => Array.from({ length: seg + 1 }, (_, j) => {
const w = (2 * Math.PI * j) / seg; const c = Math.cos(w); const s = Math.sin(w);
return ecke(g, [r * c * sx, y, r * s * sz], norm([(n[0] * c) / sx, n[1], (n[0] * s) / sz]), u, w * rm);
}));
for (let j = 0; j < seg; j++) {
const A = ids[0][j]; const B = ids[1][j]; const C = ids[1][j + 1]; const D = ids[0][j + 1];
if (profil[i + 1][0] > 1e-6) g.idx.push(A, B, C);
if (profil[i][0] > 1e-6) g.idx.push(A, C, D);
}
}
return g;
}

function weich(weg, radien, bogen, zu) {
if (!(bogen > 0)) return [weg, radien];
const P = []; const R = []; const m = weg.length;
weg.forEach((p, i) => {
if (!zu && (i === 0 || i === m - 1)) { P.push(p); R.push(radien[i]); return; }
const a = minus(weg[(i - 1 + m) % m], p); const b = minus(weg[(i + 1) % m], p); const la = Math.hypot(...a); const lb = Math.hypot(...b);
const w = Math.acos(klemme(punkt(a, b) / (la * lb || 1), -1, 1));
if (w > Math.PI - 0.05) { P.push(p); R.push(radien[i]); return; }
const d = Math.min(bogen / Math.tan(w / 2 || 1), la * 0.49, lb * 0.49); const A = plus(p, mal(a, d / la)); const B = plus(p, mal(b, d / lb));
for (let k = 0; k <= 6; k++) { const s = k / 6; P.push(plus(plus(mal(A, (1 - s) ** 2), mal(p, 2 * s * (1 - s))), mal(B, s * s))); R.push(radien[i]); }
});
return [P, R];
}
export function rohr(weg0, r, { ecken = 0, zu = false, kantig = false } = {}) {
const g = neu(); const radien0 = Array.isArray(r) ? weg0.map((_, i) => r[Math.min(i, r.length - 1)]) : weg0.map(() => r);
const [weg, radien] = weich(weg0, radien0, ecken, zu); const m = weg.length; const rmax = Math.max(...radien);
const n = kantig ? 4 : rmax < 0.8 ? 8 : 14;
const abschnitte = zu ? m : m - 1;
const d = Array.from({ length: abschnitte }, (_, i) => norm(minus(weg[(i + 1) % m], weg[i])));
let N = norm(kreuz(d[0], Math.abs(d[0][1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
if (kantig && Math.abs(d[0][1]) > 0.9) N = [1, 0, 0];
const mit = (v, a, b) => { const k = kreuz(a, b); const s = Math.hypot(...k); if (s < 1e-6) return norm(minus(v, mal(b, punkt(v, b)))); const u = mal(k, 1 / s); const c = punkt(a, b); return norm(plus(plus(mal(v, c), mal(kreuz(u, v), s)), mal(u, punkt(u, v) * (1 - c)))); };
const Ns = d.map((t, i) => (N = i ? mit(N, d[i - 1], t) : N));
let dreh = 0;   // geschlossener Ring: Restverdrehung auf alle Abschnitte verteilen
if (zu) { const z = mit(Ns[abschnitte - 1], d[abschnitte - 1], d[0]); dreh = Math.atan2(punkt(kreuz(Ns[0], z), d[0]), punkt(Ns[0], z)); }
const rahmen = []; let lauf = 0;
for (let i = 0; i < m; i++) {
const s = zu || i > 0 ? (i - 1 + abschnitte) % abschnitte : 0; const s2 = zu || i < abschnitte ? i % abschnitte : abschnitte - 1;
const t = d[s]; const schnitt = norm(plus(d[s], d[s2])); const B = kreuz(t, Ns[s]);
if (i) lauf += Math.hypot(...minus(weg[i], weg[i - 1]));
const k = zu ? (-dreh * (i || m)) / m : 0;
rahmen.push({ p: weg[i], t, hart: punkt(d[s], d[s2]) < 0.77, schnitt: punkt(t, schnitt) > 0.3 ? schnitt : t, N: plus(mal(Ns[s], Math.cos(k)), mal(B, Math.sin(k))), B: minus(mal(B, Math.cos(k)), mal(Ns[s], Math.sin(k))), r: radien[i], u: lauf });
}
const schluss = zu ? lauf + Math.hypot(...minus(weg[0], weg[m - 1])) : lauf;
const richt = (f, w) => plus(mal(f.N, Math.cos(w)), mal(f.B, Math.sin(w)));
const am = (f, w, r) => { const v = mal(richt(f, w), r); return plus(f.p, minus(v, mal(f.t, punkt(v, f.schnitt) / punkt(f.t, f.schnitt)))); };
const winkel = (j) => (kantig ? Math.PI / 4 : 0) + (2 * Math.PI * j) / n; const R = kantig ? Math.SQRT2 : 1;
const seiten = kantig ? Array.from({ length: n }, (_, j) => [[winkel(j), winkel(j) + Math.PI / 4], [winkel(j + 1), winkel(j) + Math.PI / 4], j]) : null;
for (let i = 0; i < abschnitte; i++) {
const eigen = { N: Ns[i], B: kreuz(d[i], Ns[i]) }; const normal = (f, w) => richt(f.hart ? eigen : f, w);
const a = rahmen[i]; const b = rahmen[(i + 1) % m]; const ub = i + 1 < m ? b.u : schluss;
const paare = kantig ? seiten : [[null, null, -1]];
if (kantig) {
for (const [[w0, nw], [w1], j] of paare) {
const ids = [[a, a.u], [b, ub]].map(([f, u]) => [w0, w1].map((w, k) => ecke(g, am(f, w, f.r * R), normal(f, nw), u, (j + k) * f.r * 2)));
g.idx.push(ids[0][0], ids[0][1], ids[1][1], ids[0][0], ids[1][1], ids[1][0]);
}
} else {
const ids = [[a, a.u], [b, ub]].map(([f, u]) => Array.from({ length: n + 1 }, (_, j) => ecke(g, am(f, winkel(j), f.r), normal(f, winkel(j)), u, winkel(j) * rmax)));
for (let j = 0; j < n; j++) g.idx.push(ids[0][j], ids[0][j + 1], ids[1][j + 1], ids[0][j], ids[1][j + 1], ids[1][j]);
}
}
if (!zu) for (const [f, s] of [[rahmen[0], -1], [rahmen[m - 1], 1]]) {
const nn = mal(f.t, s); const mitte = ecke(g, f.p, nn, 0, 0);
const rand = Array.from({ length: n }, (_, j) => ecke(g, am(f, winkel(j), f.r * R), nn, Math.cos(winkel(j)) * f.r, Math.sin(winkel(j)) * f.r));
for (let j = 0; j < n; j++) { if (s > 0) g.idx.push(mitte, rand[j], rand[(j + 1) % n]); else g.idx.push(mitte, rand[(j + 1) % n], rand[j]); }
}
return g;
}

export function kugel([a, b, c], seg = 32) {
const g = neu(); const R = Math.max(10, seg / 2); const h = [a / 2, b / 2, c / 2];
for (let j = 0; j <= R; j++) for (let i = 0; i <= seg; i++) {
const t = (j / R) * Math.PI; const w = (i / seg) * Math.PI * 2; const e = [Math.sin(t) * Math.cos(w), Math.cos(t), Math.sin(t) * Math.sin(w)];
ecke(g, [h[0] * (1 + e[0]), h[1] * (1 + e[1]), h[2] * (1 + e[2])], norm([e[0] / h[0], e[1] / h[1], e[2] / h[2]]), w * h[0], t * h[1]);
}
for (let j = 0; j < R; j++) for (let i = 0; i < seg; i++) { const A = j * (seg + 1) + i; const B = A + seg + 1; if (j) g.idx.push(A, A + 1, B + 1); if (j < R - 1) g.idx.push(A, B + 1, B); }
return g;
}

function glaetten(g) {   // Normalen aus den Dreiecken, an gleichen Orten gemeinsam
const key = (i) => `${g.pos[i * 3].toFixed(3)},${g.pos[i * 3 + 1].toFixed(3)},${g.pos[i * 3 + 2].toFixed(3)}`;
const summe = new Map(); const P = (i) => [g.pos[i * 3], g.pos[i * 3 + 1], g.pos[i * 3 + 2]];
for (let k = 0; k < g.idx.length; k += 3) {
const [a, b, c] = g.idx.slice(k, k + 3); const n = kreuz(minus(P(b), P(a)), minus(P(c), P(a)));
for (const i of [a, b, c]) { const s = summe.get(key(i)); if (s) { s[0] += n[0]; s[1] += n[1]; s[2] += n[2]; } else summe.set(key(i), [...n]); }
}
for (let i = 0; i < g.pos.length / 3; i++) { const s = summe.get(key(i)); if (s) { const n = norm(s); g.nor[i * 3] = n[0]; g.nor[i * 3 + 1] = n[1]; g.nor[i * 3 + 2] = n[2]; } }
return g;
}
export function polster(gr, rund, bauch, keder) {
const r = klemme(rund, 0.3, Math.min(...gr) * 0.48);
const duenn = Math.min(...gr) < 8;   // dünne Teile (Kleider, Stapel) brauchen weniger Dreiecke
const g = rundQuader(gr, r, duenn || r < 2.5 ? 2 : 4, duenn ? 30 : 8);
const half = gr.map((v) => v / 2);
if (bauch > 0) {
for (let i = 0; i < g.pos.length; i += 3) {
const q = [0, 1, 2].map((k) => klemme((g.pos[i + k] - half[k]) / half[k], -1, 1));
for (let k = 0; k < 3; k++) {
const u = (k + 1) % 3; const v = (k + 2) % 3; const staerke = k === 1 ? (q[1] < 0 ? 0 : 1) : 0.45;   // oben voll, unten liegt es auf
g.pos[i + k] += Math.sign(q[k]) * Math.abs(q[k]) ** 3 * bauch * staerke * Math.max(0, 1 - q[u] ** 2) * Math.max(0, 1 - q[v] ** 2);
}
}
glaetten(g);
}
if (keder) {
const a = gr.indexOf(Math.min(...gr)); const u = (a + 1) % 3; const v = (a + 2) % 3; const ein = r * 0.29; const rr = r * 0.75;
for (const s of [-1, 1]) {
const weg = [[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([su, sv]) => {
const c = [su * (half[u] - ein - rr), sv * (half[v] - ein - rr)];
const bogen = Array.from({ length: 7 }, (_, k) => { const w = (k / 6) * (Math.PI / 2); return [Math.cos(w), Math.sin(w)]; });
const punkte = su * sv > 0 ? bogen : bogen.reverse();
return punkte.map(([cu, cv]) => { const p = [0, 0, 0]; p[a] = half[a] + s * (half[a] - ein); p[u] = half[u] + c[0] + su * cu * rr; p[v] = half[v] + c[1] + sv * cv * rr; return p; });
});
anhaengen(g, rohr(weg, Math.min(0.45, r * 0.2), { zu: true }));
}
g.seiten = null;
}
return g;
}
export function anhaengen(g, h) {
const b = g.pos.length / 3; g.pos.push(...h.pos); g.nor.push(...h.nor); g.uv.push(...h.uv); for (const i of h.idx) g.idx.push(b + i); return g;
}

const ECKEN = 4;
function reihe9(q) {
if (q.spitze) { const [x, y, z] = q.spitze; return [x, x, y, z, z, 0, 0, 0, 0, 0, 0, 0, 0]; }
const hb = (q.x[1] - q.x[0]) / 2; const ht = (q.z[1] - q.z[0]) / 2;
const r = q.oval ? Array(ECKEN).fill([hb, ht]) : q.r.map((v) => { const m = klemme(v, 0, Math.max(0, Math.min(hb, ht))); return [m, m]; });
return [q.x[0], q.x[1], q.y, q.z[0], q.z[1], ...r.flat()];
}
const eingerueckt = (v, d, dy = 0) => [v[0] + d, v[1] - d, v[2] + dy, v[3] + d, v[4] - d, ...v.slice(5).map((r) => Math.max(0, r - d))];
const mittelpunkt = (v, y = v[2]) => { const x = (v[0] + v[1]) / 2; const z = (v[3] + v[4]) / 2; return [x, x, y, z, z, 0, 0, 0, 0, 0, 0, 0, 0]; };

function folge(p) {
let ringe = p.ringe.map((q) => ({ v: reihe9(q), weich: q.weich, kante: q.kante, spitze: !!q.spitze }));
const zu = p.zu ?? p.wand > 0;
if (p.wand > 0) {
const aussen = ringe.filter((q) => !q.spitze);
const innen = [...aussen].reverse().map((q, i) => ({ ...q, v: eingerueckt(q.v, p.wand, zu && i === aussen.length - 1 ? p.wand : 0) }));
ringe = [...aussen, ...innen];
if (zu) ringe = [{ v: mittelpunkt(aussen[0].v), spitze: true }, ...ringe, { v: mittelpunkt(innen[innen.length - 1].v), spitze: true }];
else ringe.push({ ...aussen[0] });   // unten offen: Rand zwischen innen und außen
} else if (zu) {
if (!ringe[0].spitze) ringe.unshift({ v: mittelpunkt(ringe[0].v), spitze: true });
if (!ringe[ringe.length - 1].spitze) ringe.push({ v: mittelpunkt(ringe[ringe.length - 1].v), spitze: true });
}
return ringe;
}

function profilreihen(ringe, fein) {
const seiten = [0, 1, 3, 4];
const weite = (a, b) => Math.hypot(b[2] - a[2], Math.max(...seiten.map((k) => Math.abs(b[k] - a[k]))));
const lauf = [0]; for (let i = 1; i < ringe.length; i++) lauf.push(lauf[i - 1] + Math.max(0.01, weite(ringe[i - 1].v, ringe[i].v)));
const rundung = ringe.map((q, i) => {
if (!(q.kante > 0) || i === 0 || i === ringe.length - 1) return null;
const zu = (nachbar) => {
const n = ringe[nachbar].v; const halb = ringe[nachbar].kante > 0 ? 0.5 : 0.95;
const out = [...q.v];
for (const k of seiten) { const l = Math.hypot(n[k] - q.v[k], n[2] - q.v[2]); if (l > 1e-6) out[k] += (n[k] - q.v[k]) * Math.min(halb, q.kante / l); }
const l = weite(q.v, n); if (l > 1e-6) out[2] += (n[2] - q.v[2]) * Math.min(halb, q.kante / l);
return out;
};
return { vor: zu(i - 1), nach: zu(i + 1) };
});
const tangente = (i, k) => {
const a = Math.max(0, i - 1); const b = Math.min(ringe.length - 1, i + 1);
return (ringe[b].v[k] - ringe[a].v[k]) / (lauf[b] - lauf[a]);
};
const out = [];
const dazu = (v) => { const l = out[out.length - 1]; if (!l || v.some((x, k) => Math.abs(x - l[k]) > 1e-4)) out.push(v); };
for (let i = 0; i < ringe.length; i++) {
const r = rundung[i];
if (!r) dazu(ringe[i].v);
else for (let s = 0; s <= 6; s++) { const t = s / 6; dazu(ringe[i].v.map((v, k) => r.vor[k] * (1 - t) ** 2 + v * 2 * t * (1 - t) + r.nach[k] * t * t)); }
if (i + 1 === ringe.length) break;
const a = ringe[i]; const b = ringe[i + 1];
const A = r ? r.nach : a.v; const B = rundung[i + 1] ? rundung[i + 1].vor : b.v;
const l = weite(A, B); const h = lauf[i + 1] - lauf[i];
if (a.weich || b.weich) {
const n = klemme(Math.ceil(l / fein), 2, 16);
for (let s = 1; s < n; s++) {
const t = s / n; const t2 = t * t; const t3 = t2 * t;
dazu(A.map((v, k) => {
const sek = (b.v[k] - a.v[k]) / h; const m0 = a.weich ? tangente(i, k) : sek; const m1 = b.weich ? tangente(i + 1, k) : sek;
return (2 * t3 - 3 * t2 + 1) * v + (t3 - 2 * t2 + t) * h * m0 + (-2 * t3 + 3 * t2) * B[k] + (t3 - t2) * h * m1;
}));
}
} else if (l > 14) {   // lange gerade Flächen: Linien nahe den Kanten für die Verdeckung
for (const s of [1.2, 5, l - 5, l - 1.2]) dazu(A.map((v, k) => v + (B[k] - v) * (s / l)));
}
dazu(B);
}
return out;
}

function querschnitt(v, n) {
const [x0, x1, y, z0, z1] = v; const out = [];
for (let e = 0; e < ECKEN; e++) {
const rx = v[5 + e * 2]; const rz = v[6 + e * 2];
const cx = e === 0 || e === 3 ? x0 + rx : x1 - rx; const cz = e < 2 ? z0 + rz : z1 - rz;
for (let k = 0; k <= n; k++) { const w = Math.PI + (Math.PI / 2) * (e + k / n); out.push([cx + rx * Math.cos(w), y, cz + rz * Math.sin(w)]); }
}
return out;
}

function mitKnicken(P, U, dreiecke) {
const g = neu(); const ort = P.map((p) => `${p[0].toFixed(3)},${p[1].toFixed(3)},${p[2].toFixed(3)}`);
const flaechen = []; const amOrt = new Map();
for (const d of dreiecke) {
const n = kreuz(minus(P[d[1]], P[d[0]]), minus(P[d[2]], P[d[0]])); const l = Math.hypot(...n); if (l < 1e-5) continue;
const f = { d, n, e: mal(n, 1 / l) }; flaechen.push(f);
for (const i of d) { let s = amOrt.get(ort[i]); if (!s) amOrt.set(ort[i], (s = [])); s.push(f); }
}
const schon = new Map();
for (const f of flaechen) for (const i of f.d) {
let s = [0, 0, 0]; for (const q of amOrt.get(ort[i])) if (punkt(q.e, f.e) > 0.82) s = plus(s, q.n);
const n = norm(s); const key = `${i},${n[0].toFixed(2)},${n[1].toFixed(2)},${n[2].toFixed(2)}`;
let j = schon.get(key); if (j === undefined) schon.set(key, (j = ecke(g, P[i], n, U[i][0], U[i][1])));
g.idx.push(j);
}
return g;
}

export function schale(p) {
const reihen = profilreihen(folge(p), p.fein || 2.5);
const rmax = Math.max(0, ...reihen.flatMap((v) => v.slice(5)));
const n = klemme(Math.round(rmax * 0.8), 5, 24); const N = ECKEN * (n + 1);
const P = []; const U = []; const laengs = new Array(N).fill(0); let vorher = null;
for (const v of reihen) {
const q = querschnitt(v, n); let um = 0;
q.forEach((pt, i) => {
if (i) um += Math.hypot(...minus(pt, q[i - 1]));
if (vorher) laengs[i] += Math.hypot(...minus(pt, vorher[i]));
P.push(pt); U.push([um, laengs[i]]);
});
vorher = q;
}
const tris = [];
for (let j = 0; j + 1 < reihen.length; j++) for (let i = 0; i < N; i++) {
const A = j * N + i; const D = j * N + ((i + 1) % N); const B = A + N; const C = D + N;
tris.push([A, B, C], [A, C, D]);
}
const g = mitKnicken(P, U, tris);
const unten = Math.min(...reihen.map((v) => v[2])); const oben = Math.max(...reihen.map((v) => v[2]));
const mitte = reihen.reduce((s, v) => (v[2] >= oben - 0.01 ? v : s), reihen[0]); const mx = (mitte[0] + mitte[1]) / 2; const mz = (mitte[3] + mitte[4]) / 2;
g.eigen = Array.from({ length: g.pos.length / 3 }, (_, i) => {
const [x, y, z] = g.pos.slice(i * 3, i * 3 + 3); const [nx, ny, nz] = g.nor.slice(i * 3, i * 3 + 3);
const tief = (oben - y) / Math.max(1, oben - unten);
const innen = nx * (mx - x) + nz * (mz - z) > 0.05 * Math.hypot(mx - x, mz - z) || (ny > 0.7 && tief > 0.08);
return innen && ny > -0.5 ? 1 - 0.2 * Math.max(0, tief) ** 0.6 : 1;
});
return g;
}

function tauschen(g, i, j) {   // zwei Achsen vertauschen (Spiegelung): Dreiecke umdrehen
for (const l of [g.pos, g.nor]) for (let k = 0; k < l.length; k += 3) { const t = l[k + i]; l[k + i] = l[k + j]; l[k + j] = t; }
umdrehen(g);
}
function umdrehen(g) { for (let k = 0; k < g.idx.length; k += 3) { const t = g.idx[k + 1]; g.idx[k + 1] = g.idx[k + 2]; g.idx[k + 2] = t; } }
const schieben = (g, v) => { for (let k = 0; k < g.pos.length; k += 3) { g.pos[k] += v[0]; g.pos[k + 1] += v[1]; g.pos[k + 2] += v[2]; } return g; };

function lokal(teil, gr) {
const [b, h, t] = gr; const p = teil.p;
switch (teil.form) {
case 'quader': return p.rund > 0.6 ? rundQuader(gr, p.rund, 3) : rundQuader(gr, p.rund ?? p.fase, 1);
case 'polster': return polster(gr, p.rund, p.bauch, p.keder);
case 'kugel': return kugel(gr);
case 'rohr': return rohr(p.weg, p.r, p);
case 'schale': return schale(p);
case 'guss': return guss(p);
case 'dreh': return schieben(drehen(p.profil, 40), [b / 2, 0, t / 2]);
case 'zylinder': {
const a = { x: 0, y: 1, z: 2 }[p.achse] ?? 1; const L = gr[a]; const [u, v] = [0, 1, 2].filter((i) => i !== a);
const R = Math.min(gr[u], gr[v]) / 2; const rt = R * p.oben; const f = Math.max(0, Math.min(p.fase, L * 0.45, R * 0.9, p.oben ? rt * 0.9 : R));
const profil = f ? [[0, 0], [R - f, 0], [R, f], [rt > f ? rt : 0, L - f], ...(rt > f ? [[rt - f, L], [0, L]] : [[0, L]])] : [[0, 0], [R, 0], [rt, L], [0, L]];
const seg = R < 2 ? 16 : R < 12 ? 32 : 48;
const s = [u, v].map((i) => gr[i] / 2 / R);
const g = a === 1 ? drehen(profil, seg, s[0], s[1]) : a === 0 ? drehen(profil, seg, gr[1] / 2 / R, gr[2] / 2 / R) : drehen(profil, seg, gr[0] / 2 / R, gr[1] / 2 / R);
if (a === 0) tauschen(g, 0, 1); else if (a === 2) tauschen(g, 1, 2);
const mitte = [b / 2, h / 2, t / 2]; mitte[a] = 0;
return schieben(g, mitte);
}
case 'platte': {
const e = p.ebene; const [iu, iv, iw] = e === 'xy' ? [0, 1, 2] : e === 'xz' ? [0, 2, 1] : [2, 1, 0];
const B = gr[iu]; const H = gr[iv];
const form = (l) => (l === 'ellipse' ? ellipse(B, H) : runden(l));
const umriss = p.ellipse ? ellipse(B, H) : p.umriss ? form(p.umriss) : p.rund > 0 ? runden([[0, 0, p.rund], [B, 0, p.rund], [B, H, p.rund], [0, H, p.rund]], 8) : [[0, 0], [B, 0], [B, H], [0, H]];
const g = prisma(umriss, (p.loecher || []).map(form), gr[iw], p.fase, p.fuss);
if (e === 'xz') tauschen(g, 1, 2); else if (e === 'yz') tauschen(g, 0, 2);
return g;
}
default: return neu();
}
}

const drehmatrix = ([x, y, z]) => (v) => {
const d = Math.PI / 180; let [a, b, c] = v;
[b, c] = [b * Math.cos(x * d) - c * Math.sin(x * d), b * Math.sin(x * d) + c * Math.cos(x * d)];
[a, c] = [a * Math.cos(y * d) + c * Math.sin(y * d), -a * Math.sin(y * d) + c * Math.cos(y * d)];
[a, b] = [a * Math.cos(z * d) - b * Math.sin(z * d), a * Math.sin(z * d) + b * Math.cos(z * d)];
return [a, b, c];
};

export function richtung(teil, v) {
const [sx, sz] = teil.sp; return teil.dreh.reduce((q, d) => drehmatrix(d.w)(q), [sx ? -v[0] : v[0], v[1], sz ? -v[2] : v[2]]);
}

export function netz(teil, saat = 0) {
const [x0, y0, z0, x1, y1, z1] = teil.box; const gr = [x1 - x0, y1 - y0, z1 - z0];
const g = lokal(teil, gr); const n = g.pos.length / 3;
const faser = teil.maser ? 'xyz'.indexOf(teil.maser) : gr.indexOf(Math.max(...gr));
const du = teil.durch ? 0 : ((saat * 0.6180339) % 1) * 200; const dv = teil.durch ? 0 : ((saat * 0.4142135) % 1) * 100;
const ab = teil.durch ? [x0, y0, z0] : [0, 0, 0];
const achseVon = new Int8Array(n).fill(-1);
const hirn = teil.form === 'polster' || teil.form === 'kugel' ? 1 : 0.4;   // Hirnholz an den Stirnseiten: enger gelegt; Stoff bleibt gleich
for (const [a, b, achse] of g.seiten || []) achseVon.fill(achse, a, b);
const dick = teil.ganz ? gr.indexOf(Math.min(...gr)) : -1;
for (let i = 0; i < n; i++) {
if (teil.ganz) {   // Bild auf Platte: einmal über die größte Fläche, 100 = ganze Bildbreite bzw. -höhe (Kachel 1 m). Liegend: oben im Bild ist hinten.
const [x, y, z] = [0, 1, 2].map((k) => g.pos[i * 3 + k] / gr[k]);
g.uv[i * 2] = 100 * (dick === 0 ? 1 - z : x); g.uv[i * 2 + 1] = 100 * (dick === 1 ? z : 1 - y);
continue;
}
let u = g.uv[i * 2]; let v = g.uv[i * 2 + 1];
if (Number.isNaN(u)) {
let a = achseVon[i];
if (a < 0) { const q = [0, 1, 2].map((k) => Math.abs(g.nor[i * 3 + k])); a = q.indexOf(Math.max(...q)); }
const quer = [0, 1, 2].filter((k) => k !== a && k !== faser);
const at = (k) => g.pos[i * 3 + k] + ab[k];
if (a === faser) { const [p, q] = [0, 1, 2].filter((k) => k !== a); u = at(q) * hirn; v = at(p); } else { u = at(faser); v = at(quer[0]); }
}
g.uv[i * 2] = u + du; g.uv[i * 2 + 1] = v + dv;
}
const [sx, sz] = teil.sp;
if (sx) { for (let k = 0; k < g.pos.length; k += 3) { g.pos[k] = gr[0] - g.pos[k]; g.nor[k] = -g.nor[k]; } umdrehen(g); }
if (sz) { for (let k = 0; k < g.pos.length; k += 3) { g.pos[k + 2] = gr[2] - g.pos[k + 2]; g.nor[k + 2] = -g.nor[k + 2]; } umdrehen(g); }
schieben(g, [x0, y0, z0]);
for (const d of teil.dreh) {
const m = drehmatrix(d.w);
for (let k = 0; k < g.pos.length; k += 3) {
const p = plus(m(minus(g.pos.slice(k, k + 3), d.um)), d.um); const nn = m(g.nor.slice(k, k + 3));
for (let j = 0; j < 3; j++) { g.pos[k + j] = p[j]; g.nor[k + j] = nn[j]; }
}
}
if (teil.form === 'rohr' && teil.p.weg.every((q) => y0 + q[1] >= -0.01)) for (let k = 1; k < g.pos.length; k += 3) if (g.pos[k] < 0) g.pos[k] = 0;   // schräge Beine stehen flach auf
delete g.seiten;
return g;
}

export function umfang(g) {
const out = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
for (let i = 0; i < g.pos.length; i += 3) for (let k = 0; k < 3; k++) { out[k] = Math.min(out[k], g.pos[i + k]); out[k + 3] = Math.max(out[k + 3], g.pos[i + k]); }
return out;
}
