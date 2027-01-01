import { clamp, dist, lineIntersect, pointInPoly } from './geom2d.js';
import { roomAt, ceilingAt, wallZ } from './rooms.js';
import { kelvinToRgb } from './lighting.js';
import { mtv } from './collision.js';
import { skyPose, skyCorners, skyRoom } from './skylights.js';

export const STRIP_NAME = 'Lichtband (Decke)';
export const STRIP = { w: 3.5, lm: 1200, kelvin: 4000 };
export const STRIP_W = [2, 10];
export const STRIP_LM = [100, 5000];
export const LEG_MIN = 10;       // cm: kürzester Schenkel, außen gemessen
export const STEP = 5;           // cm: Abstände zur Wand rasten auf volle 5 cm
const LM_PER_W = 100;            // übliche LED-Bänder, für die geschätzte Leistung
const TOL = 0.2;                 // cm: so viel darf ein bündiges Band überstehen
const r2 = (v) => Math.round(v * 100) / 100 + 0;
const at = (P, u, t) => ({ x: P.x + u.x * t, y: P.y + u.y * t });
const left = (u) => ({ x: -u.y, y: u.x });
const dot = (a, b) => a.x * b.x + a.y * b.y;
const clone = (s) => ({ ...s, pts: s.pts.map((q) => ({ ...q })) });
const round = (s) => { for (const q of s.pts) { q.x = r2(q.x); q.y = r2(q.y); } return s; };

export function addStrip(p, pts, props = {}) {
const id = `b${++p.seq}`;
p.strips[id] = round({ id, pts: pts.map(({ x, y }) => ({ x, y })), ...STRIP, ...props });
return id;
}
export function cleanStrips(list) {
return Object.fromEntries(Object.entries(list && typeof list === 'object' ? list : {}).filter(([, s]) => Array.isArray(s?.pts) && s.pts.length > 1 && s.pts.every((q) => Number.isFinite(q?.x) && Number.isFinite(q?.y)))
.map(([id, s]) => [id, { ...s, id, w: Number(s.w) > 0 ? s.w : STRIP.w, lm: Number(s.lm) > 0 ? s.lm : STRIP.lm, kelvin: Number(s.kelvin) > 0 ? s.kelvin : STRIP.kelvin }]));
}

export function legs(s) {
const n = s.pts.length; const out = [];
for (let i = 0; i < (s.closed ? n : n - 1); i++) { const A = s.pts[i]; const B = s.pts[(i + 1) % n]; const len = dist(A, B) || 1e-6; out.push({ i, j: (i + 1) % n, A, B, len, u: { x: (B.x - A.x) / len, y: (B.y - A.y) / len } }); }
return out;
}
export const legLen = (s, i) => legs(s)[i].len + s.w;
export const stripLen = (s) => legs(s).reduce((t, l) => t + l.len + s.w, 0);
const litLen = (s) => legs(s).reduce((t, l) => t + l.len, s.closed ? 0 : s.w);
export const stripLumen = (s) => (s.lm * litLen(s)) / 100;
export const stripWatt = (s) => stripLumen(s) / LM_PER_W;

export function stripQuads(s, grow = 0) {
const h = s.w / 2 + grow; const ls = legs(s); const n = ls.length;
const corner = (a, b, side) => {   // gemeinsamer Punkt der Kanten zweier Schenkel; sehr spitze Ecken bleiben stumpf
const na = left(a.u); const nb = left(b.u); const c = 1 + dot(na, nb); if (c < 0.15) return null;
const k = (h * side) / c; return { x: b.A.x + (na.x + nb.x) * k, y: b.A.y + (na.y + nb.y) * k };
};
return ls.map((l, i) => {
const m = left(l.u); const prev = i ? ls[i - 1] : s.closed ? ls[n - 1] : null; const next = i < n - 1 ? ls[i + 1] : s.closed ? ls[0] : null;
const a = (side) => (prev && corner(prev, l, side)) || at(at(l.A, m, h * side), l.u, prev ? 0 : -h); const b = (side) => (next && corner(l, next, side)) || at(at(l.B, m, h * side), l.u, next ? 0 : h);
return [a(1), b(1), b(-1), a(-1)];
});
}
export function stripDist(s, P) {
return Math.min(...legs(s).map((l) => { const t = clamp(dot({ x: P.x - l.A.x, y: P.y - l.A.y }, l.u), 0, l.len); return dist(P, at(l.A, l.u, t)); }));
}

const spaces = new WeakMap();
function spaceOf(p, derived) {
if (spaces.has(derived)) return spaces.get(derived);
const open = Object.values(derived.rooms).map((d) => d.inner); const solid = [];
for (const w of Object.values(p.walls)) {
const { L, R } = derived.wallSides[w.id] || {}; const free = derived.freeWalls?.[w.id]; if (w.hidden || !((L && R) || free)) continue;
const A = p.nodes[w.a]; const B = p.nodes[w.b]; const len = dist(A, B) || 1; const n = { x: (-(B.y - A.y) / len) * (w.thick / 2), y: ((B.x - A.x) / len) * (w.thick / 2) };
const M = { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 }; const under = w.height > 0 && [L, R, free].every((r) => !r || wallZ(derived, w).open + w.height < ceilingAt(derived, r, M.x, M.y) - 1);
const box = [{ x: A.x + n.x, y: A.y + n.y }, { x: B.x + n.x, y: B.y + n.y }, { x: B.x - n.x, y: B.y - n.y }, { x: A.x - n.x, y: A.y - n.y }];
if (free) { if (!under) solid.push(box); } else if (under) open.push(box);
}
const s = { open, solid }; spaces.set(derived, s); return s;
}
const within = (sp, P) => sp.open.some((q) => pointInPoly(P, q)) && !sp.solid.some((q) => pointInPoly(P, q));
function ahead(sp, P, u, max) {
const ts = [0, max];
for (const poly of [...sp.open, ...sp.solid]) poly.forEach((a, i) => {
const b = poly[(i + 1) % poly.length]; const ex = b.x - a.x; const ey = b.y - a.y; const den = u.x * ey - u.y * ex; if (Math.abs(den) < 1e-9) return;
const t = ((a.x - P.x) * ey - (a.y - P.y) * ex) / den; const k = ((a.x - P.x) * u.y - (a.y - P.y) * u.x) / den; if (t > 0 && t < max && k > -1e-9 && k < 1 + 1e-9) ts.push(t);
});
ts.sort((a, b) => a - b);
for (let i = 0; i < ts.length - 1; i++) if (ts[i + 1] - ts[i] > 0.05 && !within(sp, at(P, u, (ts[i] + ts[i + 1]) / 2))) return ts[i];
return Infinity;
}
const aheadWide = (sp, P, u, w, max) => { const n = left(u); const h = w / 2 - TOL; return Math.min(...[0, h, -h].map((k) => ahead(sp, at(P, n, k), u, max))); };

export const STRIP_PROBLEMS = { none: 'Das Lichtband liegt in keinem Raum.', wall: 'Das Lichtband läuft durch eine Wand oder aus dem Raum.', sky: 'Das Lichtband läuft über ein Dachfenster.' };
export function stripProblem(p, derived, s) {
const sp = spaceOf(p, derived); if (!s.pts.some((P) => within(sp, P))) return 'none';
const over = s.w / 2 - TOL;
for (const l of legs(s)) if (aheadWide(sp, at(l.A, l.u, -over), l.u, s.w, l.len + 2 * over) < Infinity) return 'wall';
const quads = stripQuads(s);
for (const sk of Object.values(p.skylights || {})) {
const d = derived.rooms[skyRoom(derived, sk)]; if (!d) continue;
const box = skyCorners(sk, skyPose(d, sk)); if (quads.some((q) => { const m = mtv(q, box); return m && Math.hypot(m.x, m.y) > TOL; })) return 'sky';
}
return null;
}

const FAR = 2000;
export function stripGaps(p, derived, s) {
const sp = spaceOf(p, derived); const ls = legs(s); const h = s.w / 2; const out = [];
const gap = (P, dir, wide) => { if (!within(sp, P)) return null; const t = (wide ? aheadWide(sp, P, dir, s.w, FAR) : ahead(sp, P, dir, FAR)) - h; return t < FAR && t > -TOL ? { a: at(P, dir, h), b: at(P, dir, h + Math.max(0, t)), len: Math.max(0, t), dir } : null; };
for (const l of ls) {
const both = [1, -1].map((k) => { const n = left(l.u); const dir = { x: n.x * k, y: n.y * k }; return [0.5, 0, 1].map((t) => gap(at(l.A, l.u, l.len * t), dir)).filter(Boolean).reduce((a, b) => (a && a.len <= b.len + 0.05 ? a : b), null); }).filter(Boolean).sort((a, b) => a.len - b.len);
for (const g of ls.length > 1 ? both.slice(0, 1) : both) out.push({ kind: 'band', id: s.id, at: 'side', i: l.i, ...g });
}
if (!s.closed) for (const [i, l, k] of [[0, ls[0], -1], [s.pts.length - 1, ls.at(-1), 1]]) { const g = gap(s.pts[i], { x: l.u.x * k, y: l.u.y * k }, true); if (g) out.push({ kind: 'band', id: s.id, at: 'end', i, ...g }); }
return out;
}

export function shiftLeg(s, i, d) {
const q = clone(s); const ls = legs(s); const l = ls[i]; const n = ls.length; const m = left(l.u);
const prev = i ? ls[i - 1] : s.closed ? ls[n - 1] : null; const next = i < n - 1 ? ls[i + 1] : s.closed ? ls[0] : null;
for (const [k, P, o] of [[l.i, l.A, prev], [l.j, l.B, next]]) {
const S = at(P, m, d); q.pts[k] = (o && Math.abs(l.u.x * o.u.y - l.u.y * o.u.x) > 0.02 && lineIntersect(S, l.u, P, o.u)) || S;
}
return sane(q, s) ? round(q) : null;
}
function sane(q, s) { const a = legs(s); return legs(q).every((l, i) => (l.len + q.w >= LEG_MIN - 0.01 || l.len >= a[i].len - 0.01) && dot(l.u, a[i].u) > 0); }
export function setLegLen(s, i, v) {
const l = legs(s)[i]; const d = Math.max(LEG_MIN, v) - s.w - l.len; const q = clone(s); const n = s.pts.length;
if (s.closed) return n > 3 ? shiftLeg(s, l.j, d * dot(left(legs(s)[l.j].u), l.u)) : null;
if (i === 0 && n > 2) q.pts[0] = at(l.A, l.u, -d); else for (let k = l.j; k < n; k++) q.pts[k] = at(s.pts[k], l.u, d);
return round(q);
}
export function setGap(s, g, v) {
const d = g.len - v;
if (g.at === 'side') return shiftLeg(s, g.i, d * Math.sign(dot(g.dir, left(legs(s)[g.i].u))));
const q = clone(s); q.pts[g.i] = at(s.pts[g.i], g.dir, d); return sane(q, s) ? round(q) : null;
}
export function setWidth(s, w) {
const q = clone(s); q.w = clamp(w, ...STRIP_W); const d = q.w - s.w; const ls = legs(s); if (s.closed) return q;
const k = ls.length > 1 ? 1 : 0.5; q.pts[0] = at(q.pts[0], ls[0].u, d * k); q.pts[q.pts.length - 1] = at(q.pts.at(-1), ls.at(-1).u, -d * k);
for (const l of legs(q)) if (l.len < 1 || dot(l.u, ls[l.i].u) < 0) return { ...clone(s), w: q.w };
return q;   // nicht runden: hin und zurück ergibt dieselbe Lage
}
export function removePoint(s, i) {
if (s.pts.length < 3) return null; const q = clone(s); q.pts.splice(i, 1); if (q.pts.length < 3) delete q.closed; return q;
}
export const moveStrip = (s, dx, dy) => { const q = clone(s); for (const P of q.pts) { P.x += dx; P.y += dy; } return round(q); };

export function limit(p, derived, s, make) {
const want = make(1); const bad = (q) => !q || ['wall', 'none'].includes(stripProblem(p, derived, q));
if (want && (!bad(want) || bad(s))) return { s: want, full: true };
let lo = 0; let hi = 1; let best = s;
for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; const q = make(m); if (bad(q)) hi = m; else { lo = m; best = q; } }
return { s: best, full: false };
}

const snapGap = (len) => len - Math.max(0, Math.round(len / STEP) * STEP);
function dirsAt(derived, P, more = []) {
const d = derived.rooms[roomAt(derived, P)]; const out = [];
const add = (u, k) => { for (const v of [u, left(u)]) if (!out.some((q) => Math.abs(q.u.x * v.y - q.u.y * v.x) < 0.002)) out.push({ u: v, k }); };
for (const u of more) add(u, 1);
if (d) for (const [a, b] of d.faces) { const l = dist(a, b); if (l > 30) add({ x: (b.x - a.x) / l, y: (b.y - a.y) / l }, 1); }
add({ x: 1, y: 0 }, 1); add({ x: Math.SQRT1_2, y: Math.SQRT1_2 }, 0.6);
return out;
}
export function snapStart(p, derived, raw, w, alt = false) {
const sp = spaceOf(p, derived); let P = { x: raw.x, y: raw.y };
if (!within(sp, P) && !roomAt(derived, raw)) return null;   // in der Wand: rückt an die nächste Fläche
if (alt && within(sp, P)) return { x: r2(P.x), y: r2(P.y) };
const near = nearWall(derived, raw);
if (near && !within(sp, P)) P = at(near.foot, left(near.u), w / 2);
const u = near?.u || { x: 1, y: 0 };
for (const ax of [u, left(u)]) {
const neg = { x: -ax.x, y: -ax.y }; const [a, b] = [ahead(sp, P, ax, FAR) - w / 2, ahead(sp, P, neg, FAR) - w / 2];
if (Math.min(a, b) < FAR) P = a <= b ? at(P, ax, snapGap(a)) : at(P, neg, snapGap(b));
}
return { x: r2(P.x), y: r2(P.y) };
}
export function nearWall(derived, raw) {
const d = derived.rooms[roomAt(derived, raw)]; let near = null;
for (const [a, b] of d?.faces || []) { const l = dist(a, b); if (l < 30) continue; const u = { x: (b.x - a.x) / l, y: (b.y - a.y) / l }; const t = clamp(dot({ x: raw.x - a.x, y: raw.y - a.y }, u), 0, l); const e = dist(raw, at(a, u, t)); if (!near || e < near.e - 0.01) near = { e, u, foot: at(a, u, t) }; }
return near;
}
export function snapNext(p, derived, from, raw, { w = STRIP.w, tol = 8, alt = false, first = null, prev = null, len = null } = {}) {
const sp = spaceOf(p, derived); const v = { x: raw.x - from.x, y: raw.y - from.y }; const L = Math.hypot(v.x, v.y); if (L < 0.5) return { ...from };
let u = { x: v.x / L, y: v.y / L }; let l = L; let snapped = false;
if (!alt) {
let best = null;
for (const q of dirsAt(derived, from, prev ? [prev] : [])) { const off = Math.abs(v.x * q.u.y - v.y * q.u.x) / L / q.k; if (off < 0.14 && (!best || off < best.off)) best = { off, u: q.u }; }
if (best) { const s = Math.sign(dot(v, best.u)) || 1; u = { x: best.u.x * s, y: best.u.y * s }; l = Math.abs(dot(v, best.u)); snapped = true; }
}
const run = within(sp, from) ? aheadWide(sp, from, u, w, FAR) - w / 2 : Infinity;
if (len !== null) l = len - w;
else if (snapped) {
const f = first ? dot({ x: first.x - from.x, y: first.y - from.y }, u) : -1;
if (f > 1 && Math.abs(f - l) < tol) l = f; else l = run < FAR ? l + snapGap(Math.max(0, run - l)) : Math.round((l + w) / STEP) * STEP - w;
} else if (!alt) l = Math.round(l + w) - w;
l = Math.min(Math.max(l, 0), run); const P = at(from, u, l);
return { x: r2(P.x), y: r2(P.y), snapped };
}
export function dragPoint(p, derived, s, i, raw, { alt = false, tol = 8 } = {}) {
const n = s.pts.length; const end = !s.closed && (i === 0 || i === n - 1); const ls = legs(s);
const put = (P) => { const q = clone(s); q.pts[i] = { x: r2(P.x), y: r2(P.y) }; return q; };
if (end) {
const N = s.pts[i ? i - 1 : 1]; const u = i ? ls.at(-1).u : { x: -ls[0].u.x, y: -ls[0].u.y }; const v = { x: raw.x - N.x, y: raw.y - N.y };
const side = Math.abs(v.x * u.y - v.y * u.x); const l = dot(v, u); const keep = !alt && side < Math.max(15, l * 0.25);
const to = keep ? at(N, u, Math.max(l, LEG_MIN - s.w)) : raw; const P = snapNext(p, derived, N, to, { w: s.w, alt, tol, prev: keep ? u : null, first: n > 2 ? s.pts[i ? 0 : n - 1] : null });
return dist(P, N) + s.w >= LEG_MIN - 0.1 ? put(P) : s;
}
if (alt) return limit(p, derived, s, (k) => { const P = s.pts[i]; return put({ x: P.x + (raw.x - P.x) * k, y: P.y + (raw.y - P.y) * k }); }).s;
const D = { x: raw.x - s.pts[i].x, y: raw.y - s.pts[i].y }; const a = ls[(i - 1 + ls.length) % ls.length]; let out = s;
for (const l of [a, ls[i]]) out = dragLeg(p, derived, out, l.i, dot(D, left(l.u)));
return out;
}
export function dragLeg(p, derived, s, i, d, alt = false) {
if (Math.abs(d) < 0.05) return s;
let to = d;
if (!alt) { const q = shiftLeg(s, i, d); if (q && !stripProblem(p, derived, q)) to += sideSnap(p, derived, q, i); }
return limit(p, derived, s, (k) => shiftLeg(s, i, to * k)).s;
}
function sideSnap(p, derived, s, i) {
const sp = spaceOf(p, derived); const l = legs(s)[i]; const n = left(l.u); const M = at(l.A, l.u, l.len / 2);
const [a, b] = [n, { x: -n.x, y: -n.y }].map((dir) => Math.min(...[l.A, M, l.B].map((P) => ahead(sp, P, dir, FAR))) - s.w / 2); if (Math.min(a, b) >= FAR) return 0;
if (Math.abs(a - b) / 2 < 2.5) return (a - b) / 2;
return a <= b ? snapGap(a) : -snapGap(b);
}
export function dragStrip(p, derived, s, dx, dy, { alt = false, same = true } = {}) {
let q = s; const l0 = legs(s).reduce((a, b) => (b.len > a.len ? b : a)); const axes = [l0.u, left(l0.u)];
if (!same) q = moveStrip(s, dx, dy);
else for (const ax of axes) { const from = q; const d = dx * ax.x + dy * ax.y; q = limit(p, derived, from, (k) => moveStrip(from, ax.x * d * k, ax.y * d * k)).s; }
return alt ? q : snapStrip(p, derived, q, axes.filter((ax) => Math.abs(dx * ax.x + dy * ax.y) > 0.05));
}
export function snapStrip(p, derived, s, axes = legs(s).slice(0, 1).flatMap((l) => [l.u, left(l.u)])) {
let q = s; if (stripProblem(p, derived, q) === 'wall') return q;
for (const ax of axes) {
const g = stripGaps(p, derived, q).filter((v) => Math.abs(dot(v.dir, ax)) > 0.999).sort((a, b) => a.len - b.len)[0]; if (!g) continue;
const k = snapGap(g.len); const t = moveStrip(q, g.dir.x * k, g.dir.y * k); if (stripProblem(p, derived, t) !== 'wall') q = t;
}
return q;
}
export function besideStrip(p, derived, s) {
const { u } = legs(s)[0]; const n = left(u); const all = [1, -1, 2, -2, 0.5, -0.5].map((k) => moveStrip(s, n.x * 30 * k, n.y * 30 * k));
return all.find((q) => !stripProblem(p, derived, q)) || all[0];
}

export function cutLine(poly, A, B, side) {
const f = (P) => ((B.x - A.x) * (P.y - A.y) - (B.y - A.y) * (P.x - A.x)) * side; const out = [];
poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length]; const fa = f(a); const fb = f(b); if (fa >= 0) out.push(a); if ((fa >= 0) !== (fb >= 0)) { const t = fa / (fa - fb); out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }); } });
return out;
}
const middle = (poly) => { const c = { x: 0, y: 0 }; for (const P of poly) { c.x += P.x / poly.length; c.y += P.y / poly.length; } return c; };
export function ceilingPieces(p, derived, poly) {
let cells = [poly];
for (const w of Object.values(p.walls)) if (w.hidden) { const A = p.nodes[w.a]; const B = p.nodes[w.b]; cells = cells.flatMap((c) => [1, -1].map((k) => cutLine(c, A, B, k)).filter((q) => q.length > 2)); }
return cells.flatMap((c) => { const d = derived.rooms[roomAt(derived, middle(c))]; return d ? d.ceilingAt.split(c).map((q) => ({ poly: q, h: d.ceilingAt.fn })) : [{ poly: c, h: () => p.meta.height }]; });
}
export function stripSpans(p, derived, s) {
const out = []; const h = s.w / 2;
for (const l of legs(s)) {
const A = at(l.A, l.u, !s.closed && l.i === 0 ? -h : 0); const len = dist(A, at(l.B, l.u, !s.closed && l.j === s.pts.length - 1 ? h : 0)); const ts = [0, len];
for (const w of Object.values(p.walls)) if (w.hidden) { const a = p.nodes[w.a]; const b = p.nodes[w.b]; const den = l.u.x * (b.y - a.y) - l.u.y * (b.x - a.x); if (Math.abs(den) < 1e-9) continue; const t = ((a.x - A.x) * (b.y - a.y) - (a.y - A.y) * (b.x - a.x)) / den; const k = ((a.x - A.x) * l.u.y - (a.y - A.y) * l.u.x) / den; if (t > 0.5 && t < len - 0.5 && k >= 0 && k <= 1) ts.push(t); }
ts.sort((a, b) => a - b);
for (let i = 0; i < ts.length - 1; i++) {
const P = at(A, l.u, ts[i]); const Q = at(A, l.u, ts[i + 1]); const rid = roomAt(derived, at(P, l.u, (ts[i + 1] - ts[i]) / 2)); const c = derived.rooms[rid]?.ceilingAt;
const ks = [0, ...(c ? c.breaks(P, Q) : []), ts[i + 1] - ts[i]];
for (let k = 0; k < ks.length - 1; k++) {
const a = at(P, l.u, ks[k]); const b = at(P, l.u, ks[k + 1]); const f = c?.faceAt(at(P, l.u, (ks[k] + ks[k + 1]) / 2)) || { a: 0, b: 0 }; const n = Math.hypot(f.a, 1, f.b); const y = (q) => (c ? c.fn(q.x, q.y) : p.meta.height);
out.push({ i: l.i, A: { ...a, h: y(a) }, B: { ...b, h: y(b) }, rid, down: [f.a / n, -1 / n, f.b / n] });
}
}
}
return out;
}
const PIECE = 160;               // cm: längere Stücke werden für das Licht geteilt, sonst fällt es an den Enden ab
const MAX_PIECES = 28;           // von den 64 Lichtquellen der Ansicht
const FLOOD = 2.2;                // für eyeGain: Ein Band strahlt flach aus der Decke und trifft alle hellen Wände von oben, der Raum wirkt damit heller als mit einer Leuchte gleicher Lumen
const BEAM = 165;                // Grad: matte Abdeckung, strahlt fast in den ganzen Raum
export function stripLamps(p, derived) {
const spans = Object.values(p.strips || {}).filter((s) => s.on !== false).flatMap((s) => stripSpans(p, derived, s).map((q) => ({ ...q, s, len: Math.hypot(q.B.x - q.A.x, q.B.h - q.A.h, q.B.y - q.A.y) })));
const parts = (step) => spans.reduce((n, q) => n + Math.max(1, Math.round(q.len / step)), 0); let step = PIECE; while (parts(step) > MAX_PIECES && step < 1e4) step *= 1.25;
return spans.flatMap(({ A, B, s, rid, down, len }) => {
const n = Math.max(1, Math.round(len / step)); const d = [(B.x - A.x) / n, (B.h - A.h) / n, (B.y - A.y) / n];
return Array.from({ length: n }, (_, i) => ({ id: s.id, rid, x: A.x + d[0] * (i + 0.5) + down[0] * 2, y: A.h + d[1] * (i + 0.5) + down[1] * 2, z: A.y + d[2] * (i + 0.5) + down[2] * 2, lumen: (s.lm * len) / 100 / n, band: true, flood: FLOOD, dial: (s.lm / STRIP.lm) ** 0.4, kelvin: s.kelvin, art: 'linie', strahl: BEAM, dir: down, half: [d[0] / 2, d[2] / 2, d[1] / 2] }));
});
}

export const stripRooms = (p, derived, s) => [...new Set(stripSpans(p, derived, s).map((q) => q.rid).filter(Boolean))];
export function stripSum(p, derived = null, roomId = null) {
const list = Object.values(p.strips || {}).filter((s) => !roomId || stripRooms(p, derived, s)[0] === roomId);
return { count: list.length, m: Math.round(list.reduce((t, s) => t + stripLen(s), 0)) / 100, watt: list.reduce((t, s) => t + stripWatt(s), 0) };
}
export const fmtM = (m) => `${m.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 2 })} m`;
export const stripShine = (kelvin) => `#${kelvinToRgb(kelvin).map((c) => Math.round(c + (255 - c) * 0.9).toString(16).padStart(2, '0')).join('')}`;
export const stripFill = (s) => (s.on === false ? '#e4e4e0' : `rgb(${kelvinToRgb(s.kelvin).map((c) => Math.round(c + (255 - c) * 0.4)).join(',')})`);
export function drawStrip(ctx, s, S, sc, { line = '#8a6a12', fill = stripFill(s), width = 1.2, min = 5 } = {}) {
const quads = stripQuads(s, Math.max(0, min / sc - s.w) / 2).map((q) => q.map(S)); const n = quads.length;
ctx.save(); ctx.lineJoin = 'round'; ctx.setLineDash([]);
ctx.fillStyle = fill; for (const q of quads) { ctx.beginPath(); q.forEach((a, i) => (i ? ctx.lineTo(a.x, a.y) : ctx.moveTo(a.x, a.y))); ctx.closePath(); ctx.fill(); }
ctx.strokeStyle = line; ctx.lineWidth = width; ctx.beginPath();
for (const [from, to] of [[0, 1], [3, 2]]) { quads.forEach((q, i) => { if (!i) ctx.moveTo(q[from].x, q[from].y); else ctx.lineTo(q[from].x, q[from].y); ctx.lineTo(q[to].x, q[to].y); }); if (s.closed) ctx.closePath(); }
if (!s.closed) for (const [a, b] of [[quads[0][0], quads[0][3]], [quads[n - 1][1], quads[n - 1][2]]]) { ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); }
ctx.stroke(); ctx.restore();
}
